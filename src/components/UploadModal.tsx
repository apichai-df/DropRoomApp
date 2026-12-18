"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, CloudUpload, File as FileIcon, Loader2, User } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { formatFileSize } from "@/lib/time";

interface UploadModalProps {
  isOpen: boolean;
  files: File[];
  defaultSenderName: string;
  isUploading: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (payload: {
    files: File[];
    senderName: string;
    title: string;
    description: string;
  }) => Promise<void>;
}

export function UploadModal({
  isOpen,
  files,
  defaultSenderName,
  isUploading,
  error,
  onClose,
  onConfirm,
}: UploadModalProps) {
  const { t } = useLanguage();
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (isOpen) {
      setSenderName(defaultSenderName);
      setTitle(files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") : "");
      setDescription("");
    }
  }, [isOpen, defaultSenderName, files]);

  // Create object URLs for image previews
  const previews = useMemo(() => {
    return files.map((file) => {
      const isImage = file.type.startsWith("image/");
      return {
        file,
        isImage,
        url: isImage ? URL.createObjectURL(file) : null,
      };
    });
  }, [files]);

  useEffect(() => {
    return () => {
      previews.forEach((p) => {
        if (p.url) URL.revokeObjectURL(p.url);
      });
    };
  }, [previews]);

  if (!isOpen || files.length === 0) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirm({
      files,
      senderName: senderName.trim(),
      title: title.trim(),
      description: description.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={() => !isUploading && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="glass-panel w-full max-w-lg p-6 relative flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          disabled={isUploading}
          onClick={onClose}
          aria-label={t.close}
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer disabled:opacity-40"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 pr-8">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
            <CloudUpload className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-white">
              {t.uploadModalTitle}
            </h2>
            <p className="text-xs text-slate-400">
              {t.selectedFilesCount}: {files.length}
            </p>
          </div>
        </div>

        {/* Selected Files Preview List */}
        <div className="flex flex-col gap-2 max-h-44 overflow-y-auto pr-1">
          {previews.map(({ file, isImage, url }, idx) => (
            <div
              key={`${file.name}-${idx}`}
              className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-950/75 border border-indigo-500/25"
            >
              {isImage && url ? (
                <img
                  src={url}
                  alt={file.name}
                  className="w-12 h-12 rounded-lg object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <FileIcon className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-100 truncate">
                  {file.name}
                </p>
                <p className="text-xs text-slate-400">{formatFileSize(file.size)}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Sender Name */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-cyan-400" />
            <span>{t.senderLabel}</span>
          </label>
          <input
            type="text"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            maxLength={40}
            placeholder={t.senderPlaceholder}
            className="w-full px-3.5 py-2 rounded-xl bg-slate-950/75 border border-indigo-500/30 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        {/* Custom Item Title */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-slate-300">
            {t.itemTitleLabel}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder={t.itemTitlePlaceholder}
            className="w-full px-3.5 py-2 rounded-xl bg-slate-950/75 border border-indigo-500/30 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        {/* Description / Notes */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-slate-300">
            {t.itemDescLabel}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
            placeholder={t.itemDescPlaceholder}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-indigo-500/30 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 resize-none"
          />
        </div>

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-slate-700 text-slate-300 text-sm font-medium cursor-pointer disabled:opacity-40"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={isUploading}
            className="px-5 py-2.5 rounded-xl gradient-primary gradient-primary-hover text-white text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isUploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CloudUpload className="w-4 h-4" />
            )}
            <span>{isUploading ? t.uploading : t.confirmUpload}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
