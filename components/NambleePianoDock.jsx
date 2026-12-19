"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, RotateCw } from "lucide-react";
import { playPianoNote } from "@/lib/pianoAudioEngine";

const WHITE_OFFSETS = [0, 2, 4, 5, 7, 9, 11];
const WHITE_NAMES = ["C", "D", "E", "F", "G", "A", "B"];
const BLACK_AFTER = { 0: 1, 1: 3, 3: 6, 4: 8, 5: 10 };

// Ergonomic extended desktop keyboard mapping across C2 -> C6 (40 mapped keys, zero duplicates):
// Low bass hints: `=G2, 1=A2, A=B2
// C3–B3 (LH): Z S X D C V G B H N J M
// C4–B4 (RH): Q 2 W 3 E R 5 T 6 Y 7 U
// C5–C6 (High RH): I 9 O 0 P [ - ] = , ; . /
const KEY_BIND_MAP = {
  "`": 43, "1": 45, a: 47,
  z: 48, s: 49, x: 50, d: 51, c: 52, v: 53, g: 54, b: 55, h: 56, n: 57, j: 58, m: 59,
  q: 60, "2": 61, w: 62, "3": 63, e: 64, r: 65, "5": 66, t: 67, "6": 68, y: 69, "7": 70, u: 71,
  i: 72, "9": 73, o: 74, "0": 75, p: 76, "[": 77, "-": 78, "]": 79, "=": 80, ",": 81, ";": 82, ".": 83, "/": 84,
};

const LABEL_BY_MIDI = Object.fromEntries(
  Object.entries(KEY_BIND_MAP).map(([char, midi]) => [midi, char.toUpperCase()])
);

function NambleePianoDock({
  isOpen = false,
  onClose,
  autoRotate = true,
  onToggleAutoRotate,
  progressBarRef,
  isSongPlaying = false,
  externalNoteSignal = null,
  onUserNote,
}) {
  const [isMobile, setIsMobile] = useState(false);
  const [pressedMap, setPressedMap] = useState({});
  const [fxNotes, setFxNotes] = useState([]);

  const timersRef = useRef([]);
  const fxIdRef = useRef(0);

  useEffect(() => {
    const check = () => {
      setIsMobile(window.innerWidth < 768);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  // Desktop: full-width 4-octave concert range (29 white keys C2 -> C6 = 49 keys)
  // Mobile: same sleek horizontal layout, compact 2-octave range (15 white keys C3 -> C5 = 25 keys)
  const { whiteKeys, blackKeys, minMidi, maxMidi } = useMemo(() => {
    const startOct = isMobile ? 3 : 2;
    const count = isMobile ? 15 : 29;
    const whites = [];
    const blacks = [];
    const stepPct = 100 / count;

    for (let i = 0; i < count; i++) {
      const octOff = Math.floor(i / 7);
      const step = i % 7;
      const oct = startOct + octOff;
      const midi = (oct + 1) * 12 + WHITE_OFFSETS[step];
      const hand = midi < 60 ? "lh" : "rh";
      whites.push({
        midi,
        name: step === 0 ? `C${oct}` : WHITE_NAMES[step],
        isC: step === 0,
        bind: LABEL_BY_MIDI[midi] || "",
        hand,
        pctPos: (i + 0.5) * stepPct,
      });

      if (BLACK_AFTER[step] !== undefined && i < count - 1) {
        const bMidi = (oct + 1) * 12 + BLACK_AFTER[step];
        blacks.push({
          midi: bMidi,
          bind: LABEL_BY_MIDI[bMidi] || "",
          hand: bMidi < 60 ? "lh" : "rh",
          offsetPct: (i + 1) * stepPct - stepPct * 0.29,
          sizePct: stepPct * 0.58,
          pctPos: (i + 1) * stepPct,
        });
      }
    }
    return {
      whiteKeys: whites,
      blackKeys: blacks,
      minMidi: whites[0].midi,
      maxMidi: whites[whites.length - 1].midi,
    };
  }, [isMobile]);

  const pctByMidi = useMemo(() => {
    const m = {};
    whiteKeys.forEach((k) => {
      m[k.midi] = k.pctPos;
    });
    blackKeys.forEach((k) => {
      m[k.midi] = k.pctPos;
    });
    return m;
  }, [whiteKeys, blackKeys]);

  const highlightKey = useCallback(
    (midi, hand = "rh") => {
      let visMidi = midi;
      while (visMidi < minMidi) visMidi += 12;
      while (visMidi > maxMidi) visMidi -= 12;

      setPressedMap((prev) => ({ ...prev, [visMidi]: hand }));
      const clearId = setTimeout(() => {
        setPressedMap((prev) => {
          if (!prev[visMidi]) return prev;
          const next = { ...prev };
          delete next[visMidi];
          return next;
        });
      }, 250);
      timersRef.current.push(clearId);

      const pctPos = pctByMidi[visMidi];
      if (pctPos !== undefined) {
        const id = ++fxIdRef.current;
        setFxNotes((prev) => [
          ...prev.slice(-30),
          {
            id,
            pos: pctPos + (Math.random() - 0.5) * 1.4,
            hand,
            drift: (Math.random() - 0.5) * (isMobile ? 28 : 52),
          },
        ]);
        const fxClean = setTimeout(() => {
          setFxNotes((prev) => prev.filter((item) => item.id !== id));
        }, 4500);
        timersRef.current.push(fxClean);
      }
    },
    [minMidi, maxMidi, pctByMidi, isMobile]
  );

  // React to notes played by the shared auto-play MIDI engine
  useEffect(() => {
    if (!isOpen || !externalNoteSignal) return;
    highlightKey(externalNoteSignal.midi, externalNoteSignal.hand);
  }, [isOpen, externalNoteSignal, highlightKey]);

  const strikeKey = useCallback(
    (midi, hand = "rh") => {
      playPianoNote(midi, {
        velocity: hand === "lh" ? 0.68 : 0.85,
        sustain: true,
      });
      highlightKey(midi, hand);
      if (onUserNote) onUserNote(midi, hand);
    },
    [highlightKey, onUserNote]
  );

  // Desktop keyboard shortcuts & Escape to hide keyboard
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      if (e.key === "Escape" && onClose) {
        onClose();
        return;
      }
      const midi = KEY_BIND_MAP[e.key.toLowerCase()];
      if (midi !== undefined) {
        e.preventDefault();
        strikeKey(midi, midi < 60 ? "lh" : "rh");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, strikeKey, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="namblee-harp-dock"
          initial={{ opacity: 0, y: 28, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: 28, filter: "blur(6px)" }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-x-0 bottom-[calc(0.65rem+env(safe-area-inset-bottom,0px))] z-40 flex justify-center px-2 select-none sm:bottom-4 sm:px-2.5"
        >
          <div className="pointer-events-auto relative w-full max-w-[1600px]">
            {/* Slow, rich floating petals (RH) & amber lights (LH) soaring past half-screen on BOTH PC & Mobile */}
            <div className="pointer-events-none absolute -top-2 inset-x-0 h-0 overflow-visible">
              <AnimatePresence>
                {fxNotes.map((fx) => (
                  <motion.span
                    key={fx.id}
                    initial={{ opacity: 0.96, y: 0, x: 0, scale: 0.85 }}
                    animate={{
                      opacity: [0.95, 0.85, 0],
                      y: "-62vh",
                      x: fx.drift,
                      scale: 1.2,
                      rotate: fx.drift * 2.0,
                    }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 4.35, ease: [0.22, 0.65, 0.36, 1] }}
                    style={{ left: `${fx.pos}%` }}
                    className={`absolute bottom-0 block ${
                      fx.hand === "rh"
                        ? "h-2.5 w-3.5 rounded-full bg-[#e6497a] shadow-[0_0_12px_rgba(230,73,122,0.9)] sm:h-3 sm:w-4"
                        : "h-2 w-2 rounded-full bg-[#e8a331] shadow-[0_0_12px_rgba(232,163,49,0.9)] sm:h-2.5 sm:w-2.5"
                    }`}
                  />
                ))}
              </AnimatePresence>
            </div>

            {/* Elegant Grand Piano Fallboard Clasp: Auto-Rotate Toggle + Hide Keyboard */}
            <div className="absolute -top-[25px] left-1/2 z-20 flex h-6 -translate-x-1/2 items-center overflow-hidden rounded-t-full border-x border-t border-[#c9a96e]/55 bg-[#fbf6ec]/75 shadow-[0_-4px_14px_rgba(10,18,28,0.16)] backdrop-blur-md sm:-top-[24px]">
              {onToggleAutoRotate && (
                <>
                  <button
                    type="button"
                    onClick={onToggleAutoRotate}
                    aria-pressed={autoRotate}
                    aria-label={autoRotate ? "Tạm dừng xoay" : "Bật tự xoay"}
                    title={autoRotate ? "Đang xoay — bấm để dừng" : "Đang dừng — bấm để xoay"}
                    className={`flex h-full touch-manipulation items-center justify-center px-3 transition hover:bg-[#fbf6ec]/95 active:scale-90 focus:outline-none ${
                      autoRotate
                        ? "text-[#c95477]"
                        : "text-[#8e7a6b] hover:text-[#4c3a30]"
                    }`}
                  >
                    <RotateCw
                      className={`h-3 w-3 transition-transform duration-300 ${
                        autoRotate ? "animate-[spin_9s_linear_infinite]" : ""
                      }`}
                    />
                  </button>
                  <span
                    aria-hidden="true"
                    className="h-3 w-px bg-[#c9a96e]/45"
                  />
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Ẩn bàn phím"
                title="Ẩn bàn phím (Esc)"
                className="group flex h-full touch-manipulation items-center justify-center px-3.5 text-[#7a6454] transition hover:bg-[#fbf6ec]/95 hover:text-[#c95477] active:scale-90 focus:outline-none"
              >
                <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-y-0.5" />
              </button>
            </div>

            {/* Pure Translucent Giấy Dó & Antique-Brass Frame */}
            <div className="relative flex flex-col overflow-hidden rounded-[16px] border border-[#c9a96e]/50 bg-[#fbf6ec]/55 p-1.5 shadow-[0_18px_48px_rgba(10,18,28,0.28),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-md sm:rounded-[20px] sm:p-2.5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[3px] rounded-[13px] border border-[#d6c2a2]/45 sm:inset-[4px] sm:rounded-[16px]"
              />

              {/* Crimson felt strip + progress gold thread (GPU scaleX ref — 0 React re-renders) */}
              <div className="relative z-10 h-[2.5px] overflow-hidden rounded-t-sm bg-gradient-to-r from-[#8f3047]/75 via-[#b5415c]/90 to-[#8f3047]/75 sm:h-[3px]">
                <div
                  ref={progressBarRef}
                  style={{
                    transform: "scaleX(0)",
                    opacity: isSongPlaying ? 1 : 0,
                  }}
                  className="h-full w-full origin-left bg-[#f6d99a] will-change-transform"
                />
              </div>

              {/* Unified Horizontal Keyboard (compact on mobile, 4-octave full-width on PC) */}
              <div className="relative z-10 flex h-24 overflow-hidden rounded-b-lg border-x border-b border-[#dfd1bc]/55 bg-[#e5d9c5]/35 p-[1px] sm:h-36 sm:rounded-b-xl lg:h-40">
                {whiteKeys.map((k) => {
                  const activeHand = pressedMap[k.midi];
                  return (
                    <button
                      key={k.midi}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        strikeKey(k.midi, k.hand);
                      }}
                      className={`relative mx-[0.5px] flex flex-1 touch-none flex-col items-center justify-end rounded-b-[4px] pb-1.5 transition-all duration-75 focus:outline-none sm:rounded-b-[5px] sm:pb-2 ${
                        activeHand === "rh"
                          ? "translate-y-[2px] bg-gradient-to-b from-[#f8cddb]/95 to-[#ebabc0]/95 shadow-inner sm:translate-y-[2.5px]"
                          : activeHand === "lh"
                            ? "translate-y-[2px] bg-gradient-to-b from-[#f8e1b6]/95 to-[#e8c37d]/95 shadow-inner sm:translate-y-[2.5px]"
                            : "bg-gradient-to-b from-[#fffdfa]/75 via-[#fbf6ec]/70 to-[#f1e7d6]/65 shadow-[inset_0_-2px_0_rgba(186,166,140,0.35)] hover:from-white/90 hover:to-[#f6eee0]/85 sm:shadow-[inset_0_-3px_0_rgba(186,166,140,0.35)]"
                      }`}
                    >
                      {k.isC && (
                        <span className="font-serif text-[8.5px] italic leading-none text-[#7b6758] sm:text-[9.5px]">
                          {k.name}
                        </span>
                      )}
                      {!isMobile && k.bind && (
                        <span
                          className={`mt-1 text-[9px] font-semibold leading-none ${
                            k.hand === "lh" ? "text-[#9f7533]" : "text-[#b64d6d]"
                          }`}
                        >
                          {k.bind}
                        </span>
                      )}
                    </button>
                  );
                })}

                {blackKeys.map((k) => {
                  const activeHand = pressedMap[k.midi];
                  return (
                    <button
                      key={k.midi}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        strikeKey(k.midi, k.hand);
                      }}
                      style={{
                        left: `${k.offsetPct}%`,
                        width: `${k.sizePct}%`,
                      }}
                      className={`absolute top-0 z-10 flex h-[58%] touch-none flex-col items-center justify-end rounded-b-[3px] pb-1 transition-all duration-75 focus:outline-none sm:rounded-b-[4px] sm:pb-1.5 ${
                        activeHand === "rh"
                          ? "translate-y-[2px] bg-gradient-to-b from-[#a83e60]/95 to-[#782641]/95 sm:translate-y-[2.5px]"
                          : activeHand === "lh"
                            ? "translate-y-[2px] bg-gradient-to-b from-[#a67936]/95 to-[#75511f]/95 sm:translate-y-[2.5px]"
                            : "bg-gradient-to-b from-[#44352e]/85 via-[#2e231e]/85 to-[#201815]/90 shadow-[0_3px_5px_rgba(32,22,16,0.32),inset_0_-2px_0_rgba(14,9,7,0.65)] sm:shadow-[0_4px_7px_rgba(32,22,16,0.32),inset_0_-3px_0_rgba(14,9,7,0.65)]"
                      }`}
                    >
                      {!isMobile && k.bind && (
                        <span className="text-[8px] font-medium text-[#f4e7d8]/85">
                          {k.bind}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default React.memo(NambleePianoDock);
