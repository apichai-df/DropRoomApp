"use client";

import React from "react";

interface BrandLogoProps {
  size?: "sm" | "lg";
}

export function BrandLogo({ size = "lg" }: BrandLogoProps) {
  const isLg = size === "lg";
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className={`${
          isLg ? "w-12 h-12 rounded-2xl text-xl" : "w-9 h-9 rounded-xl text-sm"
        } gradient-primary flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/30 ring-1 ring-white/15`}
      >
        DR
      </div>
      <span
        className={`${
          isLg ? "text-3xl sm:text-4xl" : "text-xl"
        } font-bold tracking-tight`}
      >
        <span className="text-white">Drop</span>
        <span className="gradient-text">Room</span>
      </span>
    </div>
  );
}
