import fs from "fs/promises";
import path from "path";
import { Redis } from "@upstash/redis";
import type { RoomItem } from "@/types/room";
import { getBangkokDateKey, getTtlSecondsUntilBangkokMidnight } from "@/lib/time";

const LOCAL_STORE_PATH = path.join(process.cwd(), ".droproom-local-store.json");

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
  )?.trim();
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ""), key };
}

function isRedisConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

let redisClient: Redis | null = null;

function getRedis(): Redis | null {
  if (!isRedisConfigured()) return null;
  if (!redisClient) {
    redisClient = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    });
  }
  return redisClient;
}

export function getDatastoreMode(): "supabase" | "redis" | "local-fallback" {
  if (getSupabaseConfig()) return "supabase";
  if (isRedisConfigured()) return "redis";
  return "local-fallback";
}

function getRoomKey(roomCode: string): string {
  const dateKey = getBangkokDateKey();
  return `droproom:${dateKey}:${roomCode}`;
}

interface SupabaseRow {
  id: string;
  room_code: string;
  bangkok_date: string;
  type: "text" | "file";
  text_content: string | null;
  file_id: string | null;
  filename: string | null;
  size: number | null;
  mime_type: string | null;
  created_at: string;
}

function mapSupabaseRow(row: SupabaseRow): RoomItem {
  return {
    id: row.id,
    roomCode: row.room_code,
    type: row.type,
    textContent: row.text_content ?? undefined,
    fileId: row.file_id ?? undefined,
    filename: row.filename ?? undefined,
    size: row.size !== null ? Number(row.size) : undefined,
    mimeType: row.mime_type ?? undefined,
    createdAt: row.created_at,
  };
}

async function supabaseFetch(
  supa: { url: string; key: string },
  endpoint: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("apikey", supa.key);
  headers.set("Authorization", `Bearer ${supa.key}`);
  headers.set("Content-Type", "application/json");
  return fetch(`${supa.url}/rest/v1/${endpoint}`, {
    ...init,
    headers,
    cache: "no-store",
  });
}

type LocalStoreSchema = Record<string, RoomItem[]>;

async function readLocalStore(): Promise<LocalStoreSchema> {
  try {
    const raw = await fs.readFile(LOCAL_STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as LocalStoreSchema;
    const todayPrefix = `droproom:${getBangkokDateKey()}:`;
    const active: LocalStoreSchema = {};
    let pruned = false;
    for (const [k, v] of Object.entries(parsed)) {
      if (k.startsWith(todayPrefix)) {
        active[k] = v;
      } else {
        pruned = true;
      }
    }
    if (pruned) {
      await writeLocalStore(active);
    }
    return active;
  } catch {
    return {};
  }
}

async function writeLocalStore(data: LocalStoreSchema): Promise<void> {
  await fs.writeFile(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), "utf-8");
}

export async function getRoomItems(roomCode: string): Promise<RoomItem[]> {
  const supa = getSupabaseConfig();
  if (supa) {
    const dateKey = getBangkokDateKey();
    const res = await supabaseFetch(
      supa,
      `droproom_items?room_code=eq.${encodeURIComponent(roomCode)}&bangkok_date=eq.${encodeURIComponent(dateKey)}&order=created_at.desc`
    );
    if (!res.ok) {
      throw new Error(`Supabase query failed: ${await res.text()}`);
    }
    const rows = (await res.json()) as SupabaseRow[];
    return rows.map(mapSupabaseRow);
  }

  const key = getRoomKey(roomCode);
  const redis = getRedis();

  if (redis) {
    const items = await redis.get<RoomItem[]>(key);
    return Array.isArray(items) ? items : [];
  }

  const store = await readLocalStore();
  return store[key] ?? [];
}

export async function addRoomItem(roomCode: string, item: RoomItem): Promise<RoomItem[]> {
  const supa = getSupabaseConfig();
  if (supa) {
    const dateKey = getBangkokDateKey();
    const res = await supabaseFetch(supa, "droproom_items", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        id: item.id,
        room_code: roomCode,
        bangkok_date: dateKey,
        type: item.type,
        text_content: item.textContent ?? null,
        file_id: item.fileId ?? null,
        filename: item.filename ?? null,
        size: item.size ?? null,
        mime_type: item.mimeType ?? null,
        created_at: item.createdAt,
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase insert failed: ${await res.text()}`);
    }
    return getRoomItems(roomCode);
  }

  const key = getRoomKey(roomCode);
  const ttl = getTtlSecondsUntilBangkokMidnight();
  const redis = getRedis();

  if (redis) {
    const existing = await getRoomItems(roomCode);
    const updated = [item, ...existing];
    await redis.set(key, updated, { ex: ttl });
    return updated;
  }

  const store = await readLocalStore();
  const existing = store[key] ?? [];
  const updated = [item, ...existing];
  store[key] = updated;
  await writeLocalStore(store);
  return updated;
}

export async function deleteRoomItem(
  roomCode: string,
  itemId: string
): Promise<{ items: RoomItem[]; removed: RoomItem | null }> {
  const supa = getSupabaseConfig();
  if (supa) {
    const res = await supabaseFetch(
      supa,
      `droproom_items?id=eq.${encodeURIComponent(itemId)}&room_code=eq.${encodeURIComponent(roomCode)}`,
      {
        method: "DELETE",
        headers: { Prefer: "return=representation" },
      }
    );
    if (!res.ok) {
      throw new Error(`Supabase delete failed: ${await res.text()}`);
    }
    const deletedRows = (await res.json()) as SupabaseRow[];
    const items = await getRoomItems(roomCode);
    return {
      items,
      removed: deletedRows[0] ? mapSupabaseRow(deletedRows[0]) : null,
    };
  }

  const key = getRoomKey(roomCode);
  const ttl = getTtlSecondsUntilBangkokMidnight();
  const redis = getRedis();

  if (redis) {
    const existing = await getRoomItems(roomCode);
    const removed = existing.find((i) => i.id === itemId) ?? null;
    const updated = existing.filter((i) => i.id !== itemId);
    await redis.set(key, updated, { ex: ttl });
    return { items: updated, removed };
  }

  const store = await readLocalStore();
  const existing = store[key] ?? [];
  const removed = existing.find((i) => i.id === itemId) ?? null;
  const updated = existing.filter((i) => i.id !== itemId);
  store[key] = updated;
  await writeLocalStore(store);
  return { items: updated, removed };
}

/**
 * Purges stale entries from previous UTC+7 days (used by Vercel Cron).
 * Note: Google Drive files are intentionally NOT deleted so originals stay archived.
 */
export async function purgeExpiredRooms(): Promise<{ purgedKeys: number }> {
  const supa = getSupabaseConfig();
  if (supa) {
    const todayKey = getBangkokDateKey();
    const res = await supabaseFetch(
      supa,
      `droproom_items?bangkok_date=lt.${encodeURIComponent(todayKey)}`,
      {
        method: "DELETE",
        headers: { Prefer: "return=representation" },
      }
    );
    if (!res.ok) {
      throw new Error(`Supabase cleanup failed: ${await res.text()}`);
    }
    const deleted = (await res.json()) as SupabaseRow[];
    return { purgedKeys: deleted.length };
  }

  const todayPrefix = `droproom:${getBangkokDateKey()}:`;
  const redis = getRedis();

  if (redis) {
    let cursor = "0";
    let purgedKeys = 0;
    do {
      const result = await redis.scan(cursor, { match: "droproom:*", count: 100 });
      cursor = String(result[0]);
      const keys = result[1] as string[];
      const stale = keys.filter((k) => !k.startsWith(todayPrefix));
      if (stale.length > 0) {
        await redis.del(...stale);
        purgedKeys += stale.length;
      }
    } while (cursor !== "0");
    return { purgedKeys };
  }

  const store = await readLocalStore();
  await writeLocalStore(store);
  return { purgedKeys: 0 };
}
