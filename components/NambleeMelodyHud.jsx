"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronDown,
  Volume2,
  Volume1,
  VolumeX,
} from "lucide-react";
import { setMasterVolume } from "@/lib/pianoAudioEngine";

const EQ_BARS = Array.from({ length: 28 }, (_, i) => {
  const wave = 0.55 + 0.45 * Math.sin((i / 27) * Math.PI);
  const p1 = Math.max(0.25, Math.min(1, ((4 + ((i * 7) % 8)) * wave) / 12));
  const p2 = Math.max(0.25, Math.min(1, ((3 + ((i * 5 + 3) % 9)) * wave) / 12));
  const p3 = Math.max(0.25, Math.min(1, ((5 + ((i * 11 + 2) % 7)) * wave) / 12));
  return {
    s: [0.18, p1, p2, p3, 0.18],
    dur: 0.95 + ((i * 17) % 7) * 0.08,
    delay: ((i * 3) % 11) * 0.06,
  };
});

function NambleeMelodyHud({
  visible = false,
  activeZone = "namblee",
  isAdmin = false,
  songs = [],
  selectedSong,
  isPlaying = false,
  isLoading = false,
  progressBarRef,
  onTogglePlay,
  onReplay,
  onSelectSong,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [volOpen, setVolOpen] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const lastNonZeroVolRef = useRef(0.85);
  const menuRef = useRef(null);

  useEffect(() => {
    setMasterVolume(volume);
  }, [volume]);

  useEffect(() => {
    if (!menuOpen && !volOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
        setVolOpen(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [menuOpen, volOpen]);

  const handleVolumeChange = (next) => {
    const clamped = Math.max(0, Math.min(1, next));
    if (clamped > 0.01) lastNonZeroVolRef.current = clamped;
    setVolume(clamped);
  };

  const handleToggleMute = () => {
    if (volume > 0.01) {
      lastNonZeroVolRef.current = volume;
      setVolume(0);
    } else {
      setVolume(lastNonZeroVolRef.current || 0.85);
    }
  };

  const VolumeIcon = volume <= 0.01 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  // Smoothly sit below clock on narrow portrait mobile (zero collision on 360px screens),
  // at top-right on desktop in Khu Namblee, and slide cleanly below the Tree HUD when visiting Vườn.
  const topClass =
    activeZone === "namblee"
      ? "top-[calc(3.1rem+env(safe-area-inset-top,0px))] sm:top-[calc(1.25rem+env(safe-area-inset-top,0px))]"
      : isAdmin
        ? "top-[calc(9.6rem+env(safe-area-inset-top,0px))] sm:top-[calc(6.2rem+env(safe-area-inset-top,0px))]"
        : "top-[calc(7.6rem+env(safe-area-inset-top,0px))] sm:top-[calc(4.6rem+env(safe-area-inset-top,0px))]";

  return (
    <AnimatePresence>
      {visible && selectedSong && (
        <motion.div
          key="namblee-melody-hud"
          initial={{ opacity: 0, y: -10, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className={`pointer-events-auto fixed right-4 z-40 flex flex-col items-end text-white drop-shadow-[0_2px_12px_rgba(6,16,28,0.52)] transition-[top] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:right-7 ${topClass}`}
          ref={menuRef}
        >
          {/* Gallery-style zero-badge melody strip matching TopHudBar */}
          <div className="flex flex-col items-end border-r-2 border-[#e87297] pr-2.5 sm:pr-3">
            {/* Full-width delicate animated equalizer wave matching the progress hairline */}
            {isLoading ? (
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/60 sm:text-[10px]">
                Đang tải...
              </span>
            ) : (
              <div
                aria-hidden="true"
                className="flex h-3 w-full items-end justify-between pb-[1px]"
              >
                {EQ_BARS.map((bar, idx) => (
                  <motion.span
                    key={idx}
                    animate={isPlaying ? { scaleY: bar.s } : { scaleY: 0.18 }}
                    transition={
                      isPlaying
                        ? {
                            duration: bar.dur,
                            repeat: Infinity,
                            ease: "easeInOut",
                            delay: bar.delay,
                          }
                        : { duration: 0.3 }
                    }
                    className="h-3 w-[2px] origin-bottom rounded-full bg-gradient-to-t from-[#e87297] to-[#ffe0b2]/90 will-change-transform"
                  />
                ))}
              </div>
            )}

            <div className="mt-0.5 flex items-center gap-2.5 sm:gap-3">
              {/* Song selector trigger */}
              <button
                type="button"
                onClick={() => {
                  setVolOpen(false);
                  setMenuOpen((o) => !o);
                }}
                className="inline-flex items-center gap-1 text-sm font-medium leading-snug text-white transition hover:text-[#ffd6e4] focus:outline-none sm:text-[15px]"
                title="Chọn bản nhạc"
              >
                <span className="max-w-[140px] truncate sm:max-w-[190px]">
                  {selectedSong.title}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-white/75 transition-transform duration-200 ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <span className="h-3.5 w-px bg-white/25" aria-hidden="true" />

              {/* Play / Pause */}
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? "Tạm dừng" : "Phát nhạc"}
                title={isPlaying ? "Tạm dừng" : "Phát nhạc"}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white/95 transition hover:scale-110 hover:text-[#ffd6e4] active:scale-90 focus:outline-none"
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                )}
              </button>

              {/* Replay (circular arrow) */}
              <button
                type="button"
                onClick={onReplay}
                aria-label="Nghe lại từ đầu"
                title="Nghe lại từ đầu"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white/85 transition hover:rotate-[-35deg] hover:text-[#ffe0b2] active:scale-90 focus:outline-none"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              {/* Volume trigger */}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setVolOpen((o) => !o);
                }}
                aria-label="Chỉnh âm lượng"
                title={`Âm lượng ${Math.round(volume * 100)}%`}
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition hover:scale-110 active:scale-90 focus:outline-none ${
                  volOpen || volume <= 0.01
                    ? "text-[#ffd6e4]"
                    : "text-white/85 hover:text-[#ffe0b2]"
                }`}
              >
                <VolumeIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Razor-thin progress hairline (updated directly via GPU scaleX ref — 0 React re-renders) */}
            <div className="mt-1.5 h-[1.5px] w-full min-w-[165px] overflow-hidden rounded-full bg-white/20 sm:min-w-[205px]">
              <div
                ref={progressBarRef}
                style={{ transform: "scaleX(0)" }}
                className="h-full w-full origin-left bg-gradient-to-r from-[#f4a5be] to-[#ffe0b2] will-change-transform"
              />
            </div>
          </div>

          {/* Slim, elegant frosted volume hairline popover */}
          <AnimatePresence>
            {volOpen && (
              <motion.div
                initial={{ opacity: 0, y: -5, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -5, scale: 0.97 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="mt-2 flex items-center gap-2.5 rounded-full border border-white/20 bg-[#0d1929]/65 px-3 py-1.5 text-white shadow-[0_12px_30px_rgba(6,14,24,0.42)] backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={volume <= 0.01 ? "Bật tiếng" : "Tắt tiếng"}
                  title={volume <= 0.01 ? "Bật tiếng" : "Tắt tiếng"}
                  className="text-white/85 transition hover:text-[#ffd6e4] active:scale-90 focus:outline-none"
                >
                  <VolumeIcon className="h-3.5 w-3.5" />
                </button>

                <div className="relative flex h-7 w-28 touch-none items-center sm:h-5">
                  <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/25">
                    <div
                      style={{ width: `${volume * 100}%` }}
                      className="h-full bg-gradient-to-r from-[#f4a5be] to-[#ffe0b2]"
                    />
                  </div>
                  <span
                    style={{ left: `${volume * 100}%` }}
                    className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full bg-[#fff7ee] shadow-[0_0_8px_rgba(255,224,178,0.85)] sm:h-2.5 sm:w-2.5"
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volume * 100)}
                    onChange={(e) =>
                      handleVolumeChange(Number(e.target.value) / 100)
                    }
                    aria-label="Âm lượng"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </div>

                <span className="min-w-[28px] text-right text-[10.5px] font-medium tabular-nums text-white/75">
                  {Math.round(volume * 100)}%
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Translucent frosted-glass song picker dropdown */}
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="namblee-thin-scroll mt-2 max-h-64 w-56 overflow-y-auto rounded-2xl border border-white/20 bg-[#0d1929]/55 p-1.5 text-white shadow-[0_14px_36px_rgba(6,14,24,0.38)] backdrop-blur-md"
              >
                {songs.map((song) => {
                  const active = song.id === selectedSong.id;
                  return (
                    <button
                      key={song.id}
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSelectSong(song);
                      }}
                      className={`flex w-full flex-col items-start rounded-xl px-2.5 py-1.5 text-left transition focus:outline-none ${
                        active
                          ? "bg-white/15 text-white"
                          : "text-white/80 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <span className="flex w-full items-center justify-between text-xs font-medium">
                        <span className="truncate">{song.title}</span>
                        {active && (
                          <span className="ml-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#f4a5be] shadow-[0_0_6px_rgba(244,165,190,0.9)]" />
                        )}
                      </span>
                      <span className="text-[10px] italic text-white/55">
                        {song.anime}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default React.memo(NambleeMelodyHud);
