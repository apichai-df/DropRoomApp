import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { getRoomItems } from "@/lib/store";
import { downloadFileFromDrive } from "@/lib/gdrive";
import { normalizeRoomCode } from "@/lib/roomCode";

export const dynamic = "force-dynamic";

const CONCURRENCY = 4;

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const roomCode = normalizeRoomCode(code);
  if (!roomCode) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  try {
    const items = await getRoomItems(roomCode);
    const fileItems = items.filter((item) => item.type === "file" && item.fileId);

    if (fileItems.length === 0) {
      return NextResponse.json({ error: "No files in room" }, { status: 404 });
    }

    const zip = new JSZip();
    const usedNames = new Map<string, number>();

    // Download files in parallel batches to speed up ZIP creation
    for (let i = 0; i < fileItems.length; i += CONCURRENCY) {
      const batch = fileItems.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (item) => {
          const file = await downloadFileFromDrive(item.fileId!);
          if (!file) return null;
          const buffer = await streamToBuffer(file.stream);
          return {
            name: item.filename || file.filename || "file",
            buffer,
          };
        })
      );

      for (const entry of results) {
        if (!entry) continue;
        let baseName = entry.name;
        const count = usedNames.get(baseName) ?? 0;
        usedNames.set(baseName, count + 1);
        if (count > 0) {
          const dotIdx = baseName.lastIndexOf(".");
          baseName =
            dotIdx > 0
              ? `${baseName.slice(0, dotIdx)} (${count})${baseName.slice(dotIdx)}`
              : `${baseName} (${count})`;
        }
        zip.file(baseName, entry.buffer);
      }
    }

    const zipUint8 = await zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 3 },
    });

    return new NextResponse(Buffer.from(zipUint8), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="DropRoom-${roomCode}.zip"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("ZIP error:", err);
    return NextResponse.json(
      { error: "Failed to build ZIP archive" },
      { status: 500 }
    );
  }
}
