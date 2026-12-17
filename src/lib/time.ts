import type { Locale } from "@/types/room";

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Returns the current date string (YYYY-MM-DD) in Asia/Bangkok (UTC+7).
 * Used to partition/auto-expire room keys cleanly at 00:00 UTC+7.
 */
export function getBangkokDateKey(now: Date = new Date()): string {
  const bangkokTime = new Date(now.getTime() + BANGKOK_OFFSET_MS);
  return bangkokTime.toISOString().slice(0, 10);
}

/**
 * Computes the exact Date of the next 00:00:00 Asia/Bangkok (UTC+7) midnight.
 */
export function getNextBangkokMidnight(now: Date = new Date()): Date {
  const bangkokNowMs = now.getTime() + BANGKOK_OFFSET_MS;
  const bangkokDate = new Date(bangkokNowMs);
  const nextMidnightBangkokMs = Date.UTC(
    bangkokDate.getUTCFullYear(),
    bangkokDate.getUTCMonth(),
    bangkokDate.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return new Date(nextMidnightBangkokMs - BANGKOK_OFFSET_MS);
}

/**
 * Returns TTL in seconds until the next 00:00 Asia/Bangkok (UTC+7), minimum 60s.
 */
export function getTtlSecondsUntilBangkokMidnight(now: Date = new Date()): number {
  const nextMidnight = getNextBangkokMidnight(now);
  const diffSeconds = Math.ceil((nextMidnight.getTime() - now.getTime()) / 1000);
  return Math.max(60, diffSeconds);
}

/**
 * Formats remaining milliseconds into HH:MM:SS.
 */
export function formatCountdown(targetIso: string, now: Date = new Date()): string {
  const diffMs = Math.max(0, new Date(targetIso).getTime() - now.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":");
}

/**
 * Formats file size in human-readable units.
 */
export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

/**
 * Formats relative timestamp in TH or EN.
 */
export function formatRelativeTime(isoDate: string, locale: Locale, now: Date = new Date()): string {
  const diffSeconds = Math.max(0, Math.floor((now.getTime() - new Date(isoDate).getTime()) / 1000));
  if (diffSeconds < 10) return locale === "th" ? "เมื่อสักครู่" : "Just now";
  if (diffSeconds < 60) return locale === "th" ? `${diffSeconds} วินาทีที่แล้ว` : `${diffSeconds}s ago`;

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return locale === "th" ? `${diffMinutes} นาทีที่แล้ว` : `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  return locale === "th" ? `${diffHours} ชม. ที่แล้ว` : `${diffHours}h ago`;
}
