import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getDatastoreMode,
  getRoomItems,
  addRoomItem,
  deleteRoomItem,
  togglePinRoomItem,
  clearRoomItems,
} from "@/lib/store";
import { getStorageMode } from "@/lib/gdrive";
import { isPublicRoom, normalizeRoomCode } from "@/lib/roomCode";
import { getNextBangkokMidnight } from "@/lib/time";
import type { RoomItem } from "@/types/room";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const roomCode = normalizeRoomCode(code);
  if (!roomCode) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  const items = await getRoomItems(roomCode);
  return NextResponse.json({
    roomCode,
    isPublic: isPublicRoom(roomCode),
    items,
    nextResetIso: getNextBangkokMidnight().toISOString(),
    storageMode: getStorageMode(),
    datastoreMode: getDatastoreMode(),
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const roomCode = normalizeRoomCode(code);
  if (!roomCode) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  let body: { text?: string; senderName?: string; title?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "Text content is required" }, { status: 400 });
  }
  if (text.length > 100_000) {
    return NextResponse.json({ error: "Text snippet too long (max 100k chars)" }, { status: 400 });
  }

  const senderName =
    typeof body.senderName === "string" && body.senderName.trim()
      ? body.senderName.trim().slice(0, 40)
      : undefined;
  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : undefined;

  const item: RoomItem = {
    id: crypto.randomUUID(),
    roomCode,
    type: "text",
    senderName,
    title,
    textContent: text,
    createdAt: new Date().toISOString(),
  };

  const items = await addRoomItem(roomCode, item);
  return NextResponse.json({ item, items }, { status: 201 });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const roomCode = normalizeRoomCode(code);
  if (!roomCode) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  const clearAll = req.nextUrl.searchParams.get("clearAll") === "1";
  if (clearAll) {
    const items = await clearRoomItems(roomCode);
    return NextResponse.json({ items, cleared: true });
  }

  const itemId = req.nextUrl.searchParams.get("itemId");
  if (!itemId) {
    return NextResponse.json({ error: "itemId query param is required" }, { status: 400 });
  }

  const { items, removed } = await deleteRoomItem(roomCode, itemId);
  if (!removed) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  return NextResponse.json({ items, removedId: removed.id });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const roomCode = normalizeRoomCode(code);
  if (!roomCode) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  let body: { itemId?: string; pinned?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.itemId || typeof body.pinned !== "boolean") {
    return NextResponse.json(
      { error: "itemId and pinned boolean are required" },
      { status: 400 }
    );
  }

  const items = await togglePinRoomItem(roomCode, body.itemId, body.pinned);
  return NextResponse.json({ items });
}
