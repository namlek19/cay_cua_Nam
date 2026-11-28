"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Home,
  Flower2,
  Droplets,
} from "lucide-react";
import { STAGE_CONFIG, getTreeStageInfo } from "@/lib/treeConfig";
import PhoenixTreeStage from "@/components/PhoenixTreeStage";

const STAGE_SAMPLE_COUNTS = [8, 30, 68, 135, 225, 360, 550, 775, 1350, 2200];

const SAMPLE_NAMES = [
  "Minh Anh",
  "Hoàng Nam",
  "Thảo Vy",
  "Gia Bảo",
  "Khánh Linh",
  "Tuấn Kiệt",
  "Ngọc Hân",
  "Đức Thịnh",
  "Bảo Trâm",
  "Quốc Việt",
  "Phương Uyên",
  "Hải Đăng",
];

function buildSampleBranches(count) {
  const arr = [];
  for (let i = 0; i < count; i++) {
    const baseName = SAMPLE_NAMES[i % SAMPLE_NAMES.length];
    const hasNote = i % 4 === 0;
    arr.push({
      _id: `preview-flower-${i + 1}`,
      name: i % 9 === 8 ? null : `${baseName}${count > 12 ? ` #${i + 1}` : ""}`,
      isAnonymous: i % 9 === 8,
      waterCountOnBranch: 1 + ((i * 3) % 7),
      hasNote,
      note: hasNote
        ? `Lời chúc mẫu #${i + 1}: Chúc cây đào của Nam luôn nở hoa rực rỡ qua mọi cấp độ!`
        : "",
      isPublic: true,
      isMineToday: i === 0,
    });
  }
  return arr;
}

export default function PreviewLevelsPage() {
  const [selectedStage, setSelectedStage] = useState(6);
  const [autoTour, setAutoTour] = useState(false);
  const [sampleFlowerCount, setSampleFlowerCount] = useState(8);
  const [isWatering, setIsWatering] = useState(false);
  const [celebrateBurst, setCelebrateBurst] = useState(0);
  const [previewToast, setPreviewToast] = useState(null);

  const showToast = useCallback((msg) => {
    setPreviewToast(msg);
    setTimeout(() => {
      setPreviewToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  useEffect(() => {
    if (!autoTour) return undefined;
    const timer = setInterval(() => {
      setSelectedStage((prev) => (prev >= 10 ? 1 : prev + 1));
    }, 2600);
    return () => clearInterval(timer);
  }, [autoTour]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "ArrowLeft") {
        setAutoTour(false);
        setSelectedStage((prev) => Math.max(1, prev - 1));
      } else if (e.key === "ArrowRight") {
        setAutoTour(false);
        setSelectedStage((prev) => Math.min(10, prev + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const totalCount = STAGE_SAMPLE_COUNTS[selectedStage - 1] ?? 360;
  const stageInfo = useMemo(() => getTreeStageInfo(totalCount), [totalCount]);
  const branches = useMemo(
    () => buildSampleBranches(sampleFlowerCount),
    [sampleFlowerCount]
  );

  const handleTriggerWater = () => {
    if (isWatering) return;
    setIsWatering(true);
    setCelebrateBurst((b) => b + 1);
    setTimeout(() => setIsWatering(false), 1250);
  };

  const handleSelectStage = (st) => {
    setAutoTour(false);
    setSelectedStage(st);
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden select-none">
      {/* Real 3D World & 10-Stage Peach Tree */}
      <PhoenixTreeStage
        totalCount={totalCount}
        branches={branches}
        isAdmin={false}
        isWatering={isWatering}
        celebrateBurst={celebrateBurst}
        disabledWater={false}
        onWaterClick={handleTriggerWater}
        onOpenScroll={(b) =>
          showToast(
            `${b.name || "Ẩn danh"}: "${b.note || "Đã tưới cây mẫu"}"`
          )
        }
        onClickMyBranch={(b) =>
          showToast(
            `Bông mẫu #1 (${b.name || "Bạn"}) — Trên trang chính sẽ mở form lời nhắn.`
          )
        }
      />

      {/* Top Interactive 10-Level HUD */}
      <header className="pointer-events-none fixed left-0 right-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2 p-3 pt-[calc(0.65rem+env(safe-area-inset-top,0px))] sm:gap-2.5 sm:p-5">
        {/* Left Card: 10-Level Stage Selector */}
        <div className="pointer-events-auto flex max-w-[calc(100vw-1.5rem)] flex-col gap-2 rounded-2xl border border-[#c5daf0] bg-white/95 px-3 py-2.5 text-[#162b3d] shadow-[0_8px_24px_rgba(18,52,86,0.14)] backdrop-blur-md sm:max-w-2xl sm:gap-2.5 sm:px-4 sm:py-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center rounded-lg bg-[#d44572] px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums sm:px-2.5 sm:text-xs">
              Level {stageInfo.stage}/10
            </span>
            <h1 className="text-xs font-bold text-[#162b3d] sm:text-base">
              {stageInfo.title}
            </h1>
            <span className="rounded-md bg-[#e8f1fb] px-2 py-0.5 text-[10px] font-medium text-[#4b657a] sm:text-[11px]">
              {stageInfo.age} — {stageInfo.rangeLabel} lượt
            </span>
          </div>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => handleSelectStage(Math.max(1, selectedStage - 1))}
              disabled={selectedStage <= 1}
              aria-label="Level trước"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#c8dcf0] bg-white text-[#4b657a] transition hover:bg-[#edf4fe] active:scale-95 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {STAGE_CONFIG.map((st) => {
              const active = st.stage === selectedStage;
              return (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => handleSelectStage(st.stage)}
                  title={`Level ${st.stage}: ${st.title} (${st.rangeLabel} lượt)`}
                  className={`h-7 min-w-[28px] shrink-0 rounded-lg px-2 text-xs font-bold transition active:scale-95 tabular-nums ${
                    active
                      ? "bg-[#d44572] text-white shadow-sm"
                      : "border border-[#d5e4f3] bg-white text-[#162b3d] hover:bg-[#edf4fe]"
                  }`}
                >
                  {st.stage}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => handleSelectStage(Math.min(10, selectedStage + 1))}
              disabled={selectedStage >= 10}
              aria-label="Level tiếp theo"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#c8dcf0] bg-white text-[#4b657a] transition hover:bg-[#edf4fe] active:scale-95 disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setAutoTour((v) => !v)}
              className={`ml-1 inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition active:scale-95 ${
                autoTour
                  ? "border-[#86d2a4] bg-[#ebf8ef] text-[#1c6b3a]"
                  : "border-[#c8dcf0] bg-white text-[#162b3d] hover:bg-[#edf4fe]"
              }`}
            >
              {autoTour ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Dừng</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Tự chạy 1→10</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Card: Flower Count Presets + Water Test + Home Link */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#c5daf0] bg-white/95 p-1.5 text-[#162b3d] shadow-[0_6px_18px_rgba(18,52,86,0.12)] backdrop-blur-md">
            <span className="inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-[#184a9e]">
              <Flower2 className="h-3.5 w-3.5" />
              Hoa:
            </span>
            {[
              { count: 0, label: "0" },
              { count: 8, label: "8" },
              { count: 25, label: "25" },
              { count: 50, label: "50" },
              { count: 55, label: "55 (2 trang)" },
            ].map((item) => {
              const active = sampleFlowerCount === item.count;
              return (
                <button
                  key={item.count}
                  type="button"
                  onClick={() => setSampleFlowerCount(item.count)}
                  className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition active:scale-95 ${
                    active
                      ? "bg-[#1d5ec4] text-white shadow-sm"
                      : "text-[#4b657a] hover:bg-[#e8f1fb]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleTriggerWater}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[#c5daf0] bg-white/95 px-3.5 text-xs font-semibold text-[#184a9e] shadow-[0_6px_18px_rgba(18,52,86,0.12)] backdrop-blur-md transition hover:bg-white active:scale-95"
          >
            <Droplets className="h-4 w-4 text-[#1d5ec4]" />
            <span>Thử tưới</span>
          </button>

          <Link
            href="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[#c5daf0] bg-white/95 px-3.5 text-xs font-semibold text-[#162b3d] shadow-[0_6px_18px_rgba(18,52,86,0.12)] backdrop-blur-md transition hover:bg-white active:scale-95"
          >
            <Home className="h-4 w-4 text-[#d44572]" />
            <span>Trang chính</span>
          </Link>
        </div>
      </header>

      {/* Sample Toast Notification */}
      {previewToast && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full border border-[#c5daf0] bg-white/95 px-4 py-2 text-xs font-medium text-[#162b3d] shadow-[0_10px_28px_rgba(18,52,86,0.16)] backdrop-blur-md">
          {previewToast}
        </div>
      )}
    </main>
  );
}
