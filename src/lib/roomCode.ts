import crypto from "crypto";

const ROOM_CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * Generates a random 6-character uppercase alphanumeric room code (e.g. S07P1J).
 */
export function generateRoomCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
  }
  return code;
}

/**
 * Normalizes and validates a room code.
 * "public" (case-insensitive) normalizes to "public".
 * Other codes normalize to uppercase alphanumeric (3-16 chars).
 */
export function normalizeRoomCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === "public") return "public";

  const upper = trimmed.toUpperCase();
  if (!/^[A-Z0-9]{3,16}$/.test(upper)) {
    return null;
  }
  return upper;
}

export function isPublicRoom(code: string): boolean {
  return code.toLowerCase() === "public";
}
