"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Globe, Lock, Trash2 } from "lucide-react";

export default function GuestWaterModal({
  isOpen,
  initialMode = "name", // "name" | "ask" | "form"
  existingNote = null,
  onClose,
  onSaveNote,
  onDeleteNote,
  isSubmitting = false,
}) {
  const [name, setName] = useState("");
  const [editingName, setEditingName] = useState(true);
  const [note, setNote] = useState("");
  const [isPublic, setIsPublic] = useState(true);

  const nameInputRef = useRef(null);
  const noteInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    let localName = "";
    let localAnon = false;
    if (typeof window !== "undefined") {
      localName = localStorage.getItem("cay_phuong_guest_name") || "";
      localAnon = localStorage.getItem("cay_phuong_guest_anon") === "true";
    }

    if (existingNote) {
      const currentBranchName = (existingNote.name || "").trim();
      const branchIsAnon = Boolean(
        existingNote.isAnonymous || !currentBranchName
      );
      const resolvedName = branchIsAnon ? "" : currentBranchName;
      setName(resolvedName);
      setNote(existingNote.note || "");
      setIsPublic(existingNote.isPublic !== false);
      setEditingName(initialMode !== "form" || !resolvedName);
    } else {
      const resolvedName = localAnon ? "" : localName.trim();
      setName(resolvedName);
      setNote("");
      setIsPublic(true);
      setEditingName(initialMode !== "form" || !resolvedName);
    }
  }, [isOpen, initialMode, existingNote]);

  const syncLocalName = (val) => {
    const sliced = val.slice(0, 40);
    setName(sliced);
    if (typeof window !== "undefined") {
      const hasText = sliced.trim() !== "";
      localStorage.setItem("cay_phuong_guest_name", sliced);
      localStorage.setItem("cay_phuong_guest_anon", String(!hasText));
    }
  };

  const handleClearName = () => {
    syncLocalName("");
    setEditingName(true);
    setTimeout(() => nameInputRef.current?.focus(), 0);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    const finalAnon = trimmedName === "";
    const trimmedNote = note.trim();

    if (typeof window !== "undefined") {
      localStorage.setItem("cay_phuong_guest_name", trimmedName);
      localStorage.setItem("cay_phuong_guest_anon", String(finalAnon));
    }

    const hadExistingName = Boolean(
      existingNote?.name && existingNote.name.trim() !== ""
    );
    const hadExistingNote = Boolean(existingNote?.hasNote);

    if (
      !trimmedNote &&
      !hadExistingNote &&
      ((finalAnon && !hadExistingName) ||
        (!finalAnon && trimmedName === (existingNote?.name || "").trim()))
    ) {
      onClose();
      return;
    }

    const success = await onSaveNote({
      name: finalAnon ? null : trimmedName,
      isAnonymous: finalAnon,
      note: trimmedNote,
      isPublic: trimmedNote ? isPublic : true,
    });

    if (success) {
      onClose();
    }
  };

  const handleDelete = async () => {
    if (isSubmitting || !onDeleteNote) return;
    const success = await onDeleteNote();
    if (success) {
      onClose();
    }
  };

  const trimmedName = name.trim();
  const hasTypedNote = note.trim().length > 0;
  const hadExistingNote = Boolean(existingNote?.hasNote);
  const existingTrimmedName = (existingNote?.name || "").trim();
  const nameChanged = trimmedName !== existingTrimmedName;

  const submitLabel = isSubmitting
    ? "Đang lưu..."
    : hasTypedNote
      ? hadExistingNote
        ? "Lưu thay đổi"
        : "Lưu lời nhắn"
      : trimmedName && (nameChanged || !existingNote)
        ? "Lưu tên"
        : nameChanged
          ? "Lưu thay đổi"
          : "Xong";

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="guest-water-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-[#0e2236]/45 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-[calc(0.75rem+env(safe-area-inset-top,0px))] backdrop-blur-sm sm:p-4"
        >
          <motion.div
            key="guest-single-modal"
            initial={{ scale: 0.96, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 12 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#c5daf0] bg-white text-[#162b3d] shadow-[0_20px_50px_rgba(16,42,72,0.22)]"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[#e3eef8] px-4 py-3.5 sm:px-5">
              <h3 className="text-base font-bold text-[#162b3d] sm:text-lg">
                Để lại lời nhắn của bạn nhaaaa
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="rounded-full border border-[#cde0f2] bg-[#f2f7fc] p-1.5 text-[#4b657a] transition hover:bg-[#e6f0fa] active:scale-90"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Single-step compact form */}
            <form
              onSubmit={handleSubmit}
              className="space-y-3.5 overflow-y-auto overscroll-contain p-4 sm:p-5"
            >
              {/* 1. Tên (gọn 1 dòng hoặc chip nếu đã có tên) */}
              {!editingName && trimmedName ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#d8e6f4] bg-[#f4f9fe] px-3.5 py-2 text-xs">
                  <span className="truncate text-[#4b657a]">
                    Tên bạn là:{" "}
                    <b className="font-semibold text-[#162b3d]">{trimmedName}</b>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingName(true);
                      setTimeout(() => nameInputRef.current?.focus(), 0);
                    }}
                    className="shrink-0 font-semibold text-[#1d5ec4] hover:underline"
                  >
                    Đổi
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="guest-name-input"
                      className="text-xs font-semibold text-[#162b3d]"
                    >
                      Tên bạn là
                    </label>
                    {name.length >= 30 && (
                      <span className="text-[11px] text-[#627d93] tabular-nums">
                        {name.length}/40
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      id="guest-name-input"
                      ref={nameInputRef}
                      type="text"
                      value={name}
                      onChange={(e) => syncLocalName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSubmit();
                        }
                      }}
                      placeholder="Để trống = Ẩn danh"
                      maxLength={40}
                      autoFocus={editingName && initialMode === "name"}
                      className="w-full rounded-xl border border-[#c8dcf0] bg-[#f2f7fc] py-2.5 pl-3.5 pr-9 text-sm text-[#162b3d] placeholder-[#627d93] outline-none transition focus:border-[#1d5ec4] focus:bg-white"
                    />
                    {name.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearName}
                        aria-label="Xóa tên để ẩn danh"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#627d93] transition hover:bg-[#e3eef8] hover:text-[#162b3d]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 2. Lời nhắn (không bắt buộc) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="guest-note-input"
                    className="text-xs font-semibold text-[#162b3d]"
                  >
                    Lời nhắn
                  </label>
                  {note.length >= 400 && (
                    <span className="text-[11px] text-[#627d93] tabular-nums">
                      {note.length}/500
                    </span>
                  )}
                </div>
                <textarea
                  id="guest-note-input"
                  ref={noteInputRef}
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value.slice(0, 500))}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder="Viết lời nhắn cho Nam (không bắt buộc)..."
                  maxLength={500}
                  autoFocus={!editingName || initialMode === "form"}
                  className="w-full resize-none rounded-xl border border-[#c8dcf0] bg-[#f2f7fc] p-3 text-sm text-[#162b3d] placeholder-[#627d93] outline-none transition focus:border-[#1d5ec4] focus:bg-white"
                />
              </div>

              {/* 3. Chọn Công khai / Bí mật gọn 1 hàng khi có chữ */}
              {hasTypedNote && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#162b3d]">
                    Bạn có muốn cho người khác đọc text không?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPublic(true)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition active:scale-[0.98] ${
                        isPublic
                          ? "border-[#86d2a4] bg-[#ebf8ef]"
                          : "border-[#dce9f5] bg-[#f7fbff] opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img
                        src="/assets/scroll_public.png"
                        alt="Cuộn thư công khai"
                        className="h-7 w-6 shrink-0 object-contain"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-semibold text-[#1c6b3a]">
                          <Globe className="h-3 w-3 shrink-0" />
                          <span>Công khai</span>
                        </div>
                        <p className="truncate text-[10px] text-[#4b657a]">
                          Mọi người đọc
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsPublic(false)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition active:scale-[0.98] ${
                        !isPublic
                          ? "border-[#e5a8b9] bg-[#fdf0f4]"
                          : "border-[#dce9f5] bg-[#f7fbff] opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img
                        src="/assets/scroll_locked.png"
                        alt="Cuộn thư bí mật"
                        className="h-7 w-6 shrink-0 object-contain"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-semibold text-[#9e2249]">
                          <Lock className="h-3 w-3 shrink-0" />
                          <span>Bí mật</span>
                        </div>
                        <p className="truncate text-[10px] text-[#4b657a]">
                          chỉ Nam được đọc
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2 pt-0.5">
                {hadExistingNote && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleDelete}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#f1bfd0] bg-[#fdf0f4] px-3.5 py-2.5 text-xs font-semibold text-[#9e2249] transition hover:bg-[#fae2ea] active:scale-[0.98] disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    Xóa
                  </button>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl bg-[#d44572] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#bc3661] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitLabel}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
