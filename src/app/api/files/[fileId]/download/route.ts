import { Readable } from "stream";
import { NextRequest, NextResponse } from "next/server";
import { downloadFileFromDrive } from "@/lib/gdrive";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await context.params;
  if (!fileId || !/^[A-Za-z0-9_-]+$/.test(fileId)) {
    return NextResponse.json({ error: "Invalid file ID" }, { status: 400 });
  }

  const isInline = req.nextUrl.searchParams.get("inline") === "1";

  try {
    const file = await downloadFileFromDrive(fileId);
    if (!file) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const webStream = Readable.toWeb(file.stream) as ReadableStream<Uint8Array>;
    const encodedName = encodeURIComponent(file.filename).replace(/'/g, "%27");
    const asciiFallback = file.filename.replace(/[^\x20-\x7E]/g, "_");
    const disposition = isInline ? "inline" : "attachment";

    const headers = new Headers();
    headers.set("Content-Type", file.mimeType || "application/octet-stream");
    headers.set(
      "Content-Disposition",
      `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedName}`
    );
    headers.set(
      "Cache-Control",
      isInline ? "private, max-age=86400, immutable" : "private, no-store"
    );
    if (file.size) {
      headers.set("Content-Length", String(file.size));
    }

    return new NextResponse(webStream, { status: 200, headers });
  } catch (err) {
    console.error("Download error:", err);
    return NextResponse.json(
      { error: "Failed to stream file from storage" },
      { status: 500 }
    );
  }
}
