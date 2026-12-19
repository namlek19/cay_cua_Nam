"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Lock, ChevronLeft, ChevronRight, RotateCw } from "lucide-react";
import PeachTreeScene3D from "@/components/PeachTreeScene3D";
import NambleePianoDock from "@/components/NambleePianoDock";
import NambleeMelodyHud from "@/components/NambleeMelodyHud";
import { FLOWERS_PER_PAGE } from "@/lib/flowerSlots50";
import { ANIME_MIDI_SONGS } from "@/lib/animeMidiSongs";
import {
  isHarpLoaded,
  playPianoNote,
  preloadHarp,
  stopScheduledNotes,
} from "@/lib/pianoAudioEngine";

const NOTE_GLYPHS = ["♪", "♫", "♩", "♬"];

export default function PhoenixTreeStage({
  totalCount = 0,
  branches = [],
  isAdmin = false,
  isWatering = false,
  celebrateBurst = 0,
  disabledWater = false,
  myTodayWaterCount = 0,
  waterTapSeq = 0,
  activeZone = "tree",
  onChangeZone,
  onWaterClick,
  onOpenScroll,
  onClickMyBranch,
}) {
  const [autoRotate, setAutoRotate] = useState(true);
  const totalPages = Math.max(1, Math.ceil(branches.length / FLOWERS_PER_PAGE));
  const [currentPage, setCurrentPage] = useState(totalPages - 1);
  const [activeFlowerId, setActiveFlowerId] = useState(null);
  const [isPianoOpen, setIsPianoOpen] = useState(false);

  // Shared background music player state (survives hiding keyboard & visiting Vườn)
  const [hasActivatedMusic, setHasActivatedMusic] = useState(false);
  const [selectedSong, setSelectedSong] = useState(ANIME_MIDI_SONGS[0]); // Default: Orange
  const [isSongPlaying, setIsSongPlaying] = useState(false);
  const [isLoadingHarp, setIsLoadingHarp] = useState(false);
  const [externalNoteSignal, setExternalNoteSignal] = useState(null);
  const [pianoFloatNotes, setPianoFloatNotes] = useState([]);

  const flowerAnchorRefs = useRef([]);
  const pianoAnchorRef = useRef(null);
  const melodyProgressRef = useRef(null);
  const pianoProgressRef = useRef(null);
  const rafRef = useRef(null);

  const setProgressDom = useCallback((frac) => {
    const p = Math.max(0, Math.min(1, frac));
    const tf = `scaleX(${p.toFixed(4)})`;
    if (melodyProgressRef.current) melodyProgressRef.current.style.transform = tf;
    if (pianoProgressRef.current) pianoProgressRef.current.style.transform = tf;
  }, []);
  const schedTimerRef = useRef(null);
  const autoNextTimerRef = useRef(null);
  const startPlaybackFromRef = useRef(null);
  const playSessionRef = useRef(0);
  const pausedOffsetRef = useRef(0);
  const noteSeqRef = useRef(0);
  const lastGlyphMsRef = useRef(0);
  const glyphTimersRef = useRef([]);

  // Close the keyboard dock if user leaves Khu Namblee (music keeps playing!)
  useEffect(() => {
    if (activeZone !== "namblee") {
      setIsPianoOpen(false);
    }
  }, [activeZone]);

  // Spawn musical note glyphs (♪ ♫ ♩ ♬) rising from the 3D Grand Piano model
  const emitPianoGlyph = useCallback((hand = "rh") => {
    const now = performance.now();
    if (now - lastGlyphMsRef.current < 240) return;
    lastGlyphMsRef.current = now;
    const id = ++noteSeqRef.current;
    const glyph = NOTE_GLYPHS[id % NOTE_GLYPHS.length];
    const startX = (Math.random() - 0.5) * 44;
    const drift = (Math.random() - 0.5) * 58;
    const lift = 105 + Math.random() * 48;
    const rot = (Math.random() - 0.5) * 28;
    setPianoFloatNotes((prev) => [
      ...prev.slice(-10),
      { id, glyph, hand, startX, drift, lift, rot },
    ]);
    const t = setTimeout(() => {
      setPianoFloatNotes((prev) => prev.filter((item) => item.id !== id));
    }, 2350);
    glyphTimersRef.current.push(t);
  }, []);

  const stopPlaybackLoop = useCallback(() => {
    playSessionRef.current += 1;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (schedTimerRef.current) {
      clearInterval(schedTimerRef.current);
      schedTimerRef.current = null;
    }
    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    stopScheduledNotes();
  }, []);

  const startPlaybackFrom = useCallback(
    async (song, fromSec = 0) => {
      stopPlaybackLoop();
      const sessionId = playSessionRef.current;
      pausedOffsetRef.current = fromSec;
      setSelectedSong(song);
      setIsSongPlaying(true);
      setProgressDom(fromSec / song.duration);

      if (!isHarpLoaded()) {
        setIsLoadingHarp(true);
        await preloadHarp();
        setIsLoadingHarp(false);
        if (playSessionRef.current !== sessionId) return;
      }

      const notes = song.notes;
      const totalDur = song.duration;
      const LOOKAHEAD_SEC = 1.35; // Covers Chrome's 1000ms background tab timer throttle smoothly!

      let audioIdx = 0;
      let visIdx = 0;
      while (audioIdx < notes.length && notes[audioIdx][0] < fromSec) {
        audioIdx++;
      }
      visIdx = audioIdx;

      const startMs = performance.now();
      let lastVisElapsed = fromSec;

      // Clock 1: Hardware-accurate Web Audio lookahead scheduler (keeps playing smoothly across Alt-Tab, zero burst!)
      const scheduleAudio = () => {
        if (playSessionRef.current !== sessionId) return;
        const elapsed = fromSec + (performance.now() - startMs) / 1000;
        pausedOffsetRef.current = elapsed;

        // Hard burst guard: if OS sleep or deep freeze jumped past notes, skip missed notes silently
        while (audioIdx < notes.length && notes[audioIdx][0] < elapsed - 0.12) {
          audioIdx++;
        }

        const horizon = elapsed + LOOKAHEAD_SEC;
        while (audioIdx < notes.length && notes[audioIdx][0] <= horizon) {
          const [noteTime, midi, vel] = notes[audioIdx];
          const delaySec = Math.max(0, noteTime - elapsed);
          playPianoNote(midi, {
            velocity: vel,
            sustain: true,
            delaySec,
            trackForStop: true,
          });
          audioIdx++;
        }

        if (elapsed >= totalDur) {
          stopPlaybackLoop();
          pausedOffsetRef.current = 0;
          setIsSongPlaying(false);
          setProgressDom(0);
          // Auto-advance to a random different song after 2 seconds
          const pool = ANIME_MIDI_SONGS.filter((s) => s.id !== song.id);
          const nextSong =
            pool.length > 0
              ? pool[Math.floor(Math.random() * pool.length)]
              : song;
          autoNextTimerRef.current = setTimeout(() => {
            autoNextTimerRef.current = null;
            if (startPlaybackFromRef.current) {
              startPlaybackFromRef.current(nextSong, 0);
            }
          }, 2000);
        }
      };

      scheduleAudio();
      schedTimerRef.current = setInterval(scheduleAudio, 120);

      // Clock 2: Visual key lights & floating 3D notes (skips missed frames cleanly on Alt-Tab return!)
      const tickVisuals = () => {
        if (playSessionRef.current !== sessionId) return;
        const elapsed = Math.max(0, fromSec + (performance.now() - startMs) / 1000);

        if (elapsed - lastVisElapsed > 0.25) {
          // Returned from background tab — fast-forward visual pointer silently without spamming animations
          while (visIdx < notes.length && notes[visIdx][0] < elapsed - 0.04) {
            visIdx++;
          }
        }
        lastVisElapsed = elapsed;

        while (visIdx < notes.length && notes[visIdx][0] <= elapsed) {
          const [, midi, ] = notes[visIdx];
          const hand = midi < 60 ? "lh" : "rh";
          const sigId = ++noteSeqRef.current;
          setExternalNoteSignal({ id: sigId, midi, hand });
          emitPianoGlyph(hand);
          visIdx++;
        }

        setProgressDom(elapsed / totalDur);

        if (elapsed < totalDur) {
          rafRef.current = requestAnimationFrame(tickVisuals);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(tickVisuals);
    },
    [stopPlaybackLoop, emitPianoGlyph, setProgressDom]
  );

  useEffect(() => {
    startPlaybackFromRef.current = startPlaybackFrom;
  }, [startPlaybackFrom]);

  const handleTogglePlay = useCallback(() => {
    if (isSongPlaying) {
      stopPlaybackLoop();
      setIsSongPlaying(false);
    } else {
      const resumeAt =
        pausedOffsetRef.current >= selectedSong.duration - 0.5
          ? 0
          : pausedOffsetRef.current;
      startPlaybackFrom(selectedSong, resumeAt);
    }
  }, [isSongPlaying, selectedSong, stopPlaybackLoop, startPlaybackFrom]);

  const handleReplaySong = useCallback(() => {
    pausedOffsetRef.current = 0;
    setProgressDom(0);
    startPlaybackFrom(selectedSong, 0);
  }, [selectedSong, startPlaybackFrom, setProgressDom]);

  const handleSelectSong = useCallback(
    (song) => {
      pausedOffsetRef.current = 0;
      setProgressDom(0);
      startPlaybackFrom(song, 0);
    },
    [startPlaybackFrom, setProgressDom]
  );

  const handleOpenPiano = useCallback(() => {
    setIsPianoOpen(true);
    setHasActivatedMusic(true);
    if (!isHarpLoaded()) {
      setIsLoadingHarp(true);
      preloadHarp().finally(() => setIsLoadingHarp(false));
    }
  }, []);

  useEffect(() => {
    const timers = glyphTimersRef.current;
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (schedTimerRef.current) clearInterval(schedTimerRef.current);
      if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current);
      stopScheduledNotes();
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  // Tự động nhảy tới trang mới nhất khi có thêm hoa mới
  useEffect(() => {
    setCurrentPage(
      Math.max(0, Math.ceil(branches.length / FLOWERS_PER_PAGE) - 1)
    );
  }, [branches.length]);

  const safePage = Math.min(Math.max(0, currentPage), totalPages - 1);
  const currentFlowers = useMemo(() => {
    const start = safePage * FLOWERS_PER_PAGE;
    return branches.slice(start, start + FLOWERS_PER_PAGE);
  }, [branches, safePage]);

  return (
    <>
      {/* 1. Thế giới 3D Cây Đào Hồng 10 giai đoạn + Cầu Hoa Đào Ảo Ảnh + Khu Namblee */}
      <PeachTreeScene3D
        totalCount={totalCount}
        currentFlowers={currentFlowers}
        isWatering={isWatering}
        waterTapSeq={waterTapSeq}
        celebrateBurst={celebrateBurst}
        autoRotate={autoRotate}
        activeZone={activeZone}
        pianoFocused={isPianoOpen}
        pianoAnchorRef={pianoAnchorRef}
        flowerAnchorRefs={flowerAnchorRefs}
      />

      {/* 1B. Vùng chạm trực tiếp lên cây Đại Dương Cầm 3D + Nốt nhạc (♪ ♫ ♩) bay lên từ thân đàn */}
      <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
        <div
          ref={pianoAnchorRef}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            opacity: 0,
            pointerEvents: "none",
            willChange: "transform",
          }}
        >
          {/* Floating musical note glyphs rising from the 3D Grand Piano lid */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0 overflow-visible">
            <AnimatePresence>
              {pianoFloatNotes.map((n) => (
                <motion.span
                  key={n.id}
                  initial={{
                    opacity: 0,
                    x: n.startX,
                    y: -12,
                    scale: 0.72,
                    rotate: 0,
                  }}
                  animate={{
                    opacity: [0, 0.96, 0.85, 0],
                    x: [n.startX, n.startX + n.drift * 0.55, n.startX + n.drift],
                    y: -n.lift,
                    scale: [0.75, 1.15, 1.05],
                    rotate: n.rot,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 2.25, ease: [0.18, 0.82, 0.36, 1] }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 font-serif text-xl font-bold leading-none sm:text-2xl ${
                    n.hand === "rh"
                      ? "text-[#ff6f9e] drop-shadow-[0_0_10px_rgba(255,111,158,0.85)]"
                      : "text-[#ffd275] drop-shadow-[0_0_10px_rgba(255,210,117,0.85)]"
                  }`}
                >
                  {n.glyph}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={handleOpenPiano}
            aria-label="Chạm vào đàn Dương Cầm để chơi"
            title="Chạm vào đàn Dương Cầm"
            className="h-32 w-44 cursor-pointer rounded-full bg-transparent focus:outline-none"
          />
        </div>
      </div>

      {/* 1C. Thanh Giai Điệu góc phải trên (trượt xuống dưới bảng cây khi quay về Vườn) */}
      <NambleeMelodyHud
        visible={hasActivatedMusic}
        activeZone={activeZone}
        isAdmin={isAdmin}
        songs={ANIME_MIDI_SONGS}
        selectedSong={selectedSong}
        isPlaying={isSongPlaying}
        isLoading={isLoadingHarp}
        progressBarRef={melodyProgressRef}
        onTogglePlay={handleTogglePlay}
        onReplay={handleReplaySong}
        onSelectSong={handleSelectSong}
      />

      {/* 2. Nhãn tên, Dấu ! và Cuộn thư bám theo từng bông hoa 3D (tan biến nhẹ khi sang Khu Namblee) */}
      <div
        className={`pointer-events-none fixed inset-0 z-20 overflow-hidden transition-opacity duration-500 ${
          activeZone === "namblee" ? "opacity-0" : "opacity-100"
        }`}
      >
        {currentFlowers.map((branch, slotIdx) => {
          const fullName =
            branch.name && branch.name.trim() !== ""
              ? branch.name.trim()
              : "Ẩn danh";
          const shortName =
            branch.name && branch.name.trim() !== ""
              ? branch.name.trim().length > 10
                ? `${branch.name.trim().slice(0, 10)}…`
                : branch.name.trim()
              : "Ẩn danh";

          const waterTimes = branch.waterCountOnBranch || 1;
          const hasNote = Boolean(
            branch.hasNote || (branch.note && branch.note.trim() !== "")
          );
          const isPublic = branch.isPublic !== false;
          const canClickFlowerToNote = !isAdmin && Boolean(branch.isMineToday);
          const canOpenThisScroll =
            hasNote && (isPublic || isAdmin || Boolean(branch.isMineToday));
          const isExpanded = activeFlowerId === branch._id;

          const handlePrimaryTap = () => {
            if (canClickFlowerToNote && onClickMyBranch) {
              onClickMyBranch(branch);
            } else if (canOpenThisScroll && onOpenScroll) {
              onOpenScroll(branch);
            } else {
              setActiveFlowerId((prev) =>
                prev === branch._id ? null : branch._id
              );
            }
          };

          return (
            <div
              key={branch._id || slotIdx}
              ref={(el) => {
                flowerAnchorRefs.current[slotIdx] = el;
              }}
              onMouseEnter={() => setActiveFlowerId(branch._id)}
              onMouseLeave={() =>
                setActiveFlowerId((prev) =>
                  prev === branch._id ? null : prev
                )
              }
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                opacity: 0,
                transition: "opacity 160ms ease",
                willChange: "transform",
              }}
              className={`group pointer-events-auto relative flex flex-col items-center ${
                isExpanded ? "!z-50" : "hover:!z-50"
              }`}
            >
              {/* Hào quang thở chậm & mượt quanh bông hoa hôm nay (fade-in/fade-out 2 lớp lệch pha, tuyệt đối không giật chu kì) */}
              {!isAdmin && branch.isMineToday && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-full left-1/2 -mb-1 h-12 w-12 -translate-x-1/2"
                >
                  <motion.span
                    animate={{
                      scale: [0.74, 1.18, 1.56],
                      opacity: [0, 0.6, 0],
                    }}
                    transition={{
                      duration: 4.2,
                      times: [0, 0.35, 1],
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="absolute inset-0 rounded-full border border-[#ffd6e4]/80 shadow-[0_0_16px_rgba(255,196,220,0.55)] will-change-transform"
                  />
                  <motion.span
                    animate={{
                      scale: [0.74, 1.18, 1.56],
                      opacity: [0, 0.52, 0],
                    }}
                    transition={{
                      duration: 4.2,
                      times: [0, 0.35, 1],
                      delay: 2.1,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="absolute inset-0 rounded-full border border-[#ffe4bd]/75 shadow-[0_0_14px_rgba(255,224,178,0.45)] will-change-transform"
                  />
                  <motion.span
                    animate={{
                      scale: [0.94, 1.08, 0.94],
                      opacity: [0.2, 0.48, 0.2],
                    }}
                    transition={{
                      duration: 3.8,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="absolute inset-1.5 rounded-full bg-[#ffdce9]/30 blur-[3px] will-change-transform"
                  />
                </div>
              )}

              {/* Nhãn không khung nằm gọn dưới cuống/gốc hoa (không bao giờ che bông hoa phía trên) */}
              <div
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors duration-150 sm:text-xs ${
                  !isAdmin && branch.isMineToday ? "text-[#ffe7bd]" : "text-white"
                } ${
                  isExpanded
                    ? "bg-[#0e1826]/55 backdrop-blur-sm"
                    : "bg-transparent group-hover:bg-[#0e1826]/50 group-hover:backdrop-blur-sm"
                }`}
                style={{
                  textShadow:
                    "0 1px 8px rgba(6,16,26,0.85), 0 0 3px rgba(6,16,26,0.65)",
                }}
              >
                <button
                  type="button"
                  onClick={handlePrimaryTap}
                  className="cursor-pointer whitespace-nowrap leading-tight focus:outline-none"
                >
                  <span
                    className={
                      isExpanded ? "hidden" : "inline group-hover:hidden"
                    }
                  >
                    {shortName}
                  </span>
                  <span
                    className={
                      isExpanded
                        ? "inline tabular-nums"
                        : "hidden group-hover:inline tabular-nums"
                    }
                  >
                    {fullName} đã làm {waterTimes} nháy
                  </span>
                </button>

                {canClickFlowerToNote && (!hasNote || !branch.name) && (
                  <motion.button
                    type="button"
                    animate={{ scale: [1, 1.15, 1] }}
                    transition={{
                      duration: 1.6,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onClickMyBranch) onClickMyBranch(branch);
                    }}
                    title="Thêm tên hoặc lời nhắn"
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#c95477] text-[10px] font-bold leading-none text-white shadow-sm active:scale-90"
                  >
                    !
                  </motion.button>
                )}

                {hasNote &&
                  (isPublic || isAdmin || branch.isMineToday ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onOpenScroll) onOpenScroll(branch);
                      }}
                      title={
                        isPublic
                          ? `Đọc lời nhắn của ${fullName}`
                          : isAdmin
                            ? `Mở thư bí mật của ${fullName}`
                            : "Mở lời nhắn bí mật của bạn"
                      }
                      className="-my-1.5 -mr-1.5 inline-flex shrink-0 cursor-pointer items-center p-1.5 transition-transform hover:scale-115 active:scale-95 focus:outline-none"
                    >
                      <img
                        src={
                          isPublic
                            ? "/assets/scroll_public.png"
                            : "/assets/scroll_locked.png"
                        }
                        alt={isPublic ? "Cuộn thư công khai" : "Cuộn thư bí mật"}
                        draggable={false}
                        className="animate-scroll-swing h-6 w-auto object-contain drop-shadow-[0_2px_6px_rgba(6,16,26,0.65)] sm:h-7"
                      />
                    </button>
                  ) : (
                    <span className="-my-1 -mr-1 inline-flex shrink-0 items-center p-1">
                      <img
                        src="/assets/scroll_locked.png"
                        alt="Cuộn thư bí mật"
                        draggable={false}
                        className="h-6 w-auto object-contain opacity-90 drop-shadow-[0_2px_6px_rgba(6,16,26,0.65)] sm:h-7"
                      />
                      <Lock className="-ml-1 h-2.5 w-2.5 text-[#ffd1df]" />
                    </span>
                  ))}
              </div>

              {/* Vùng chạm rộng (56x56px) phủ trọn bông hoa 3D ngay phía trên cuống — bấm trực tiếp vào hoa để mở thư/ghi chú */}
              <button
                type="button"
                onClick={handlePrimaryTap}
                aria-label={
                  canOpenThisScroll
                    ? `Mở lời nhắn của ${fullName}`
                    : `${fullName} đã làm ${waterTimes} nháy`
                }
                title={
                  canOpenThisScroll
                    ? `Bấm để đọc thư của ${fullName}`
                    : `${fullName} đã làm ${waterTimes} nháy`
                }
                className="absolute bottom-full left-1/2 -mb-1 h-14 w-14 -translate-x-1/2 cursor-pointer rounded-full focus:outline-none"
              />
            </div>
          );
        })}
      </div>

      {/* Soft bottom-edge legibility scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-32 bg-gradient-to-t from-[#08121e]/35 to-transparent"
      />

      {/* 3. Cụm trung tâm dưới đáy: Bình tưới nước PNG (tan biến khi sang Khu Namblee) + điều khiển Tự xoay & Chuyển khu */}
      <div className="pointer-events-none fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1 sm:bottom-5">
        <AnimatePresence initial={false}>
          {activeZone === "tree" && (
            <motion.div
              key="watering-can-wrap"
              initial={{ opacity: 0, y: 12, scale: 0.9, filter: "blur(5px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: 12, scale: 0.9, filter: "blur(5px)" }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex items-center justify-center"
            >
              {/* Playful, whimsical sakura-pink watering count (1 2 3 4 ... — larger, rosy, no /10!) */}
              {!isAdmin && myTodayWaterCount > 0 && (
                <div className="pointer-events-none absolute -right-9 top-0.5 flex items-center justify-center sm:-right-12 sm:top-1">
                  <AnimatePresence mode="popLayout">
                    <motion.span
                      key={myTodayWaterCount}
                      initial={{ opacity: 0, y: 16, scale: 0.42, rotate: -14 }}
                      animate={{
                        opacity: 1,
                        y: [16, -8, 0],
                        scale: [0.45, 1.34, 0.95, 1],
                        rotate: [-12, 8, -3, 0],
                      }}
                      exit={{ opacity: 0, y: -16, scale: 0.7 }}
                      transition={{
                        duration: 0.48,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="inline-block select-none bg-gradient-to-b from-[#ffeaf2] via-[#ff8ab8] to-[#e0467b] bg-clip-text text-3xl font-bold leading-none tabular-nums text-transparent drop-shadow-[0_3px_12px_rgba(224,70,123,0.62)] sm:text-4xl md:text-[42px]"
                    >
                      {myTodayWaterCount}
                    </motion.span>
                  </AnimatePresence>
                </div>
              )}

              <motion.button
                type="button"
                onClick={onWaterClick}
                disabled={disabledWater}
                title="Bấm để tưới nước cho cây"
                whileHover={{ scale: 1.07, rotate: -7 }}
                whileTap={{ scale: 0.92, rotate: -20 }}
                animate={
                  isWatering
                    ? {
                        y: [0, -12, -8, 0],
                        x: [0, -7, -4, 0],
                        rotate: [0, -26, -18, 0],
                        scale: [1, 1.06, 1.03, 1],
                      }
                    : {
                        y: [0, -3.5, 0],
                        x: 0,
                        rotate: 0,
                        scale: 1,
                      }
                }
                transition={
                  isWatering
                    ? { duration: 0.56, ease: [0.22, 1, 0.36, 1] }
                    : { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
                }
                className="pointer-events-auto relative flex cursor-pointer flex-col items-center focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <img
                  src="/assets/watering_can.png"
                  alt="Tưới nước"
                  draggable={false}
                  className="h-20 w-20 object-contain drop-shadow-[0_10px_18px_rgba(6,16,28,0.45)] sm:h-24 sm:w-24 md:h-28 md:w-28"
                />

                {/* Redesigned watercolor-grade parabolic mist & shimmering dewdrops from the brass spout */}
                <AnimatePresence>
                  {isWatering && (
                    <div
                      key={waterTapSeq}
                      className="pointer-events-none absolute -left-11 -top-2 h-24 w-20 overflow-visible sm:-left-12 sm:-top-1 sm:h-28 sm:w-24"
                    >
                      <svg
                        viewBox="0 0 80 96"
                        fill="none"
                        className="h-full w-full overflow-visible"
                      >
                        <defs>
                          <linearGradient
                            id="dewStreamGrad"
                            x1="74"
                            y1="14"
                            x2="10"
                            y2="86"
                            gradientUnits="userSpaceOnUse"
                          >
                            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
                            <stop offset="55%" stopColor="#bae6fd" stopOpacity="0.72" />
                            <stop offset="100%" stopColor="#ffd6e7" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        {[
                          { d: "M72 18 Q42 12 16 74", w: 1.6, delay: 0 },
                          { d: "M70 21 Q36 22 8 82", w: 1.2, delay: 0.05 },
                          { d: "M73 23 Q46 28 24 88", w: 1.1, delay: 0.09 },
                        ].map((arc, idx) => (
                          <motion.path
                            key={idx}
                            d={arc.d}
                            stroke="url(#dewStreamGrad)"
                            strokeWidth={arc.w}
                            strokeLinecap="round"
                            strokeDasharray="6 6"
                            initial={{ pathLength: 0, opacity: 0 }}
                            animate={{
                              pathLength: [0, 1],
                              opacity: [0, 0.9, 0],
                            }}
                            transition={{
                              duration: 0.62,
                              delay: arc.delay,
                              ease: [0.22, 0.8, 0.36, 1],
                            }}
                          />
                        ))}
                      </svg>

                      {[
                        { x: -16, y: 44, s: 5, c: "#e0f2fe", delay: 0.02 },
                        { x: -30, y: 58, s: 4, c: "#ffffff", delay: 0.07 },
                        { x: -8, y: 62, s: 4.5, c: "#bae6fd", delay: 0.1 },
                        { x: -24, y: 74, s: 3.5, c: "#ffd6e7", delay: 0.14 },
                        { x: -38, y: 68, s: 3, c: "#e0f2fe", delay: 0.11 },
                        { x: -14, y: 78, s: 3.5, c: "#fff3d6", delay: 0.18 },
                      ].map((drop, i) => (
                        <motion.span
                          key={i}
                          initial={{ opacity: 0, x: 56, y: 12, scale: 0.4 }}
                          animate={{
                            opacity: [0, 0.95, 0.75, 0],
                            x: [56, 30 + drop.x * 0.5, 22 + drop.x],
                            y: [12, 16 + drop.y * 0.45, 16 + drop.y],
                            scale: [0.4, 1.15, 0.55],
                          }}
                          transition={{
                            duration: 0.64,
                            delay: drop.delay,
                            ease: [0.2, 0.75, 0.35, 1],
                          }}
                          style={{
                            width: drop.s,
                            height: drop.s * 1.25,
                            backgroundColor: drop.c,
                            boxShadow: `0 0 8px ${drop.c}`,
                          }}
                          className="absolute left-0 top-0 block rounded-full"
                        />
                      ))}
                    </div>
                  )}
                </AnimatePresence>
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="pointer-events-auto flex items-center gap-2.5 text-xs font-medium tracking-wide text-white/85 drop-shadow-[0_2px_10px_rgba(6,16,28,0.5)] sm:gap-3">
          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            aria-pressed={autoRotate}
            title="Bật hoặc tắt tự xoay 360°"
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition hover:bg-white/10 hover:text-white active:scale-95"
          >
            <RotateCw
              className={`h-3.5 w-3.5 ${
                autoRotate ? "text-[#f48fb1]" : "text-white/60"
              }`}
            />
            <span>{autoRotate ? "Đang xoay" : "Tạm dừng"}</span>
          </button>

          {onChangeZone && (
            <>
              <span className="h-3 w-px bg-white/30" aria-hidden="true" />
              <button
                type="button"
                onClick={() =>
                  onChangeZone(activeZone === "tree" ? "namblee" : "tree")
                }
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-white/90 transition hover:bg-white/10 hover:text-white active:scale-95"
              >
                <span>
                  {activeZone === "tree" ? "Khu Namblee →" : "← Vườn"}
                </span>
              </button>
            </>
          )}

          {activeZone === "tree" && totalPages > 1 && (
            <>
              <span className="h-3 w-px bg-white/30" aria-hidden="true" />
              <div className="inline-flex items-center gap-1 tabular-nums">
                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => Math.max(0, prev - 1))}
                  disabled={safePage === 0}
                  aria-label="Vườn hoa trước"
                  className="rounded-full p-1 text-white/85 transition hover:bg-white/10 hover:text-white active:scale-90 disabled:opacity-35"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="whitespace-nowrap px-0.5 text-xs">
                  {safePage + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage((prev) => Math.min(totalPages - 1, prev + 1))
                  }
                  disabled={safePage >= totalPages - 1}
                  aria-label="Vườn hoa tiếp theo"
                  className="rounded-full p-1 text-white/85 transition hover:bg-white/10 hover:text-white active:scale-90 disabled:opacity-35"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* 4. Khay Đàn Full-Width Giấy Dó Xuyên Sáng (chạm trực tiếp vào cây đàn 3D để mở) */}
      <NambleePianoDock
        isOpen={isPianoOpen}
        onClose={() => setIsPianoOpen(false)}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((prev) => !prev)}
        progressBarRef={pianoProgressRef}
        isSongPlaying={isSongPlaying}
        externalNoteSignal={externalNoteSignal}
        onUserNote={(_, hand) => emitPianoGlyph(hand)}
      />
    </>
  );
}
