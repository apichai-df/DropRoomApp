"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Check,
  ClipboardPaste,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  File as FileIcon,
  FileArchive,
  FileText,
  FolderOpen,
  Layers,
  LayoutGrid,
  List,
  Pin,
  QrCode,
  Search,
  Send,
  Share2,
  Trash2,
  User,
  X,
  AlertTriangle,
  Wifi,
  Loader2,
  Maximize2,
} from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { ResetCountdown } from "@/components/ResetCountdown";
import { useLanguage } from "@/components/LanguageProvider";
import {
  formatFileSize,
  formatRelativeTime,
  getNextBangkokMidnight,
} from "@/lib/time";
import type { RoomItem, RoomResponse } from "@/types/room";

// Lazy-load heavy modals (e.g. qrcode library) only when opened
const QrCodeModal = dynamic(
  () => import("@/components/QrCodeModal").then((m) => m.QrCodeModal),
  { ssr: false }
);
const UploadModal = dynamic(
  () => import("@/components/UploadModal").then((m) => m.UploadModal),
  { ssr: false }
);
const ImageLightboxModal = dynamic(
  () =>
    import("@/components/ImageLightboxModal").then((m) => m.ImageLightboxModal),
  { ssr: false }
);

function getItemsSignature(list: RoomItem[]): string {
  return list.map((i) => `${i.id}:${i.pinned ? 1 : 0}`).join("|");
}

interface RoomClientProps {
  roomCode: string;
  isPublic: boolean;
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const SENDER_STORAGE_KEY = "droproom_sender_name";

function isImageItem(item: RoomItem): boolean {
  if (item.type !== "file") return false;
  if (item.mimeType?.startsWith("image/")) return true;
  if (!item.filename) return false;
  return /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(item.filename);
}

function extractFirstUrl(text?: string): string | null {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : null;
}

export function RoomClient({ roomCode, isPublic }: RoomClientProps) {
  const router = useRouter();
  const { locale, t } = useLanguage();

  const [items, setItems] = useState<RoomItem[]>([]);
  const [nextResetIso, setNextResetIso] = useState<string>(() =>
    getNextBangkokMidnight().toISOString()
  );
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const itemsSigRef = useRef<string>("");
  const isFetchingRef = useRef<boolean>(false);
  const [storageMode, setStorageMode] = useState<"gdrive" | "local-fallback">("gdrive");
  const [datastoreMode, setDatastoreMode] = useState<
    "supabase" | "redis" | "local-fallback"
  >("supabase");

  // Sender Name (persisted in localStorage)
  const [senderName, setSenderName] = useState<string>("");

  // UI States
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedSender, setSelectedSender] = useState<string>("__ALL__");
  const [groupBySender, setGroupBySender] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<"all" | "image" | "file" | "text">("all");
  const [confirmClearRoom, setConfirmClearRoom] = useState<boolean>(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedOnceRef = useRef<boolean>(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState("");

  // Lightbox state
  const [lightboxItem, setLightboxItem] = useState<RoomItem | null>(null);

  // Text snippet form
  const [textInput, setTextInput] = useState("");
  const [isSharingText, setIsSharingText] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // File upload Modal & Drag-and-Drop
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingPage, setIsDraggingPage] = useState(false);
  const dragCounterRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load saved sender name
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SENDER_STORAGE_KEY);
      if (saved) setSenderName(saved);
    } catch {
      // Ignore
    }
  }, []);

  const handleSenderNameChange = (value: string) => {
    setSenderName(value);
    try {
      localStorage.setItem(SENDER_STORAGE_KEY, value);
    } catch {
      // Ignore
    }
  };

  // Resolve current URL for QR modal & share link
  useEffect(() => {
    if (typeof window !== "undefined") {
      setShareUrl(`${window.location.origin}/room/${roomCode}`);
    }
  }, [roomCode]);

  // Show toast helper
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // Fetch room items with in-flight guard and signature diffing
  const fetchRoom = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load room");
      const data = (await res.json()) as RoomResponse;

      if (hasLoadedOnceRef.current) {
        const newlyAdded = data.items.filter((i) => !knownIdsRef.current.has(i.id));
        if (newlyAdded.length > 0) {
          const newest = newlyAdded[0];
          const label =
            newest.title || newest.filename || newest.textContent?.slice(0, 32) || "";
          showToast(`${t.newItemToast}${label ? `: ${label}` : ""}`);
        }
      }

      const nextSig = getItemsSignature(data.items);
      if (nextSig !== itemsSigRef.current) {
        itemsSigRef.current = nextSig;
        knownIdsRef.current = new Set(data.items.map((i) => i.id));
        setItems(data.items);
      }

      hasLoadedOnceRef.current = true;
      setNextResetIso((prev) =>
        prev === data.nextResetIso ? prev : data.nextResetIso
      );
      setStorageMode((prev) =>
        prev === data.storageMode ? prev : data.storageMode
      );
      setDatastoreMode((prev) =>
        prev === data.datastoreMode ? prev : data.datastoreMode
      );
      setIsConnected(true);
    } catch {
      setIsConnected(false);
    } finally {
      isFetchingRef.current = false;
    }
  }, [roomCode, showToast, t.newItemToast]);

  // Initial load + adaptive 4s smart polling + instant refresh on tab focus
  useEffect(() => {
    fetchRoom();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchRoom();
      }
    }, 4000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchRoom();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchRoom]);

  // Open Upload Modal when files are selected or dropped
  const handleSelectFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setUploadError(null);
      for (const file of files) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          setUploadError(`${t.fileTooLarge} ${file.name}`);
          return;
        }
      }

      setPendingFiles(files);
      setIsUploadModalOpen(true);
    },
    [t.fileTooLarge]
  );

  // Confirm upload from Modal
  const handleConfirmUpload = async (payload: {
    files: File[];
    senderName: string;
    title: string;
    description: string;
  }) => {
    setUploadError(null);
    setIsUploading(true);

    if (payload.senderName && payload.senderName !== senderName) {
      handleSenderNameChange(payload.senderName);
    }

    try {
      for (let i = 0; i < payload.files.length; i++) {
        const file = payload.files[i];
        const formData = new FormData();
        formData.append("file", file);
        if (payload.senderName) formData.append("senderName", payload.senderName);
        if (payload.title) {
          const itemTitle =
            payload.files.length > 1 ? `${payload.title} (${i + 1})` : payload.title;
          formData.append("title", itemTitle);
        }
        if (payload.description) formData.append("description", payload.description);

        const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/upload`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || t.uploadFailed);
        }
        const data = (await res.json()) as { items: RoomItem[] };
        itemsSigRef.current = getItemsSignature(data.items);
        knownIdsRef.current = new Set(data.items.map((i) => i.id));
        setItems(data.items);
      }
      setIsUploadModalOpen(false);
      setPendingFiles([]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : t.uploadFailed);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Full-page drag overlay listeners
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.types.includes("Files")) {
        dragCounterRef.current += 1;
        setIsDraggingPage(true);
      }
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDraggingPage(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingPage(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        handleSelectFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [handleSelectFiles]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl || window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        setTextInput((prev) => (prev ? `${prev}\n${clipText}` : clipText));
        textareaRef.current?.focus();
      }
    } catch {
      textareaRef.current?.focus();
    }
  };

  const handleShareText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || isSharingText) return;

    setIsSharingText(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          senderName: senderName.trim() || undefined,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { items: RoomItem[] };
        itemsSigRef.current = getItemsSignature(data.items);
        knownIdsRef.current = new Set(data.items.map((i) => i.id));
        setItems(data.items);
        setTextInput("");
      }
    } finally {
      setIsSharingText(false);
    }
  };

  const handleCopyItemText = async (item: RoomItem) => {
    if (!item.textContent) return;
    try {
      await navigator.clipboard.writeText(item.textContent);
      setCopiedItemId(item.id);
      setTimeout(() => setCopiedItemId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(roomCode)}?itemId=${encodeURIComponent(itemId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as { items: RoomItem[] };
        itemsSigRef.current = getItemsSignature(data.items);
        knownIdsRef.current = new Set(data.items.map((i) => i.id));
        setItems(data.items);
      }
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const handleTogglePin = async (item: RoomItem) => {
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: item.id, pinned: !item.pinned }),
    });
    if (res.ok) {
      const data = (await res.json()) as { items: RoomItem[] };
      knownIdsRef.current = new Set(data.items.map((i) => i.id));
      setItems(data.items);
    }
  };

  const handleClearRoom = async () => {
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(roomCode)}?clearAll=1`,
        { method: "DELETE" }
      );
      if (res.ok) {
        itemsSigRef.current = "";
        knownIdsRef.current = new Set();
        setItems([]);
      }
    } finally {
      setConfirmClearRoom(false);
    }
  };

  const handleDownloadZip = async () => {
    if (isDownloadingZip) return;
    setIsDownloadingZip(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/zip`);
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `DropRoom-${roomCode}.zip`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const getFileExtension = (filename?: string) => {
    if (!filename || !filename.includes(".")) return "FILE";
    const ext = filename.split(".").pop()?.toUpperCase() || "FILE";
    return ext.slice(0, 6);
  };

  const getSenderLabel = useCallback(
    (item: RoomItem) => item.senderName?.trim() || t.anonymousSender,
    [t.anonymousSender]
  );

  // Build unique sender list with counts for filtering
  const senderStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      const label = getSenderLabel(item);
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [items, getSenderLabel]);

  // Reset filter if selected sender no longer exists
  useEffect(() => {
    if (
      selectedSender !== "__ALL__" &&
      !senderStats.some((s) => s.name === selectedSender)
    ) {
      setSelectedSender("__ALL__");
    }
  }, [senderStats, selectedSender]);

  const hasFiles = useMemo(
    () => items.some((item) => item.type === "file" && item.fileId),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedSender !== "__ALL__" && getSenderLabel(item) !== selectedSender) {
        return false;
      }
      if (typeFilter === "image" && !isImageItem(item)) return false;
      if (typeFilter === "file" && (item.type !== "file" || isImageItem(item))) return false;
      if (typeFilter === "text" && item.type !== "text") return false;

      if (q) {
        const haystack = [
          item.title,
          item.filename,
          item.description,
          item.textContent,
          item.senderName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedSender, typeFilter, searchQuery, getSenderLabel]);

  const groupedBySender = useMemo(() => {
    const groups = new Map<string, RoomItem[]>();
    for (const item of filteredItems) {
      const label = getSenderLabel(item);
      const list = groups.get(label) ?? [];
      list.push(item);
      groups.set(label, list);
    }
    return Array.from(groups.entries()).map(([sender, groupItems]) => ({
      sender,
      items: groupItems,
    }));
  }, [filteredItems, getSenderLabel]);

  const renderItemCard = (item: RoomItem) => {
    const isText = item.type === "text";
    const isImage = isImageItem(item);
    const isConfirming = confirmDeleteId === item.id;
    const senderLabel = getSenderLabel(item);
    const detectedUrl = isText ? extractFirstUrl(item.textContent) : null;
    const inlineImgUrl = item.fileId
      ? `/api/files/${encodeURIComponent(item.fileId)}/download?inline=1`
      : "";
    const downloadUrl = item.fileId
      ? `/api/files/${encodeURIComponent(item.fileId)}/download`
      : "";

    if (viewMode === "list") {
      return (
        <div
          key={item.id}
          className="glass-panel-soft px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:border-cyan-400/40 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {isImage && item.fileId ? (
              <button
                type="button"
                onClick={() => setLightboxItem(item)}
                className="w-11 h-11 rounded-lg overflow-hidden border border-cyan-400/35 shrink-0 cursor-pointer group relative"
                title={t.previewImage}
              >
                <img
                  src={inlineImgUrl}
                  alt={item.title || item.filename || "Preview"}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                />
              </button>
            ) : (
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold tracking-wider shrink-0 ${
                  isText
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/30"
                    : "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30"
                }`}
              >
                {isText ? t.textBadge : getFileExtension(item.filename)}
              </span>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-medium text-slate-100 truncate">
                  {isText ? item.textContent : item.title || item.filename}
                </p>
                <span className="px-2 py-0.5 rounded-full bg-slate-800/90 border border-indigo-400/25 text-[10px] text-cyan-200 inline-flex items-center gap-1 shrink-0">
                  <User className="w-2.5 h-2.5" />
                  <span>{senderLabel}</span>
                </span>
              </div>
              {item.description && (
                <p className="text-xs text-slate-300/90 truncate mt-0.5">
                  {item.description}
                </p>
              )}
              <p className="text-[11px] text-slate-400 mt-0.5">
                {!isText && item.title && item.filename ? `${item.filename} • ` : ""}
                {!isText && `${formatFileSize(item.size)} • `}
                {formatRelativeTime(item.createdAt, locale)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {detectedUrl && (
              <a
                href={detectedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-cyan-200 text-xs font-medium flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t.openLink}</span>
              </a>
            )}
            {isText ? (
              <button
                type="button"
                onClick={() => handleCopyItemText(item)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
                  copiedItemId === item.id
                    ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                    : "bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/30 text-indigo-100"
                }`}
              >
                {copiedItemId === item.id ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedItemId === item.id ? t.copied : t.copy}</span>
              </button>
            ) : (
              <a
                href={downloadUrl}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-100 text-xs font-semibold flex items-center gap-1.5 transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.download}</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => handleTogglePin(item)}
              title={item.pinned ? t.unpin : t.pin}
              className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                item.pinned
                  ? "bg-amber-500/20 border-amber-400/50 text-amber-300"
                  : "bg-slate-900/70 hover:bg-amber-500/15 border-slate-700/70 text-slate-400 hover:text-amber-300"
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>

            {isConfirming ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleDeleteItem(item.id)}
                  className="px-2.5 py-1.5 rounded-lg bg-red-500/25 hover:bg-red-500/40 border border-red-500/50 text-red-200 text-xs font-semibold cursor-pointer"
                >
                  {t.confirmDelete}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                >
                  {t.cancel}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(item.id)}
                aria-label={t.delete}
                className="p-1.5 rounded-lg bg-slate-900/70 hover:bg-red-500/20 border border-slate-700/70 hover:border-red-500/40 text-slate-400 hover:text-red-300 transition-all cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      );
    }

    // Grid View Card
    return (
      <article
        key={item.id}
        className={`glass-panel-soft p-4 flex flex-col justify-between gap-3 transition-colors ${
          item.pinned
            ? "border-amber-400/50 shadow-[0_0_20px_rgba(245,158,11,0.12)]"
            : "hover:border-cyan-400/40"
        }`}
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold tracking-wider shrink-0 ${
                  isText
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/30"
                    : "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30"
                }`}
              >
                {isText ? t.textBadge : getFileExtension(item.filename)}
              </span>
              {item.pinned && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-bold shrink-0">
                  {t.pinnedBadge}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-slate-900/90 border border-indigo-400/25 text-[11px] text-cyan-200 inline-flex items-center gap-1 truncate">
                <User className="w-2.5 h-2.5 shrink-0" />
                <span className="truncate">{senderLabel}</span>
              </span>
            </div>
            <span className="text-[11px] text-slate-400 shrink-0">
              {formatRelativeTime(item.createdAt, locale)}
            </span>
          </div>

          {isText ? (
            <p className="text-sm text-slate-200 whitespace-pre-wrap break-words line-clamp-5 bg-slate-950/60 rounded-lg p-3 border border-slate-800/70">
              {item.textContent}
            </p>
          ) : isImage && item.fileId ? (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setLightboxItem(item)}
                className="relative w-full h-44 rounded-xl overflow-hidden bg-slate-950/80 border border-slate-800/80 group cursor-pointer"
                title={t.previewImage}
              >
                <img
                  src={inlineImgUrl}
                  alt={item.title || item.filename || "Image preview"}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1.5 rounded-lg bg-slate-950/80 text-white text-xs font-medium flex items-center gap-1.5 border border-white/15">
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>{t.previewImage}</span>
                  </span>
                </div>
              </button>
              <div className="px-1">
                <p className="text-sm font-semibold text-slate-100 truncate">
                  {item.title || item.filename}
                </p>
                {item.description && (
                  <p className="text-xs text-slate-300 line-clamp-2 mt-0.5">
                    {item.description}
                  </p>
                )}
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {item.title && item.filename ? `${item.filename} • ` : ""}
                  {formatFileSize(item.size)}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 bg-slate-950/60 rounded-lg p-3 border border-slate-800/70">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <FileIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-100 truncate">
                    {item.title || item.filename}
                  </p>
                  <p className="text-xs text-slate-400 truncate">
                    {item.title && item.filename ? `${item.filename} • ` : ""}
                    {formatFileSize(item.size)}
                  </p>
                </div>
              </div>
              {item.description && (
                <p className="text-xs text-slate-300 whitespace-pre-wrap break-words line-clamp-3 border-t border-slate-800/80 pt-2">
                  {item.description}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 pt-1">
          {isText ? (
            <div className="flex-1 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopyItemText(item)}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                  copiedItemId === item.id
                    ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                    : "bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/30 text-indigo-100"
                }`}
              >
                {copiedItemId === item.id ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedItemId === item.id ? t.copied : t.copy}</span>
              </button>
              {detectedUrl && (
                <a
                  href={detectedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t.openLink}
                  className="p-2 rounded-lg bg-slate-900/75 hover:bg-slate-800 border border-slate-700 text-cyan-300 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ) : (
            <a
              href={downloadUrl}
              className="flex-1 py-2 px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.download}</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => handleTogglePin(item)}
            title={item.pinned ? t.unpin : t.pin}
            className={`p-2 rounded-lg border transition-all cursor-pointer ${
              item.pinned
                ? "bg-amber-500/20 border-amber-400/50 text-amber-300"
                : "bg-slate-900/70 hover:bg-amber-500/15 border-slate-700/70 text-slate-400 hover:text-amber-300"
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>

          {isConfirming ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleDeleteItem(item.id)}
                className="px-2.5 py-2 rounded-lg bg-red-500/25 hover:bg-red-500/40 border border-red-500/50 text-red-200 text-xs font-semibold cursor-pointer"
              >
                {t.confirmDelete}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-2 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(item.id)}
              aria-label={t.delete}
              className="p-2 rounded-lg bg-slate-900/70 hover:bg-red-500/20 border border-slate-700/70 hover:border-red-500/40 text-slate-400 hover:text-red-300 transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 sm:px-6 lg:px-8 flex flex-col gap-5">
      {/* Full-Page Drag Overlay */}
      {isDraggingPage && (
        <div className="fixed inset-4 z-50 rounded-3xl bg-slate-950/85 backdrop-blur-md border-2 border-dashed border-cyan-400 animate-pulse-cyan flex flex-col items-center justify-center text-center p-6 pointer-events-none">
          <div className="w-16 h-16 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 mb-4">
            <CloudUpload className="w-8 h-8" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white">{t.dropOverlayTitle}</h2>
          <p className="mt-1 text-sm text-cyan-300">{t.dropOverlaySub}</p>
        </div>
      )}

      {/* Top Header Card */}
      <header className="glass-panel p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="px-3 py-2 rounded-xl bg-slate-900/70 hover:bg-red-500/15 border border-slate-700/70 hover:border-red-500/40 text-slate-300 hover:text-red-300 text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.leaveRoom}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            title={t.copy}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 flex items-center gap-2 transition-all cursor-pointer"
          >
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              {t.roomCodeLabel}:
            </span>
            <span className="font-mono font-bold text-sm sm:text-base tracking-widest text-white">
              {isPublic ? "PUBLIC" : roomCode}
            </span>
            {codeCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-cyan-300" />
            )}
          </button>

          {isPublic && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold tracking-wider">
              {t.publicBadge}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Sender Display Name Input */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/75 border border-indigo-500/30 focus-within:border-cyan-400 transition-colors">
            <User className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <input
              type="text"
              value={senderName}
              onChange={(e) => handleSenderNameChange(e.target.value)}
              maxLength={40}
              placeholder={t.senderPlaceholder}
              aria-label={t.senderLabel}
              className="w-32 sm:w-40 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
              linkCopied
                ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                : "bg-indigo-500/20 hover:bg-indigo-500/35 border-indigo-400/40 text-indigo-100"
            }`}
          >
            {linkCopied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
            <span>{linkCopied ? t.copied : t.copyShareLink}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsQrOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-cyan-500/35 text-cyan-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-cyan-400" />
            <span>{t.qrCode}</span>
          </button>

          <LanguageToggle />
        </div>
      </header>

      {/* Public Room Warning Banner */}
      {isPublic && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 px-4 py-3 flex items-start gap-3 text-amber-200 text-xs sm:text-sm">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{t.publicWarning}</span>
        </div>
      )}

      {/* Local Dev Fallback Notice */}
      {(storageMode === "local-fallback" || datastoreMode === "local-fallback") && (
        <div className="rounded-xl bg-indigo-500/10 border border-indigo-400/30 px-4 py-2.5 text-xs text-indigo-200/90 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
          <span>{t.localFallbackBanner}</span>
        </div>
      )}

      {/* 2-Column Input Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Share Text Snippet Card */}
        <form
          onSubmit={handleShareText}
          className="glass-panel p-5 flex flex-col gap-3.5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-semibold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-400" />
              <span>{t.shareTextTitle}</span>
            </h2>
            <button
              type="button"
              onClick={handlePasteClipboard}
              className="px-2.5 py-1 rounded-lg bg-slate-900/75 hover:bg-slate-800 border border-indigo-500/30 text-xs text-cyan-300 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>{t.paste}</span>
            </button>
          </div>

          <textarea
            ref={textareaRef}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            rows={4}
            placeholder={t.textPlaceholder}
            className="w-full rounded-xl bg-slate-950/75 border border-indigo-500/25 p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/40 resize-none transition-all"
          />

          <button
            type="submit"
            disabled={!textInput.trim() || isSharingText}
            className="w-full py-2.5 px-4 rounded-xl gradient-primary gradient-primary-hover disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {isSharingText ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{isSharingText ? t.sharing : t.shareSnippet}</span>
          </button>
        </form>

        {/* 2. File Dropzone Card */}
        <div className="glass-panel p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-semibold text-white flex items-center gap-2">
              <CloudUpload className="w-4 h-4 text-cyan-400" />
              <span>{t.uploadTitle}</span>
            </h2>
            <span className="text-[11px] font-mono text-slate-400">MAX 50MB</span>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="flex-1 min-h-[148px] rounded-xl border-2 border-dashed border-indigo-400/40 hover:border-cyan-400/70 bg-slate-950/50 hover:bg-slate-900/65 p-5 flex flex-col items-center justify-center text-center gap-2 transition-all cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-cyan-300 group-hover:scale-105 transition-transform">
              <CloudUpload className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-slate-200">{t.dropzonePrompt}</p>
            <p className="text-xs text-slate-400">{t.dropzoneSub}</p>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                handleSelectFiles(e.target.files);
              }
            }}
          />

          {uploadError && !isUploadModalOpen && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {uploadError}
            </p>
          )}
        </div>
      </section>

      {/* Shared Items Section */}
      <section className="glass-panel p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base sm:text-lg font-semibold text-white">
              {t.sharedItems} ({filteredItems.length})
            </h2>

            {/* Live Amber Countdown Pill (isolated component) */}
            <ResetCountdown nextResetIso={nextResetIso} label={t.resetsIn} />

            {/* Green Connected Pill */}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                isConnected
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : "bg-red-500/15 border-red-500/35 text-red-300"
              }`}
            >
              <Wifi className="w-3 h-3" />
              <span>{isConnected ? t.connected : t.reconnecting}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Download All as ZIP */}
            {hasFiles && (
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={isDownloadingZip}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                {isDownloadingZip ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileArchive className="w-3.5 h-3.5" />
                )}
                <span>{isDownloadingZip ? t.downloadingZip : t.downloadAllZip}</span>
              </button>
            )}

            {/* Clear Room */}
            {items.length > 0 &&
              (confirmClearRoom ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleClearRoom}
                    className="px-3 py-1.5 rounded-xl bg-red-500/25 hover:bg-red-500/40 border border-red-500/50 text-red-200 text-xs font-semibold cursor-pointer"
                  >
                    {t.confirmClearRoom}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearRoom(false)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearRoom(true)}
                  className="px-3 py-1.5 rounded-xl bg-slate-950/70 hover:bg-red-500/15 border border-indigo-500/25 hover:border-red-500/40 text-slate-300 hover:text-red-300 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.clearRoom}</span>
                </button>
              ))}

            {/* Group by Sender Toggle */}
            <button
              type="button"
              onClick={() => setGroupBySender((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 border transition-all cursor-pointer ${
                groupBySender
                  ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-200"
                  : "bg-slate-950/70 border-indigo-500/25 text-slate-300 hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{t.groupBySender}</span>
            </button>

            {/* View Switcher (Grid / List) */}
            <div className="inline-flex items-center rounded-xl p-1 bg-slate-950/70 border border-indigo-500/25">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-indigo-500/30 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{t.gridView}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewMode === "list"
                    ? "bg-indigo-500/30 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>{t.listView}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Search & Type Filter Bar */}
        {items.length > 0 && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950/75 border border-indigo-500/25 focus-within:border-cyan-400 transition-colors">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: "all", label: t.typeAll },
                  { id: "image", label: t.typeImages },
                  { id: "file", label: t.typeFiles },
                  { id: "text", label: t.typeText },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                    typeFilter === tab.id
                      ? "bg-indigo-500/30 border-indigo-400/50 text-white"
                      : "bg-slate-950/60 border-indigo-500/20 text-slate-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Sender Filter Pills */}
        {senderStats.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedSender("__ALL__")}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                selectedSender === "__ALL__"
                  ? "gradient-primary text-white border-transparent shadow-sm"
                  : "bg-slate-950/70 border-indigo-500/25 text-slate-300 hover:text-white"
              }`}
            >
              {t.filterAll} ({items.length})
            </button>
            {senderStats.map(({ name, count }) => (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedSender(name)}
                className={`px-3 py-1 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  selectedSender === name
                    ? "gradient-primary text-white border-transparent shadow-sm"
                    : "bg-slate-950/70 border-indigo-500/25 text-slate-300 hover:text-white"
                }`}
              >
                <User className="w-3 h-3" />
                <span>
                  {name} ({count})
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Empty State */}
        {filteredItems.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-400/25 flex items-center justify-center text-slate-400">
              <FolderOpen className="w-7 h-7" />
            </div>
            <h3 className="text-base font-semibold text-slate-200">{t.emptyTitle}</h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md">{t.emptyDesc}</p>
            <div className="mt-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-100 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <CloudUpload className="w-4 h-4 text-cyan-300" />
                <span>{t.quickUpload}</span>
              </button>
              <button
                type="button"
                onClick={() => textareaRef.current?.focus()}
                className="px-4 py-2 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <FileText className="w-4 h-4 text-indigo-300" />
                <span>{t.quickText}</span>
              </button>
            </div>
          </div>
        ) : groupBySender ? (
          /* Grouped by Sender View */
          <div className="flex flex-col gap-5">
            {groupedBySender.map((group) => (
              <div
                key={group.sender}
                className="rounded-2xl bg-slate-950/45 border border-indigo-500/25 p-4 flex flex-col gap-3"
              >
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-indigo-500/25 border border-indigo-400/35 flex items-center justify-center text-cyan-300">
                    <User className="w-4 h-4" />
                  </span>
                  <h3 className="text-sm font-semibold text-white">
                    {group.sender}
                  </h3>
                  <span className="text-xs text-slate-400">
                    ({group.items.length})
                  </span>
                </div>
                <div
                  className={
                    viewMode === "grid"
                      ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
                      : "flex flex-col gap-2.5"
                  }
                >
                  {group.items.map(renderItemCard)}
                </div>
              </div>
            ))}
          </div>
        ) : viewMode === "grid" ? (
          /* Grid View */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map(renderItemCard)}
          </div>
        ) : (
          /* List / Details View */
          <div className="flex flex-col gap-2.5">
            {filteredItems.map(renderItemCard)}
          </div>
        )}
      </section>

      {isQrOpen && (
        <QrCodeModal
          isOpen={isQrOpen}
          onClose={() => setIsQrOpen(false)}
          roomCode={roomCode}
          isPublic={isPublic}
          shareUrl={shareUrl}
        />
      )}

      {isUploadModalOpen && (
        <UploadModal
          isOpen={isUploadModalOpen}
          files={pendingFiles}
          defaultSenderName={senderName}
          isUploading={isUploading}
          error={uploadError}
          onClose={() => {
            if (!isUploading) {
              setIsUploadModalOpen(false);
              setPendingFiles([]);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }
          }}
          onConfirm={handleConfirmUpload}
        />
      )}

      {lightboxItem && (
        <ImageLightboxModal
          imageUrl={
            lightboxItem.fileId
              ? `/api/files/${encodeURIComponent(lightboxItem.fileId)}/download?inline=1`
              : null
          }
          downloadUrl={
            lightboxItem.fileId
              ? `/api/files/${encodeURIComponent(lightboxItem.fileId)}/download`
              : null
          }
          title={lightboxItem.title || lightboxItem.filename || ""}
          onClose={() => setLightboxItem(null)}
        />
      )}

      {/* Toast Notification for Incoming Items */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm glass-panel px-4 py-3 flex items-center gap-3 border-cyan-400/50 shadow-2xl">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <p className="text-xs sm:text-sm text-white font-medium flex-1 line-clamp-2">
            {toastMessage}
          </p>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </main>
  );
}
