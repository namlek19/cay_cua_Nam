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
            className="fixed right-0 top-0 z-50 flex h-[100dvh] w-full max-w-md flex-col overflow-hidden border-l border-[#dfd1bc] bg-[#fbf6ec] text-[#35271f] shadow-[0_20px_60px_rgba(10,18,28,0.34)] sm:rounded-l-3xl"
          >
            {/* Subtle watercolor peach sprig corner accent */}
            <img
              src="/assets/modal_peach_sprig.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute -bottom-2 -right-2 z-0 h-32 w-32 select-none object-contain opacity-20"
            />

            {/* Drawer Header */}
            <div className="relative z-10 flex items-center justify-between border-b border-[#dfd1bc]/70 px-5 pb-3.5 pt-[calc(1rem+env(safe-area-inset-top,0px))]">
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-5 w-5 shrink-0 text-[#c95477]" />
                <div>
                  <h2 className="text-base font-bold text-[#35271f] sm:text-lg">
                    Lời nhắn &amp; lượt tưới
                  </h2>
                  <p className="text-xs text-[#746256] tabular-nums">
                    {branches.length} bông hoa · {counts.hasNoteCount} lời nhắn
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng danh sách lời nhắn"
                className="rounded-full border border-[#dfd1bc] bg-[#f4ede0] p-2 text-[#746256] transition hover:bg-[#ebe1cf] active:scale-90"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Minimal Editorial Underline Filter Tabs */}
            <div className="relative z-10 flex flex-wrap items-center gap-4 border-b border-[#dfd1bc]/70 px-5 pt-2.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`border-b-2 pb-2 transition tabular-nums ${
                  filterMode === "all"
                    ? "border-[#c95477] text-[#c95477]"
                    : "border-transparent text-[#746256] hover:text-[#35271f]"
                }`}
              >
                Tất cả ({branches.length})
              </button>

              <button
                type="button"
                onClick={() => setFilterMode("hasNote")}
                className={`inline-flex items-center gap-1 border-b-2 pb-2 transition tabular-nums ${
                  filterMode === "hasNote"
                    ? "border-[#c95477] text-[#c95477]"
                    : "border-transparent text-[#746256] hover:text-[#35271f]"
                }`}
              >
                <ScrollText className="h-3 w-3" />
                Có thư ({counts.hasNoteCount})
              </button>

              <button
                type="button"
                onClick={() => setFilterMode("public")}
                className={`inline-flex items-center gap-1 border-b-2 pb-2 transition tabular-nums ${
                  filterMode === "public"
                    ? "border-[#3e715b] text-[#3e715b]"
                    : "border-transparent text-[#746256] hover:text-[#35271f]"
                }`}
              >
                <Globe className="h-3 w-3" />
                Công khai ({counts.publicCount})
              </button>

              <button
                type="button"
                onClick={() => setFilterMode("secret")}
                className={`inline-flex items-center gap-1 border-b-2 pb-2 transition tabular-nums ${
                  filterMode === "secret"
                    ? "border-[#9e3556] text-[#9e3556]"
                    : "border-transparent text-[#746256] hover:text-[#35271f]"
                }`}
              >
                <Lock className="h-3 w-3" />
                Bí mật ({counts.secretCount})
              </button>
            </div>

            {/* Flower & Note List */}
            <div className="custom-scrollbar relative z-10 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
              {filteredBranches.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfd1bc] bg-[#f4ede0]/60 p-6 text-center text-[#746256]">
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
                      className={`rounded-2xl border bg-[#f4ede0]/80 p-3.5 ${
                        isSecret ? "border-[#e6bcc9]" : "border-[#dfd1bc]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="text-xs font-bold text-[#9a887a] tabular-nums">
                              #{branch._orderIndex}
                            </span>
                            <span className="text-sm font-bold text-[#35271f]">
                              {displayName}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#746256] tabular-nums">
                              · <Droplets className="h-3 w-3 text-[#4a7c66]" />
                              {count} nháy
                            </span>
                          </div>
                          <span className="text-[11px] text-[#9a887a] tabular-nums">
                            {branch.dateStr}
                          </span>
                        </div>

                        {hasNote && (
                          <div className="shrink-0 text-[11.5px] font-semibold">
                            {isSecret ? (
                              <span className="inline-flex items-center gap-1 text-[#9e3556]">
                                <Lock className="h-3 w-3" />
                                Bí mật
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[#3e715b]">
                                <Globe className="h-3 w-3" />
                                Công khai
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {hasNote ? (
                        <div className="mt-2">
                          {canReadNote ? (
                            <div className="rounded-xl border border-[#dfd1bc]/70 bg-[#fbf6ec]/85 p-3">
                              <p className="line-clamp-3 whitespace-pre-wrap font-serif text-xs leading-relaxed text-[#4f3d32]">
                                “{branch.note}”
                              </p>
                              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenScroll(branch)}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-[#dfd1bc] bg-[#fbf6ec] px-3 py-1 text-xs font-semibold text-[#35271f] transition hover:bg-[#f4ede0] active:scale-95"
                                >
                                  <ScrollText className="h-3.5 w-3.5 text-[#c95477]" />
                                  Đọc thư
                                </button>
                                {isAdmin && onToggleVisibility && (
                                  <button
                                    type="button"
                                    disabled={togglingBranchId === branch._id}
                                    onClick={() => onToggleVisibility(branch)}
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition active:scale-95 disabled:opacity-60 ${
                                      isSecret
                                        ? "border-[#b8d8c5] bg-[#ebf4ee] text-[#3e715b] hover:bg-[#dcece2]"
                                        : "border-[#e6bcc9] bg-[#faedf1] text-[#9e3556] hover:bg-[#f4dfe6]"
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
                            <div className="flex items-center gap-2 rounded-xl border border-[#e6bcc9] bg-[#faedf1] px-3 py-2 text-xs font-medium text-[#9e3556]">
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                              <span>Lời nhắn bí mật (chỉ Nam được đọc)</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-[#9a887a]">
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
