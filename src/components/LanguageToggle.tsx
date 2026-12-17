"use client";

import React from "react";
import { useLanguage } from "@/components/LanguageProvider";

export function LanguageToggle() {
  const { locale, setLocale } = useLanguage();

  return (
    <div
      className="inline-flex items-center rounded-full p-1 bg-slate-900/80 border border-indigo-500/30 backdrop-blur-md"
      role="group"
      aria-label="Language switch"
    >
      <button
        type="button"
        onClick={() => setLocale("th")}
        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
          locale === "th"
            ? "gradient-primary text-white shadow-sm shadow-indigo-500/40"
            : "text-slate-400 hover:text-white"
        }`}
      >
        TH
      </button>
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
          locale === "en"
            ? "gradient-primary text-white shadow-sm shadow-indigo-500/40"
            : "text-slate-400 hover:text-white"
        }`}
      >
        EN
      </button>
    </div>
  );
}
