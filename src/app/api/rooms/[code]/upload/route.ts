import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { uploadFileToDrive } from "@/lib/gdrive";
import { addRoomItem } from "@/lib/store";
import { normalizeRoomCode } from "@/lib/roomCode";
import type { RoomItem } from "@/types/room";

export const dynamic = "force-dynamic";

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const roomCode = normalizeRoomCode(code);
  if (!roomCode) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  try {
    const formData = await req.formData();
    const fileEntry = formData.get("file");
    const rawSender = formData.get("senderName");
    const rawTitle = formData.get("title");
    const rawDesc = formData.get("description");

    const senderName =
      typeof rawSender === "string" && rawSender.trim()
        ? rawSender.trim().slice(0, 40)
        : undefined;
    const title =
      typeof rawTitle === "string" && rawTitle.trim()
        ? rawTitle.trim().slice(0, 120)
        : undefined;
    const description =
      typeof rawDesc === "string" && rawDesc.trim()
        ? rawDesc.trim().slice(0, 1000)
        : undefined;

    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    if (fileEntry.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds maximum 50MB limit" },
        { status: 413 }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await uploadFileToDrive({
      buffer,
      filename: fileEntry.name || "unnamed-file",
      mimeType: fileEntry.type || "application/octet-stream",
      roomCode,
    });

    const item: RoomItem = {
      id: crypto.randomUUID(),
      roomCode,
      type: "file",
      senderName,
      title,
      description,
      fileId: uploaded.fileId,
      filename: uploaded.filename,
      size: uploaded.size,
      mimeType: uploaded.mimeType,
      createdAt: new Date().toISOString(),
    };

    const items = await addRoomItem(roomCode, item);
    return NextResponse.json({ item, items }, { status: 201 });
  } catch (err) {
    console.error("Upload error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
