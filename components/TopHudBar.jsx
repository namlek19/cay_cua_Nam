"use client";

import React from "react";
import Link from "next/link";
import { Home, AlertTriangle, ScrollText, LogOut } from "lucide-react";
import { getTreeStageInfo } from "@/lib/treeConfig";

export default function TopHudBar({
  totalCount = 0,
  ownerWaterCount = 0,
  guestWaterCount = 0,
  streak = 0,
  isAdminPage = false,
  branchCount = 0,
  onOpenBranchesDrawer,
  onLockGarden,
  dbConfigWarning = null,
}) {
  const stageInfo = getTreeStageInfo(totalCount);

  return (
    <header className="pointer-events-none relative z-30 flex w-full flex-col gap-2 px-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] sm:px-6 sm:pt-[calc(1rem+env(safe-area-inset-top,0px))]">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        {/* Left HUD Card */}
        <div className="pointer-events-auto flex flex-col gap-1.5 rounded-2xl border border-[#c5daf0] bg-white/95 px-3 py-2.5 text-[#162b3d] shadow-[0_8px_24px_rgba(18,52,86,0.14)] backdrop-blur-md sm:gap-2 sm:px-4 sm:py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-lg bg-[#d44572] px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums">
              Level {stageInfo.stage}/10
            </span>

            <div className="flex items-center gap-1 rounded-lg border border-[#f2cca0] bg-[#fff3e4] px-2.5 py-0.5 text-xs font-semibold text-[#9a4412] tabular-nums">
              <span>🔥 Streak của Nam: {streak} ngày</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#4b657a] sm:text-sm tabular-nums">
            {isAdminPage ? (
              <>
                <span>
                  Nam <b className="font-semibold text-[#162b3d]">{ownerWaterCount}</b>
                </span>
                <span className="h-3 w-px bg-[#c5daf0]" aria-hidden="true" />
                <span>
                  Khách <b className="font-semibold text-[#162b3d]">{guestWaterCount}</b>
                </span>
                <span className="h-3 w-px bg-[#c5daf0]" aria-hidden="true" />
                <span>
                  Tổng <b className="font-semibold text-[#162b3d]">{totalCount}</b>
                </span>
              </>
            ) : (
              <span>
                Đã tưới <b className="font-semibold text-[#162b3d]">{totalCount}</b> lần
              </span>
            )}
          </div>
        </div>

        {/* Right HUD (chỉ ở /admin) */}
        {isAdminPage && (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {onOpenBranchesDrawer && (
              <button
                type="button"
                onClick={onOpenBranchesDrawer}
                className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[#c5daf0] bg-white/95 px-3.5 text-xs font-semibold text-[#162b3d] shadow-[0_6px_18px_rgba(18,52,86,0.12)] backdrop-blur-md transition hover:bg-white active:scale-95"
              >
                <ScrollText className="h-4 w-4 text-[#d44572]" />
                <span>Lời nhắn ({branchCount})</span>
              </button>
            )}

            <Link
              href="/"
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[#c5daf0] bg-white/95 px-3.5 text-xs font-semibold text-[#162b3d] shadow-[0_6px_18px_rgba(18,52,86,0.12)] backdrop-blur-md transition hover:bg-white active:scale-95"
            >
              <Home className="h-4 w-4 text-[#1d5ec4]" />
              <span>Trang khách</span>
            </Link>

            {onLockGarden && (
              <button
                type="button"
                onClick={onLockGarden}
                title="Khóa màn hình PIN"
                className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[#f1bfd0] bg-[#fff5f7]/95 px-3.5 text-xs font-semibold text-[#9e2249] shadow-[0_6px_18px_rgba(18,52,86,0.10)] backdrop-blur-md transition hover:bg-[#fae2ea] active:scale-95"
              >
                <LogOut className="h-4 w-4" />
                <span>Khóa PIN</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Database Setup Banner */}
      {dbConfigWarning && (
        <div className="pointer-events-auto max-w-xl rounded-2xl border border-[#ebd09d] bg-[#fff9ef]/95 px-3.5 py-2 text-xs text-[#6b3c0b] shadow-[0_8px_20px_rgba(18,52,86,0.10)] backdrop-blur-md">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]" />
            <div>
              <p className="font-semibold text-[#6b3c0b]">
                {dbConfigWarning.message}
              </p>
              <p className="mt-0.5 text-[11px] text-[#854d0e]">
                {dbConfigWarning.guide}
              </p>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
