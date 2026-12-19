"use client";

import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { formatCountdown } from "@/lib/time";

interface ResetCountdownProps {
  nextResetIso: string;
  label: string;
}

/**
 * Isolated 1-second timer component so ticking does NOT re-render
 * the entire RoomClient or its item cards.
 */
export const ResetCountdown = React.memo(function ResetCountdown({
  nextResetIso,
  label,
}: ResetCountdownProps) {
  const [countdown, setCountdown] = useState<string>(() =>
    formatCountdown(nextResetIso)
  );

  useEffect(() => {
    const update = () => setCountdown(formatCountdown(nextResetIso));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [nextResetIso]);

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-mono">
      <Clock className="w-3.5 h-3.5" />
      <span>
        {label} {countdown}
      </span>
    </span>
  );
});
