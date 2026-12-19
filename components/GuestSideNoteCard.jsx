"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Lock, Globe, Check } from "lucide-react";

const MAX_NOTE_LEN = 1000;

export default function GuestSideNoteCard({
  isOpen = false,
  onClose,
  onSave,
  existingData = null,
  isSubmitting = false,
}) {
  const [name, setName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [note, setNote] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const textareaRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [note, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (existingData) {
      setName(existingData.name || "");
      setIsAnonymous(Boolean(existingData.isAnonymous));
      setNote(existingData.note || "");
      setIsPublic(existingData.isPublic !== false);
    } else if (typeof window !== "undefined") {
      try {
        setName(localStorage.getItem("cay_phuong_guest_name") || "");
        setIsAnonymous(localStorage.getItem("cay_phuong_guest_anon") === "true");
      } catch {
        setName("");
        setIsAnonymous(false);
      }
      setNote("");
      setIsPublic(true);
    }
  }, [isOpen, existingData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    const finalAnon = isAnonymous || trimmedName === "";
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("cay_phuong_guest_name", finalAnon ? "" : trimmedName);
        localStorage.setItem("cay_phuong_guest_anon", finalAnon ? "true" : "false");
      } catch {
        // Ignore restricted WebView storage errors
      }
    }

    const ok = await onSave({
      name: finalAnon ? "" : trimmedName,
      isAnonymous: finalAnon,
      note: note.trim(),
      isPublic: note.trim() ? isPublic : true,
    });
    if (ok && onClose) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          key="guest-side-note-card"
          initial={{ opacity: 0, x: -18, filter: "blur(6px)" }}
          animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, x: -16, filter: "blur(6px)" }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-auto fixed inset-x-3 bottom-[calc(7.9rem+env(safe-area-inset-bottom,0px))] z-30 mx-auto max-w-[336px] sm:inset-auto sm:bottom-auto sm:left-6 sm:top-1/2 sm:mx-0 sm:w-[316px] sm:-translate-y-1/2"
        >
          <form
            onSubmit={handleSubmit}
            className="no-scrollbar relative max-h-[calc(100dvh-10rem)] overflow-y-auto rounded-2xl border border-white/20 bg-[#0d1929]/50 p-4 text-white shadow-[0_18px_46px_rgba(6,14,24,0.34)] backdrop-blur-md"
          >
            {/* Header matching TopHudBar hairline style */}
            <div className="mb-3 flex items-center justify-between gap-2 border-l-2 border-[#e87297] pl-2.5">
              <span className="text-[13px] font-medium leading-snug text-[#ffe7bd]">
                Để lại lời nhắn cho mình nhaaaaa
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/65 transition hover:bg-white/10 hover:text-white focus:outline-none"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Name input + Anonymous toggle */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={40}
                value={isAnonymous ? "" : name}
                disabled={isAnonymous}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAnonymous ? "Ẩn danh" : "Tên của bạn..."}
                className="w-full border-b border-white/25 bg-transparent pb-1.5 text-base text-white placeholder:text-white/45 focus:border-[#f4a5be] focus:outline-none disabled:opacity-50 sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setIsAnonymous((prev) => !prev)}
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition focus:outline-none ${
                  isAnonymous
                    ? "border-[#f4a5be]/70 bg-[#e87297]/25 text-[#ffd6e4]"
                    : "border-white/20 text-white/65 hover:border-white/40 hover:text-white"
                }`}
              >
                Ẩn danh
              </button>
            </div>

            {/* Optional Note input: wide, zero visible scrollbar (mouse wheel & touch swipe), auto-grow */}
            <div className="mt-3.5">
              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={MAX_NOTE_LEN}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Gửi đôi lời cho Nam (không bắt buộc)..."
                className="no-scrollbar block w-full resize-none overflow-y-auto border-b border-white/25 bg-transparent pb-1.5 text-base leading-relaxed text-white/95 placeholder:text-white/45 focus:border-[#f4a5be] focus:outline-none sm:text-sm"
              />
              <div className="mt-1 flex justify-end">
                <span className="text-[10.5px] tabular-nums text-white/45">
                  {note.length}/{MAX_NOTE_LEN}
                </span>
              </div>
            </div>

            {/* Footer: Public/Secret toggle + Save */}
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {note.trim() && (
                  <button
                    type="button"
                    onClick={() => setIsPublic((p) => !p)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-white/75 transition hover:text-[#ffe0b2] focus:outline-none"
                  >
                    {isPublic ? (
                      <>
                        <Globe className="h-3 w-3 text-[#ffe0b2]" />
                        <span>Công khai</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3 text-[#f4a5be]" />
                        <span>Chỉ Nam đọc</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#e87297]/85 px-3.5 py-1 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(232,114,151,0.35)] transition hover:bg-[#e87297] active:scale-95 disabled:opacity-50 focus:outline-none"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{isSubmitting ? "Đang lưu..." : "Lưu"}</span>
              </button>
            </div>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
