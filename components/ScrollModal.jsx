"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Lock, Globe, Calendar, Droplets } from "lucide-react";

export default function ScrollModal({
  branch,
  onClose,
  isAdmin = false,
  onToggleVisibility,
  isTogglingVisibility = false,
}) {
  if (!branch) return null;

  const displayName =
    branch.name && branch.name.trim() !== "" ? branch.name : "Ẩn danh";
  const waterCount = branch.waterCountOnBranch || 1;
  const isSecret = branch.isPublic === false;

  return (
    <AnimatePresence>
      <motion.div
        key="scroll-modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e2236]/55 p-3 backdrop-blur-sm sm:p-6"
      >
        <motion.div
          initial={{ scale: 0.88, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.90, opacity: 0, y: 12 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-2xl select-text"
        >
          {/* Close button floating top-right */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cuộn thư"
            className="absolute -top-3 right-0 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-[#edd8bc] bg-[#6e381d] text-[#fff8ee] shadow-lg transition hover:bg-[#582c16] active:scale-95 sm:-right-2"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Parchment Container using /assets/scroll_open_bg.png */}
          <div
            className="relative mx-auto flex min-h-[300px] w-full flex-col justify-between bg-contain bg-center bg-no-repeat px-[14%] py-[12%] sm:min-h-[370px] sm:px-[15%] sm:py-[11%]"
            style={{
              backgroundImage: "url('/assets/scroll_open_bg.png')",
              backgroundSize: "100% 100%",
            }}
          >
            {/* Header Info */}
            <div className="border-b border-[#5b351e]/20 pb-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[#3a2114]">
                  <h3 className="text-base font-bold tracking-tight sm:text-lg">
                    {displayName}
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#6e381d]/10 px-2.5 py-0.5 text-xs font-semibold text-[#5b351e] tabular-nums">
                    <Droplets className="h-3 w-3 text-[#1d5ec4]" />
                    đã tưới {waterCount} lần
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold">
                  {isSecret ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#9e2249]/15 px-2.5 py-0.5 text-[#8a1c3f]">
                      <Lock className="h-3 w-3" />
                      Thư bí mật
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#1c6b3a]/15 px-2.5 py-0.5 text-[#185c32]">
                      <Globe className="h-3 w-3" />
                      Công khai
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Body Message */}
            <div className="custom-scrollbar my-3 max-h-[170px] overflow-y-auto overscroll-contain pr-1 sm:my-4 sm:max-h-[210px]">
              <p className="whitespace-pre-wrap break-words font-serif text-sm leading-relaxed text-[#3a2114] sm:text-base">
                “{branch.note}”
              </p>
            </div>

            {/* Footer Date & Admin Visibility Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#5b351e]/15 pt-2 text-xs text-[#69432a]">
              <span className="inline-flex items-center gap-1 font-medium">
                <Calendar className="h-3.5 w-3.5" />
                {branch.dateStr || "Hôm nay"}
              </span>

              {isAdmin && onToggleVisibility && (
                <button
                  type="button"
                  disabled={isTogglingVisibility}
                  onClick={() => onToggleVisibility(branch)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition active:scale-95 disabled:opacity-60 ${
                    isSecret
                      ? "border-[#1c6b3a]/30 bg-[#1c6b3a]/15 text-[#185c32] hover:bg-[#1c6b3a]/25"
                      : "border-[#9e2249]/30 bg-[#9e2249]/15 text-[#8a1c3f] hover:bg-[#9e2249]/25"
                  }`}
                >
                  {isSecret ? (
                    <Globe className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  {isTogglingVisibility
                    ? "Đang đổi..."
                    : isSecret
                      ? "Chuyển công khai"
                      : "Chuyển bí mật"}
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

