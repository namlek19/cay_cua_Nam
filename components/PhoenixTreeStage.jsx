"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Lock, ChevronLeft, ChevronRight, RotateCw } from "lucide-react";
import PeachTreeScene3D from "@/components/PeachTreeScene3D";
import { FLOWERS_PER_PAGE } from "@/lib/flowerSlots50";

export default function PhoenixTreeStage({
  totalCount = 0,
  branches = [],
  isAdmin = false,
  isWatering = false,
  celebrateBurst = 0,
  disabledWater = false,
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
  const flowerAnchorRefs = useRef([]);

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
        celebrateBurst={celebrateBurst}
        autoRotate={autoRotate}
        activeZone={activeZone}
        flowerAnchorRefs={flowerAnchorRefs}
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
              {/* Nhãn không khung nằm gọn dưới cuống/gốc hoa (không bao giờ che bông hoa phía trên) */}
              <div
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white transition-colors duration-150 sm:text-xs ${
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
            >
              <motion.button
                type="button"
                onClick={onWaterClick}
                disabled={disabledWater || isWatering}
                title="Bấm để tưới nước cho cây"
                whileHover={{ scale: 1.08, rotate: -8 }}
                whileTap={{ scale: 0.92 }}
                animate={
                  isWatering
                    ? {
                        y: [-5, -45, -40, 0],
                        x: [0, -24, -20, 0],
                        rotate: [0, -32, -26, 0],
                        scale: [1, 1.08, 1.05, 1],
                      }
                    : {
                        y: [0, -4, 0],
                        x: 0,
                        rotate: 0,
                        scale: 1,
                      }
                }
                transition={
                  isWatering
                    ? { duration: 1.5, ease: "easeInOut" }
                    : { duration: 2.4, repeat: Infinity, ease: "easeInOut" }
                }
                className="pointer-events-auto relative flex cursor-pointer flex-col items-center focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <img
                  src="/assets/watering_can.png"
                  alt="Tưới nước"
                  draggable={false}
                  className="h-20 w-20 object-contain drop-shadow-[0_10px_18px_rgba(6,16,28,0.45)] sm:h-24 sm:w-24 md:h-28 md:w-28"
                />

                <AnimatePresence>
                  {isWatering && (
                    <div className="pointer-events-none absolute -bottom-5 -left-6 flex gap-1.5">
                      {[0, 1, 2, 3, 4].map((dropIdx) => (
                        <motion.span
                          key={dropIdx}
                          initial={{ opacity: 0, y: -8, x: 0, scale: 0.6 }}
                          animate={{
                            opacity: [0, 1, 0.9, 0],
                            y: [0, 34, 58],
                            x: [-dropIdx * 4, -14 - dropIdx * 6],
                            scale: [0.7, 1.1, 0.5],
                          }}
                          transition={{
                            duration: 0.6,
                            repeat: 2,
                            delay: dropIdx * 0.1,
                            ease: "easeIn",
                          }}
                          className="block h-3 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(56,189,248,0.95)]"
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
                  {activeZone === "tree" ? "Khu Namblee →" : "← Vườn Đào"}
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
    </>
  );
}
