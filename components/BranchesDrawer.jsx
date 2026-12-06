"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  BookOpen,
  Lock,
  Globe,
  Droplets,
  ScrollText,
} from "lucide-react";

export default function BranchesDrawer({
  isOpen,
  onClose,
  branches = [],
  isAdmin = false,
  onOpenScroll,
  onToggleVisibility,
  togglingBranchId = null,
}) {
  const [filterMode, setFilterMode] = useState("all");

  const counts = useMemo(() => {
    let hasNoteCount = 0;
    let publicCount = 0;
    let secretCount = 0;
    for (let i = 0; i < branches.length; i++) {
      const b = branches[i];
      const hasNote = Boolean(b.hasNote || (b.note && b.note.trim() !== ""));
      if (!hasNote) continue;
      hasNoteCount++;
      if (b.isPublic === false) secretCount++;
      else publicCount++;
    }
    return { hasNoteCount, publicCount, secretCount };
  }, [branches]);

  const filteredBranches = useMemo(() => {
    return branches.filter((b, index) => {
      b._orderIndex = index + 1;
      const hasNote = Boolean(b.hasNote || (b.note && b.note.trim() !== ""));
      if (filterMode === "public") return b.isPublic !== false && hasNote;
      if (filterMode === "secret") return b.isPublic === false && hasNote;
      if (filterMode === "hasNote") return hasNote;
      return true;
    });
  }, [branches, filterMode]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-[#0e2236]/40 backdrop-blur-sm"
          />

          <motion.aside
            key="drawer-panel"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="fixed right-0 top-0 z-50 flex h-[100dvh] w-full max-w-md flex-col border-l border-[#cde0f2] bg-[#fbfdff] text-[#162b3d] shadow-[0_20px_60px_rgba(16,42,72,0.22)]"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#e3eef8] bg-white px-5 pb-3.5 pt-[calc(1rem+env(safe-area-inset-top,0px))]">
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-5 w-5 shrink-0 text-[#d44572]" />
                <div>
                  <h2 className="text-base font-bold text-[#162b3d] sm:text-lg">
                    Lời nhắn &amp; lượt tưới
                  </h2>
                  <p className="text-xs text-[#4b657a] tabular-nums">
                    {branches.length} bông hoa • {counts.hasNoteCount} lời nhắn
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng danh sách lời nhắn"
                className="rounded-full border border-[#cde0f2] bg-[#f2f7fc] p-2 text-[#4b657a] transition hover:bg-[#e6f0fa] active:scale-90"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#e3eef8] bg-[#f4f9fe] px-4 py-2.5 text-xs">
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`rounded-full px-3 py-1 font-semibold transition active:scale-95 tabular-nums ${
                  filterMode === "all"
                    ? "bg-[#d44572] text-white"
                    : "border border-[#d5e4f3] bg-white text-[#4b657a] hover:bg-[#edf4fe]"
                }`}
              >
                Tất cả ({branches.length})
              </button>

              <button
                type="button"
                onClick={() => setFilterMode("hasNote")}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition active:scale-95 tabular-nums ${
                  filterMode === "hasNote"
                    ? "bg-[#1d5ec4] text-white"
                    : "border border-[#d5e4f3] bg-white text-[#4b657a] hover:bg-[#edf4fe]"
                }`}
              >
                <ScrollText className="h-3 w-3" />
                Có thư ({counts.hasNoteCount})
              </button>

              <button
                type="button"
                onClick={() => setFilterMode("public")}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition active:scale-95 tabular-nums ${
                  filterMode === "public"
                    ? "bg-[#1c6b3a] text-white"
                    : "border border-[#d5e4f3] bg-white text-[#4b657a] hover:bg-[#ebf8ef]"
                }`}
              >
                <Globe className="h-3 w-3" />
                Công khai ({counts.publicCount})
              </button>

              <button
                type="button"
                onClick={() => setFilterMode("secret")}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition active:scale-95 tabular-nums ${
                  filterMode === "secret"
                    ? "bg-[#9e2249] text-white"
                    : "border border-[#d5e4f3] bg-white text-[#4b657a] hover:bg-[#fdf0f4]"
                }`}
              >
                <Lock className="h-3 w-3" />
                Bí mật ({counts.secretCount})
              </button>
            </div>

            {/* Flower & Note List */}
            <div className="custom-scrollbar flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
              {filteredBranches.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-[#c8dcf0] bg-[#f4f9fe] p-6 text-center text-[#4b657a]">
                  <p className="text-sm font-medium">Chưa có mục nào.</p>
                </div>
              ) : (
                filteredBranches.map((branch) => {
                  const displayName =
                    branch.name && branch.name.trim() !== ""
                      ? branch.name.trim()
                      : "Ẩn danh";
                  const count = branch.waterCountOnBranch || 1;
                  const hasNote = Boolean(
                    branch.hasNote || (branch.note && branch.note.trim() !== "")
                  );
                  const isSecret = branch.isPublic === false;
                  const canReadNote = hasNote && (isAdmin || !isSecret);

                  return (
                    <div
                      key={branch._id}
                      className={`rounded-2xl border bg-white p-3.5 shadow-[0_2px_8px_rgba(18,52,86,0.05)] ${
                        isSecret ? "border-[#f1bfd0]" : "border-[#d8e6f4]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fdf1f5] text-xs font-bold text-[#9e254c] tabular-nums">
                            #{branch._orderIndex}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-[#162b3d]">
                                {displayName}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#edf4fe] px-2 py-0.5 text-[11px] font-semibold text-[#184a9e] tabular-nums">
                                <Droplets className="h-3 w-3" />
                                {count} nháy
                              </span>
                            </div>
                            <span className="text-[11px] text-[#627d93]">
                              {branch.dateStr}
                            </span>
                          </div>
                        </div>

                        {hasNote && (
                          <div>
                            {isSecret ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#f1bfd0] bg-[#fdf0f4] px-2.5 py-0.5 text-[11px] font-semibold text-[#9e2249]">
                                <Lock className="h-3 w-3" />
                                Bí mật
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#b7e4c7] bg-[#ebf8ef] px-2.5 py-0.5 text-[11px] font-semibold text-[#1c6b3a]">
                                <Globe className="h-3 w-3" />
                                Công khai
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {hasNote ? (
                        <div className="mt-2.5">
                          {canReadNote ? (
                            <div className="rounded-xl border border-[#e3eef8] bg-[#f7fbff] p-3">
                              <p className="line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-[#2d465b]">
                                “{branch.note}”
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenScroll(branch)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#fdf1f5] px-2.5 py-1 text-xs font-semibold text-[#9e254c] transition hover:bg-[#fae2ea] active:scale-95"
                                >
                                  <ScrollText className="h-3.5 w-3.5" />
                                  Đọc thư
                                </button>
                                {isAdmin && onToggleVisibility && (
                                  <button
                                    type="button"
                                    disabled={togglingBranchId === branch._id}
                                    onClick={() => onToggleVisibility(branch)}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition active:scale-95 disabled:opacity-60 ${
                                      isSecret
                                        ? "border-[#b7e4c7] bg-[#ebf8ef] text-[#1c6b3a] hover:bg-[#daf2e2]"
                                        : "border-[#f1bfd0] bg-[#fdf0f4] text-[#9e2249] hover:bg-[#fae2ea]"
                                    }`}
                                  >
                                    {isSecret ? (
                                      <Globe className="h-3.5 w-3.5" />
                                    ) : (
                                      <Lock className="h-3.5 w-3.5" />
                                    )}
                                    {togglingBranchId === branch._id
                                      ? "Đang đổi..."
                                      : isSecret
                                        ? "Chuyển công khai"
                                        : "Chuyển bí mật"}
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 rounded-xl border border-[#f1bfd0] bg-[#fdf0f4] px-3 py-2 text-xs font-medium text-[#9e2249]">
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                              <span>Lời nhắn bí mật (chỉ Nam được đọc)</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-[#627d93]">
                          Chưa có lời nhắn
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
