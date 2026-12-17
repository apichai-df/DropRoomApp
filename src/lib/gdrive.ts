import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { Readable } from "stream";
import crypto from "crypto";
import { google, type drive_v3 } from "googleapis";

const LOCAL_UPLOAD_DIR = path.join(process.cwd(), ".droproom-local-uploads");

function hasServiceAccountConfig(): boolean {
  return Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      process.env.GOOGLE_PRIVATE_KEY &&
      process.env.GOOGLE_DRIVE_FOLDER_ID
  );
}

function hasOAuthConfig(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN &&
      process.env.GOOGLE_DRIVE_FOLDER_ID
  );
}

function hasAppsScriptConfig(): boolean {
  return Boolean(process.env.GOOGLE_APPS_SCRIPT_URL);
}

export function getStorageMode(): "gdrive" | "local-fallback" {
  return hasServiceAccountConfig() || hasOAuthConfig() || hasAppsScriptConfig()
    ? "gdrive"
    : "local-fallback";
}

function createDriveClient(): drive_v3.Drive | null {
  if (hasServiceAccountConfig()) {
    const privateKey = process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n");
    const auth = new google.auth.JWT({
      email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!,
      key: privateKey,
      scopes: ["https://www.googleapis.com/auth/drive.file", "https://www.googleapis.com/auth/drive"],
    });
    return google.drive({ version: "v3", auth });
  }

  if (hasOAuthConfig()) {
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID!,
      process.env.GOOGLE_CLIENT_SECRET!
    );
    oauth2Client.setCredentials({
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN!,
    });
    return google.drive({ version: "v3", auth: oauth2Client });
  }

  return null;
}

export interface UploadedDriveFile {
  fileId: string;
  filename: string;
  mimeType: string;
  size: number;
}

export async function uploadFileToDrive(params: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  roomCode: string;
}): Promise<UploadedDriveFile> {
  const { buffer, filename, mimeType, roomCode } = params;
  const drive = createDriveClient();
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

  if (drive && folderId) {
    const stream = Readable.from(buffer);
    const response = await drive.files.create({
      requestBody: {
        name: `[${roomCode}] ${filename}`,
        parents: [folderId],
        description: JSON.stringify({
          app: "DropRoom",
          roomCode,
          originalName: filename,
          uploadedAt: new Date().toISOString(),
        }),
      },
      media: {
        mimeType: mimeType || "application/octet-stream",
        body: stream,
      },
      fields: "id, name, size, mimeType",
      supportsAllDrives: true,
    });

    const file = response.data;
    if (!file.id) {
      throw new Error("Google Drive did not return a file ID");
    }

    return {
      fileId: file.id,
      filename,
      mimeType: file.mimeType || mimeType || "application/octet-stream",
      size: file.size ? Number(file.size) : buffer.length,
    };
  }

  // Option C: Google Apps Script Web App Bridge (No Google Cloud Console required)
  if (hasAppsScriptConfig()) {
    const gasRes = await fetch(process.env.GOOGLE_APPS_SCRIPT_URL!, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upload",
        folderId: folderId || "",
        roomCode,
        filename,
        mimeType: mimeType || "application/octet-stream",
        base64: buffer.toString("base64"),
      }),
      redirect: "follow",
    });

    const gasData = (await gasRes.json()) as {
      ok?: boolean;
      fileId?: string;
      filename?: string;
      mimeType?: string;
      size?: number;
      error?: string;
    };

    if (!gasRes.ok || !gasData.ok || !gasData.fileId) {
      throw new Error(gasData.error || "Apps Script upload failed");
    }

    return {
      fileId: gasData.fileId,
      filename: gasData.filename || filename,
      mimeType: gasData.mimeType || mimeType || "application/octet-stream",
      size: gasData.size ?? buffer.length,
    };
  }

  // Local development fallback when Google Drive credentials are not configured
  await fsp.mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const localId = `local_${crypto.randomUUID()}`;
  const filePath = path.join(LOCAL_UPLOAD_DIR, localId);
  const metaPath = path.join(LOCAL_UPLOAD_DIR, `${localId}.json`);

  await fsp.writeFile(filePath, buffer);
  await fsp.writeFile(
    metaPath,
    JSON.stringify({
      fileId: localId,
      filename,
      mimeType: mimeType || "application/octet-stream",
      size: buffer.length,
      roomCode,
      createdAt: new Date().toISOString(),
    }),
    "utf-8"
  );

  return {
    fileId: localId,
    filename,
    mimeType: mimeType || "application/octet-stream",
    size: buffer.length,
  };
}

export interface DownloadableDriveFile {
  stream: Readable;
  filename: string;
  mimeType: string;
  size?: number;
}

export async function downloadFileFromDrive(fileId: string): Promise<DownloadableDriveFile | null> {
  if (fileId.startsWith("local_")) {
    const safeId = path.basename(fileId);
    const filePath = path.join(LOCAL_UPLOAD_DIR, safeId);
    const metaPath = path.join(LOCAL_UPLOAD_DIR, `${safeId}.json`);
    try {
      const metaRaw = await fsp.readFile(metaPath, "utf-8");
      const meta = JSON.parse(metaRaw) as {
        filename: string;
        mimeType: string;
        size: number;
      };
      const stream = fs.createReadStream(filePath);
      return {
        stream,
        filename: meta.filename,
        mimeType: meta.mimeType,
        size: meta.size,
      };
    } catch {
      return null;
    }
  }

  const drive = createDriveClient();
  if (!drive && hasAppsScriptConfig()) {
    try {
      const url = new URL(process.env.GOOGLE_APPS_SCRIPT_URL!);
      url.searchParams.set("action", "download");
      url.searchParams.set("fileId", fileId);

      const gasRes = await fetch(url.toString(), { redirect: "follow" });
      const gasData = (await gasRes.json()) as {
        ok?: boolean;
        filename?: string;
        mimeType?: string;
        size?: number;
        base64?: string;
      };

      if (!gasRes.ok || !gasData.ok || !gasData.base64) {
        return null;
      }

      const fileBuffer = Buffer.from(gasData.base64, "base64");
      return {
        stream: Readable.from(fileBuffer),
        filename: gasData.filename || "download",
        mimeType: gasData.mimeType || "application/octet-stream",
        size: gasData.size ?? fileBuffer.length,
      };
    } catch {
      return null;
    }
  }

  if (!drive) {
    throw new Error("Google Drive client is not configured");
  }

  try {
    const metaRes = await drive.files.get({
      fileId,
      fields: "id, name, mimeType, size, description",
      supportsAllDrives: true,
    });

    let filename = metaRes.data.name || "download";
    if (metaRes.data.description) {
      try {
        const desc = JSON.parse(metaRes.data.description) as { originalName?: string };
        if (desc.originalName) filename = desc.originalName;
      } catch {
        // Ignore non-JSON description
      }
    }

    const mediaRes = await drive.files.get(
      {
        fileId,
        alt: "media",
        supportsAllDrives: true,
      },
      { responseType: "stream" }
    );

    return {
      stream: mediaRes.data as Readable,
      filename,
      mimeType: metaRes.data.mimeType || "application/octet-stream",
      size: metaRes.data.size ? Number(metaRes.data.size) : undefined,
    };
  } catch {
    return null;
  }
}
