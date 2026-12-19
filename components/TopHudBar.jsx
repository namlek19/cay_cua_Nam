"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Home, AlertTriangle, ScrollText, LogOut } from "lucide-react";
import { getTreeStageInfo } from "@/lib/treeConfig";

function formatVietnamNow() {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour12: false,
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t)?.value || "00";
    return {
      hm: `${get("hour")}:${get("minute")}`,
      dt: `${get("day")}/${get("month")}/${get("year")}`,
    };
  } catch {
    return { hm: "--:--", dt: "--/--/----" };
  }
}

export default function TopHudBar({
  totalCount = 0,
  ownerWaterCount = 0,
  guestWaterCount = 0,
  streak = 0,
  isAdminPage = false,
  branchCount = 0,
  activeZone = "tree",
  onOpenBranchesDrawer,
  onLockGarden,
  dbConfigWarning = null,
}) {
  const stageInfo = getTreeStageInfo(totalCount);
  const remainingToNext = stageInfo.nextStageCount
    ? Math.max(0, stageInfo.nextStageCount - totalCount)
    : 0;
  const [clock, setClock] = useState({ hm: "", dt: "" });

  useEffect(() => {
    setClock(formatVietnamNow());
    const timer = setInterval(() => {
      setClock(formatVietnamNow());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      {/* Subtle top-edge legibility scrim (no boxes or badges) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-20 h-36 bg-gradient-to-b from-[#0a1624]/45 via-[#0a1624]/15 to-transparent"
      />

      <header className="pointer-events-none relative z-30 flex w-full flex-col gap-2 px-4 pt-[calc(0.9rem+env(safe-area-inset-top,0px))] text-white drop-shadow-[0_2px_12px_rgba(6,16,28,0.45)] sm:px-7 sm:pt-[calc(1.25rem+env(safe-area-inset-top,0px))]">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          {/* Left: Live Vietnam Clock (HH:MM DD/MM/YYYY) with hairline accent */}
          <div className="flex items-baseline gap-2 border-l-2 border-[#e87297] pl-2.5 tabular-nums sm:flex-col sm:gap-0.5 sm:pl-3">
            <span className="text-lg font-medium leading-none tracking-wide sm:text-2xl">
              {clock.hm || "\u00A0"}
            </span>
            <span className="text-[11px] font-medium tracking-wider text-white/75 sm:text-xs">
              {clock.dt || "\u00A0"}
            </span>
          </div>

          {/* Right: 3B Zero-Badge Gallery Data Columns (smoothly dissolves when entering Namblee zone) */}
          <div className="flex flex-col items-start sm:items-end">
            <AnimatePresence initial={false}>
              {(activeZone === "tree" || isAdminPage) && (
                <motion.div
                  key="tree-hud-metrics"
                  initial={{ opacity: 0, y: -10, filter: "blur(6px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="flex w-full items-stretch justify-between gap-2.5 border-t border-white/25 pt-2 tabular-nums sm:w-auto sm:justify-end sm:gap-5 sm:border-t-0 sm:pt-0"
                >
                  <div className="flex flex-col items-start sm:items-end">
                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/55 sm:text-[10px]">
                      Level
                    </span>
                    <span className="text-sm font-medium leading-snug sm:text-base">
                      {stageInfo.stage}{" "}
                      <span className="text-white/50">/ 10</span>
                    </span>
                    <span className="text-[10px] leading-tight text-white/65 sm:text-[11px]">
                      {remainingToNext > 0
                        ? `còn ${remainingToNext} lần`
                        : "Cấp tối đa"}
                    </span>
                  </div>

                  <div className="flex flex-col items-start border-l border-white/25 pl-2.5 sm:items-end sm:pl-5">
                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/55 sm:text-[10px]">
                      Streak
                    </span>
                    <span className="text-sm font-medium leading-snug text-[#ffe0b2] sm:text-base">
                      🔥 {streak} ngày
                    </span>
                  </div>

                  <div className="flex flex-col items-start border-l border-white/25 pl-2.5 sm:items-end sm:pl-5">
                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/55 sm:text-[10px]">
                      {isAdminPage ? "Lượt tưới" : "Đã tưới"}
                    </span>
                    {isAdminPage ? (
                      <span className="text-xs font-medium leading-snug sm:text-sm">
                        Nam {ownerWaterCount} · Khách {guestWaterCount} · Tổng{" "}
                        {totalCount}
                      </span>
                    ) : (
                      <span className="text-sm font-medium leading-snug sm:text-base">
                        {totalCount} lần
                      </span>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Admin Actions (clean whisper links, only on /admin) */}
            {isAdminPage && (
              <div className="pointer-events-auto mt-2 flex flex-wrap items-center gap-3.5 text-xs font-semibold sm:gap-4">
                {onOpenBranchesDrawer && (
                  <button
                    type="button"
                    onClick={onOpenBranchesDrawer}
                    className="inline-flex items-center gap-1.5 border-b border-transparent py-0.5 text-white/90 transition hover:border-white hover:text-white active:scale-95"
                  >
                    <ScrollText className="h-3.5 w-3.5 text-[#f48fb1]" />
                    <span className="tabular-nums">Lời nhắn ({branchCount})</span>
                  </button>
                )}

                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 border-b border-transparent py-0.5 text-white/90 transition hover:border-white hover:text-white active:scale-95"
                >
                  <Home className="h-3.5 w-3.5 text-[#93c5fd]" />
                  <span>Trang khách</span>
                </Link>

                {onLockGarden && (
                  <button
                    type="button"
                    onClick={onLockGarden}
                    title="Khóa màn hình PIN"
                    className="inline-flex items-center gap-1.5 border-b border-transparent py-0.5 text-[#ffb3c8] transition hover:border-[#ffb3c8] hover:text-white active:scale-95"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Khóa PIN</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Database Setup Banner */}
        {dbConfigWarning && (
          <div className="pointer-events-auto max-w-xl rounded-2xl border border-[#ebd09d]/60 bg-[#1a2433]/75 px-3.5 py-2 text-xs text-[#fde68a] shadow-lg backdrop-blur-md">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
              <div>
                <p className="font-semibold text-[#fef3c7]">
                  {dbConfigWarning.message}
                </p>
                <p className="mt-0.5 text-[11px] text-[#fde68a]/85">
                  {dbConfigWarning.guide}
                </p>
              </div>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
