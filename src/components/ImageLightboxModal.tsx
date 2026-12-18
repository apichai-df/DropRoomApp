"use client";

import React from "react";
import { X, Download } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

interface ImageLightboxModalProps {
  imageUrl: string | null;
  downloadUrl: string | null;
  title: string;
  onClose: () => void;
}

export function ImageLightboxModal({
  imageUrl,
  downloadUrl,
  title,
  onClose,
}: ImageLightboxModalProps) {
  const { t } = useLanguage();

  if (!imageUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative max-w-4xl w-full flex flex-col items-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between gap-3 px-2">
          <p className="text-sm font-medium text-white truncate">{title}</p>
          <div className="flex items-center gap-2 shrink-0">
            {downloadUrl && (
              <a
                href={downloadUrl}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-100 text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.download}</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="p-2 rounded-lg bg-slate-900/80 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <img
          src={imageUrl}
          alt={title}
          className="max-h-[80vh] w-auto rounded-2xl border border-indigo-500/30 shadow-2xl object-contain bg-slate-950/60"
        />
      </div>
    </div>
  );
}
