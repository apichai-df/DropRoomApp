"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ClipboardPaste,
  CloudUpload,
  Copy,
  Download,
  File as FileIcon,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  QrCode,
  Send,
  Share2,
  Trash2,
  AlertTriangle,
  Clock,
  Wifi,
  Loader2,
} from "lucide-react";
import { LanguageToggle } from "@/components/LanguageToggle";
import { QrCodeModal } from "@/components/QrCodeModal";
import { useLanguage } from "@/components/LanguageProvider";
import {
  formatCountdown,
  formatFileSize,
  formatRelativeTime,
  getNextBangkokMidnight,
} from "@/lib/time";
import type { RoomItem, RoomResponse } from "@/types/room";

interface RoomClientProps {
  roomCode: string;
  isPublic: boolean;
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export function RoomClient({ roomCode, isPublic }: RoomClientProps) {
  const router = useRouter();
  const { locale, t } = useLanguage();

  const [items, setItems] = useState<RoomItem[]>([]);
  const [nextResetIso, setNextResetIso] = useState<string>(() =>
    getNextBangkokMidnight().toISOString()
  );
  const [countdown, setCountdown] = useState<string>("00:00:00");
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [storageMode, setStorageMode] = useState<"gdrive" | "local-fallback">("gdrive");
  const [datastoreMode, setDatastoreMode] = useState<
    "supabase" | "redis" | "local-fallback"
  >("supabase");

  // UI States
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [codeCopied, setCodeCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState("");

  // Text snippet form
  const [textInput, setTextInput] = useState("");
  const [isSharingText, setIsSharingText] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // File upload & Drag-and-Drop
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingPage, setIsDraggingPage] = useState(false);
  const dragCounterRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Resolve current URL for QR modal & share link
  useEffect(() => {
    if (typeof window !== "undefined") {
      setShareUrl(`${window.location.origin}/room/${roomCode}`);
    }
  }, [roomCode]);

  // Fetch room items
  const fetchRoom = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load room");
      const data = (await res.json()) as RoomResponse;
      setItems(data.items);
      setNextResetIso(data.nextResetIso);
      setStorageMode(data.storageMode);
      setDatastoreMode(data.datastoreMode);
      setIsConnected(true);
    } catch {
      setIsConnected(false);
    }
  }, [roomCode]);

  // Initial load + 3s smart polling
  useEffect(() => {
    fetchRoom();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchRoom();
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [fetchRoom]);

  // Live 1s countdown to 00:00 UTC+7
  useEffect(() => {
    const update = () => setCountdown(formatCountdown(nextResetIso));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [nextResetIso]);

  // Upload multiple files sequentially/parallel cleanly
  const handleFilesUpload = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setUploadError(null);

      for (const file of files) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          setUploadError(`${t.fileTooLarge} ${file.name}`);
          return;
        }
      }

      setIsUploading(true);
      try {
        for (const file of files) {
          const formData = new FormData();
          formData.append("file", file);

          const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/upload`, {
            method: "POST",
            body: formData,
          });
          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.error || t.uploadFailed);
          }
          const data = (await res.json()) as { items: RoomItem[] };
          setItems(data.items);
        }
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : t.uploadFailed);
      } finally {
        setIsUploading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    },
    [roomCode, t.fileTooLarge, t.uploadFailed]
  );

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
        handleFilesUpload(e.dataTransfer.files);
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
  }, [handleFilesUpload]);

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
        body: JSON.stringify({ text: trimmed }),
      });
      if (res.ok) {
        const data = (await res.json()) as { items: RoomItem[] };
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
        setItems(data.items);
      }
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const getFileExtension = (filename?: string) => {
    if (!filename || !filename.includes(".")) return "FILE";
    const ext = filename.split(".").pop()?.toUpperCase() || "FILE";
    return ext.slice(0, 6);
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

      {/* Local Dev Fallback Notice (only shown when .env Drive/Redis is unconfigured) */}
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
            {isUploading ? (
              <>
                <Loader2 className="w-9 h-9 text-cyan-400 animate-spin" />
                <span className="text-sm font-medium text-cyan-200">{t.uploading}</span>
              </>
            ) : (
              <>
                <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-cyan-300 group-hover:scale-105 transition-transform">
                  <CloudUpload className="w-6 h-6" />
                </div>
                <p className="text-sm font-medium text-slate-200">{t.dropzonePrompt}</p>
                <p className="text-xs text-slate-400">{t.dropzoneSub}</p>
              </>
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                handleFilesUpload(e.target.files);
              }
            }}
          />

          {uploadError && (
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
              {t.sharedItems} ({items.length})
            </h2>

            {/* Live Amber Countdown Pill */}
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-mono">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {t.resetsIn} {countdown}
              </span>
            </span>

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

          {/* View Switcher (Grid / List) */}
          <div className="inline-flex items-center rounded-xl p-1 bg-slate-950/70 border border-indigo-500/25">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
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
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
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

        {/* Empty State */}
        {items.length === 0 ? (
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
        ) : viewMode === "grid" ? (
          /* Grid View */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => {
              const isText = item.type === "text";
              const isConfirming = confirmDeleteId === item.id;
              return (
                <article
                  key={item.id}
                  className="glass-panel-soft p-4 flex flex-col justify-between gap-3 hover:border-cyan-400/40 transition-colors"
                >
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold tracking-wider ${
                          isText
                            ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/30"
                            : "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30"
                        }`}
                      >
                        {isText ? t.textBadge : getFileExtension(item.filename)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatRelativeTime(item.createdAt, locale)}
                      </span>
                    </div>

                    {isText ? (
                      <p className="text-sm text-slate-200 whitespace-pre-wrap break-words line-clamp-5 bg-slate-950/60 rounded-lg p-3 border border-slate-800/70">
                        {item.textContent}
                      </p>
                    ) : (
                      <div className="flex items-center gap-3 bg-slate-950/60 rounded-lg p-3 border border-slate-800/70">
                        <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                          <FileIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-100 truncate">
                            {item.filename}
                          </p>
                          <p className="text-xs text-slate-400">
                            {formatFileSize(item.size)}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    {isText ? (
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
                    ) : (
                      <a
                        href={`/api/files/${encodeURIComponent(item.fileId || "")}/download`}
                        className="flex-1 py-2 px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.download}</span>
                      </a>
                    )}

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
            })}
          </div>
        ) : (
          /* List / Details View */
          <div className="flex flex-col gap-2.5">
            {items.map((item) => {
              const isText = item.type === "text";
              const isConfirming = confirmDeleteId === item.id;
              return (
                <div
                  key={item.id}
                  className="glass-panel-soft px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:border-cyan-400/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold tracking-wider shrink-0 ${
                        isText
                          ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/30"
                          : "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30"
                      }`}
                    >
                      {isText ? t.textBadge : getFileExtension(item.filename)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-100 truncate">
                        {isText ? item.textContent : item.filename}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {!isText && `${formatFileSize(item.size)} • `}
                        {formatRelativeTime(item.createdAt, locale)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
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
                        href={`/api/files/${encodeURIComponent(item.fileId || "")}/download`}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-100 text-xs font-semibold flex items-center gap-1.5 transition-all"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.download}</span>
                      </a>
                    )}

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
            })}
          </div>
        )}
      </section>

      <QrCodeModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        roomCode={roomCode}
        isPublic={isPublic}
        shareUrl={shareUrl}
      />
    </main>
  );
}
