export type Locale = "th" | "en";

export type RoomItemType = "text" | "file";

export interface RoomItem {
  id: string;
  roomCode: string;
  type: RoomItemType;
  /** Present when type === "text" */
  textContent?: string;
  /** Google Drive file ID (or local fallback ID) when type === "file" */
  fileId?: string;
  /** Original filename when type === "file" */
  filename?: string;
  /** File size in bytes when type === "file" */
  size?: number;
  /** MIME type when type === "file" */
  mimeType?: string;
  /** ISO timestamp */
  createdAt: string;
}

export interface RoomResponse {
  roomCode: string;
  isPublic: boolean;
  items: RoomItem[];
  nextResetIso: string;
  storageMode: "gdrive" | "local-fallback";
  datastoreMode: "supabase" | "redis" | "local-fallback";
}
