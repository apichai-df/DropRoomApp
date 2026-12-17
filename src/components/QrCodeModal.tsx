"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { X, Copy, Check, Download, Clock } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useLanguage } from "@/components/LanguageProvider";

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
  isPublic: boolean;
  shareUrl: string;
}

export function QrCodeModal({
  isOpen,
  onClose,
  roomCode,
  isPublic,
  shareUrl,
}: QrCodeModalProps) {
  const { t } = useLanguage();
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !shareUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
      errorCorrectionLevel: "M",
    })
      .then(setQrDataUrl)
      .catch((err) => console.error("QR generation failed:", err));
  }, [isOpen, shareUrl]);

  if (!isOpen) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadCard = async () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 840;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Background
      const bgGrad = ctx.createLinearGradient(0, 0, 640, 840);
      bgGrad.addColorStop(0, "#070913");
      bgGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 640, 840);

      // Ambient glows
      const glow1 = ctx.createRadialGradient(80, 80, 10, 80, 80, 320);
      glow1.addColorStop(0, "rgba(99, 102, 241, 0.25)");
      glow1.addColorStop(1, "transparent");
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, 640, 840);

      const glow2 = ctx.createRadialGradient(560, 760, 10, 560, 760, 320);
      glow2.addColorStop(0, "rgba(6, 182, 212, 0.2)");
      glow2.addColorStop(1, "transparent");
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, 640, 840);

      // Card border
      ctx.strokeStyle = "rgba(99, 102, 241, 0.45)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(24, 24, 592, 792, 28);
      ctx.stroke();

      // DR Badge
      const badgeGrad = ctx.createLinearGradient(200, 64, 256, 120);
      badgeGrad.addColorStop(0, "#6366f1");
      badgeGrad.addColorStop(1, "#06b6d4");
      ctx.fillStyle = badgeGrad;
      ctx.beginPath();
      ctx.roundRect(198, 66, 52, 52, 14);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 24px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("DR", 224, 93);

      // Wordmark
      ctx.textAlign = "left";
      ctx.font = "bold 36px sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("Drop", 264, 93);
      ctx.fillStyle = "#22d3ee";
      ctx.fillText("Room", 348, 93);

      // Room Code Pill
      ctx.fillStyle = isPublic ? "rgba(16, 185, 129, 0.18)" : "rgba(99, 102, 241, 0.22)";
      ctx.beginPath();
      ctx.roundRect(200, 145, 240, 48, 24);
      ctx.fill();
      ctx.strokeStyle = isPublic ? "rgba(16, 185, 129, 0.5)" : "rgba(99, 102, 241, 0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = isPublic ? "#6ee7b7" : "#e2e8f0";
      ctx.font = "bold 24px monospace";
      ctx.textAlign = "center";
      ctx.fillText(isPublic ? "PUBLIC ROOM" : `ROOM: ${roomCode}`, 320, 170);

      // White QR container
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(140, 224, 360, 360, 24);
      ctx.fill();

      // Draw QR code onto canvas
      const qrCanvas = document.createElement("canvas");
      await QRCode.toCanvas(qrCanvas, shareUrl, {
        width: 320,
        margin: 1,
        color: { dark: "#0f172a", light: "#ffffff" },
      });
      ctx.drawImage(qrCanvas, 160, 244, 320, 320);

      // Instructions & URL
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 20px sans-serif";
      ctx.fillText(t.qrTitle, 320, 635);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "15px monospace";
      const displayUrl = shareUrl.length > 52 ? `${shareUrl.slice(0, 49)}...` : shareUrl;
      ctx.fillText(displayUrl, 320, 680);

      ctx.fillStyle = "#f59e0b";
      ctx.font = "15px sans-serif";
      ctx.fillText(t.qrResetNote, 320, 745);

      const link = document.createElement("a");
      link.download = `DropRoom-${roomCode}-QR.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (err) {
      console.error("Failed to generate QR card:", err);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="glass-panel w-full max-w-md p-6 relative flex flex-col items-center text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <BrandLogo size="sm" />

        <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-xs font-mono font-bold tracking-widest text-cyan-200">
          <span>{isPublic ? "PUBLIC" : roomCode}</span>
        </div>

        <p className="mt-3 text-sm font-medium text-slate-200">{t.qrTitle}</p>

        {/* QR Code Box */}
        <div className="mt-4 p-3 rounded-2xl bg-white shadow-xl shadow-indigo-500/15">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code for room ${roomCode}`}
              className="w-52 h-52 sm:w-56 sm:h-56 block"
            />
          ) : (
            <div className="w-52 h-52 flex items-center justify-center text-slate-500 text-xs">
              Loading QR...
            </div>
          )}
        </div>

        {/* 3-Step Instructions */}
        <ol className="mt-4 w-full text-left space-y-1.5 text-xs text-slate-300 bg-slate-900/60 border border-indigo-500/20 rounded-xl p-3.5">
          {t.qrSteps.map((step, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="w-4 h-4 rounded-full bg-indigo-500/30 text-cyan-300 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        {/* Copyable URL bar */}
        <div className="mt-3 w-full flex items-center gap-2 bg-slate-950/80 border border-indigo-500/30 rounded-xl px-3 py-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            className="flex-1 bg-transparent text-xs text-slate-300 font-mono focus:outline-none truncate"
          />
          <button
            type="button"
            onClick={handleCopyUrl}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer shrink-0 ${
              copied
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                : "bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/35"
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? t.copied : t.copy}</span>
          </button>
        </div>

        {/* Midnight Reset Note */}
        <p className="mt-3 text-[11px] text-amber-300/90 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{t.qrResetNote}</span>
        </p>

        {/* Download QR Card Button */}
        <button
          type="button"
          onClick={handleDownloadCard}
          className="mt-4 w-full py-2.5 px-4 rounded-xl gradient-primary gradient-primary-hover text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-indigo-500/25"
        >
          <Download className="w-4 h-4" />
          <span>{t.downloadQrCard}</span>
        </button>
      </div>
    </div>
  );
}
