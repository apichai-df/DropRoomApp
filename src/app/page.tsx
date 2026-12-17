"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Zap,
  ShieldCheck,
  Clock,
  ArrowRight,
  Plus,
  Globe,
  KeyRound,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLanguage } from "@/components/LanguageProvider";

const CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function createClientRoomCode(length = 6): string {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[array[i] % CODE_CHARS.length];
  }
  return out;
}

export default function LandingPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleCreateRoom = () => {
    const code = createClientRoomCode(6);
    router.push(`/room/${code}`);
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim();
    if (!cleaned) {
      setError(t.invalidCodeError);
      return;
    }
    if (cleaned.toLowerCase() === "public") {
      setError(null);
      router.push("/room/public");
      return;
    }
    const upper = cleaned.toUpperCase();
    if (!/^[A-Z0-9]{3,16}$/.test(upper)) {
      setError(t.invalidCodeError);
      return;
    }
    setError(null);
    router.push(`/room/${upper}`);
  };

  const handlePublicRoom = () => {
    router.push("/room/public");
  };

  const featureIcons = [Zap, ShieldCheck, Clock];

  return (
    <main className="flex-1 flex flex-col items-center justify-between px-4 py-6 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
      {/* Top Bar */}
      <header className="w-full flex items-center justify-end">
        <LanguageToggle />
      </header>

      {/* Hero + Central Glass Card */}
      <section className="w-full max-w-xl my-8 flex flex-col items-center text-center">
        <BrandLogo size="lg" />
        <p className="mt-3 text-slate-300 text-sm sm:text-base max-w-md leading-relaxed">
          {t.brandSubtitle}
        </p>

        <div className="glass-panel w-full mt-8 p-6 sm:p-8 flex flex-col gap-5">
          {/* 1. Create Shared Room */}
          <button
            type="button"
            onClick={handleCreateRoom}
            className="w-full py-3.5 px-5 rounded-xl gradient-primary gradient-primary-hover text-white font-semibold text-base flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-lg shadow-indigo-500/25"
          >
            <Plus className="w-5 h-5" />
            <span>{t.createRoom}</span>
          </button>

          {/* 2. Nested Join with Code Box */}
          <form
            onSubmit={handleJoinRoom}
            className="glass-panel-soft p-4 flex flex-col gap-3 text-left"
          >
            <label
              htmlFor="room-code-input"
              className="text-xs font-medium text-slate-300 flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t.orJoinWithCode}</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="room-code-input"
                type="text"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.toUpperCase());
                  if (error) setError(null);
                }}
                maxLength={16}
                placeholder={t.roomCodePlaceholder}
                className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950/75 border border-indigo-500/30 text-white placeholder:text-slate-500 text-sm font-mono tracking-wider focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 transition-all"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-indigo-100 font-semibold text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
              >
                <span>{t.joinRoom}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {error && (
              <p className="text-xs text-red-400 mt-0.5">{error}</p>
            )}
          </form>

          {/* 3. Enter Public Room */}
          <button
            type="button"
            onClick={handlePublicRoom}
            className="w-full py-3 px-5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 hover:text-emerald-200 font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Globe className="w-4 h-4 text-emerald-400" />
            <span>{t.enterPublicRoom}</span>
          </button>
        </div>
      </section>

      {/* 3-Column Feature Cards */}
      <section className="w-full grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 mb-4">
        {t.features.map((feat, idx) => {
          const Icon = featureIcons[idx] ?? Zap;
          return (
            <div
              key={feat.title}
              className="glass-panel-soft p-5 flex flex-col gap-2.5 hover:border-cyan-400/40 transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-cyan-300">
                <Icon className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-white">{feat.title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{feat.desc}</p>
            </div>
          );
        })}
      </section>
    </main>
  );
}
