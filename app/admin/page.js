"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import { Lock } from "lucide-react";
import TopHudBar from "@/components/TopHudBar";
import PhoenixTreeStage from "@/components/PhoenixTreeStage";
import BranchesDrawer from "@/components/BranchesDrawer";
import ScrollModal from "@/components/ScrollModal";
import { getTreeStageInfo } from "@/lib/treeConfig";

export default function AdminPage() {
  const [pinInput, setPinInput] = useState("");
  const [verifiedPin, setVerifiedPin] = useState("");
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinError, setPinError] = useState("");
  const [pinShakeKey, setPinShakeKey] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);

  const [treeState, setTreeState] = useState({
    ownerWaterCount: 0,
    guestWaterCount: 0,
    totalCount: 0,
    streak: 0,
    lastOwnerWaterDate: null,
  });
  const [branches, setBranches] = useState([]);
  const [dbConfigWarning, setDbConfigWarning] = useState(null);

  const [isWatering, setIsWatering] = useState(false);
  const [isSubmittingWater, setIsSubmittingWater] = useState(false);
  const [ownerWateredToday, setOwnerWateredToday] = useState(false);
  const [celebrateBurst, setCelebrateBurst] = useState(0);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [activeScrollBranch, setActiveScrollBranch] = useState(null);
  const [activeZone, setActiveZone] = useState("tree");
  const [togglingBranchId, setTogglingBranchId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }, []);

  const verifyAdminPin = useCallback(
    async (candidatePin, silent = false) => {
      if (!candidatePin || candidatePin.length !== 6) {
        if (!silent) setPinError("Vui lòng nhập đủ mã PIN 6 chữ số.");
        return false;
      }

      setIsVerifying(true);
      setPinError("");

      try {
        const res = await fetch("/api/admin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "verify", pin: candidatePin }),
        });
        const data = await res.json();

        if (!res.ok || !data.ok) {
          if (!silent) {
            setPinError(data.error || "Mật mã không đúng");
            setPinShakeKey((k) => k + 1);
            setTimeout(() => {
              setPinInput("");
            }, 380);
          }
          if (typeof window !== "undefined") {
            sessionStorage.removeItem("cay_phuong_admin_pin");
          }
          return false;
        }

        const treeRes = await fetch("/api/tree", {
          headers: { "x-admin-pin": candidatePin },
          cache: "no-store",
        });
        const treeData = await treeRes.json();

        if (treeData.ok) {
          setTreeState(treeData.treeState);
          setBranches(treeData.branches || []);
          setOwnerWateredToday(
            Boolean(
              treeData.todayVN &&
                treeData.treeState?.lastOwnerWaterDate === treeData.todayVN
            )
          );
          setDbConfigWarning(treeData.dbConfigWarning || null);
        } else {
          setTreeState(data.treeState);
          setBranches(data.branches || []);
          setOwnerWateredToday(Boolean(data.ownerWateredToday));
          setDbConfigWarning(data.dbConfigWarning || null);
        }

        setVerifiedPin(candidatePin);
        setIsUnlocked(true);
        if (typeof window !== "undefined") {
          sessionStorage.setItem("cay_phuong_admin_pin", candidatePin);
        }
        if (!silent) {
          showToast("Chào mừng Nam quay trở lại!", "success");
        }
        return true;
      } catch {
        if (!silent) {
          setPinError("Không thể kết nối tới máy chủ để xác thực PIN.");
        }
        return false;
      } finally {
        setIsVerifying(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedSessionPin = sessionStorage.getItem("cay_phuong_admin_pin");
      if (savedSessionPin && savedSessionPin.length === 6) {
        setPinInput(savedSessionPin);
        verifyAdminPin(savedSessionPin, true);
      }
    }
  }, [verifyAdminPin]);

  const handleDigitPress = useCallback(
    (digit) => {
      if (isVerifying) return;
      setPinInput((prev) => {
        if (prev.length >= 6) return prev;
        const nextPin = `${prev}${digit}`;
        setPinError("");
        if (nextPin.length === 6) {
          verifyAdminPin(nextPin, false);
        }
        return nextPin;
      });
    },
    [isVerifying, verifyAdminPin]
  );

  const handleBackspace = useCallback(() => {
    if (isVerifying) return;
    setPinInput((prev) => prev.slice(0, -1));
    setPinError("");
  }, [isVerifying]);

  // Direct PC keyboard support (0-9, Backspace, Escape) when on lock screen
  useEffect(() => {
    if (isUnlocked) return;
    const onKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Escape") {
        setPinInput("");
        setPinError("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isUnlocked, handleDigitPress, handleBackspace]);

  const handleOwnerWater = async () => {
    if (isSubmittingWater || isWatering || !verifiedPin) return;

    if (ownerWateredToday) {
      showToast(
        "Hôm nay bạn đã tưới cây rồi (1 lần/ngày). Hãy quay lại vào ngày mai nhé!",
        "error"
      );
      return;
    }

    setIsSubmittingWater(true);

    const prevTotal =
      (treeState.ownerWaterCount || 0) + (treeState.guestWaterCount || 0);

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "water", pin: verifiedPin }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        if (data.alreadyWateredToday) {
          setOwnerWateredToday(true);
        }
        showToast(data.error || "Không thể tưới nước lúc này.", "error");
        return;
      }

      setTreeState(data.treeState);
      setBranches(data.branches || []);
      setOwnerWateredToday(true);
      if (data.dbConfigWarning) setDbConfigWarning(data.dbConfigWarning);

      setIsWatering(true);

      const prevStage = getTreeStageInfo(prevTotal).stage;
      const nextStage = getTreeStageInfo(data.treeState.totalCount).stage;

      if (nextStage > prevStage) {
        setCelebrateBurst((c) => c + 1);
        confetti({
          particleCount: 100,
          spread: 75,
          origin: { y: 0.65 },
          colors: ["#fbbf24", "#f472b6", "#38bdf8", "#4ade80"],
        });
      }

      setTimeout(() => {
        setIsWatering(false);
      }, 1700);

      showToast(
        `Nam đã tưới cây! 🔥 Streak: ${data.treeState.streak} ngày.`,
        "success"
      );
    } catch {
      showToast("Lỗi kết nối khi tưới cây!", "error");
    } finally {
      setIsSubmittingWater(false);
    }
  };

  const handleOpenScroll = (branch) => {
    if (!branch) return;
    setActiveScrollBranch(branch);
  };

  const handleToggleVisibility = async (branch) => {
    if (!branch?._id || !verifiedPin || togglingBranchId) return;

    const nextIsPublic = !(branch.isPublic !== false);
    setTogglingBranchId(branch._id);

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggleVisibility",
          pin: verifiedPin,
          branchId: branch._id,
          isPublic: nextIsPublic,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        showToast(data.error || "Không thể đổi trạng thái lời nhắn.", "error");
        return;
      }

      setBranches(data.branches || []);
      setActiveScrollBranch((prev) =>
        prev && prev._id === branch._id
          ? data.updatedBranch || { ...prev, isPublic: nextIsPublic }
          : prev
      );
      if (data.dbConfigWarning) setDbConfigWarning(data.dbConfigWarning);

      showToast(
        data.message ||
          (nextIsPublic
            ? "Đã chuyển thư sang Công khai."
            : "Đã chuyển thư sang Bí mật."),
        "success"
      );
    } catch {
      showToast("Lỗi kết nối khi đổi trạng thái lời nhắn.", "error");
    } finally {
      setTogglingBranchId(null);
    }
  };

  const handleLockGarden = () => {
    setIsUnlocked(false);
    setVerifiedPin("");
    setPinInput("");
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("cay_phuong_admin_pin");
    }
  };

  const totalCount =
    (treeState.ownerWaterCount || 0) + (treeState.guestWaterCount || 0);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden select-none">
      {/* iPhone Lock Screen style Passcode Overlay (tuned for iPhone 14 Plus & PC keyboard) */}
      <AnimatePresence>
        {!isUnlocked && (
          <motion.div
            key="admin-pin-lock"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, filter: "blur(8px)" }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-b from-[#173654] via-[#1c4164] to-[#0f243a] px-6 pb-[calc(2.25rem+env(safe-area-inset-bottom,0px))] pt-[calc(3.5rem+env(safe-area-inset-top,0px))] text-white select-none"
          >
            {/* Subtle warm sakura-moon ambient glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(244,165,190,0.16),transparent_55%)]"
            />

            {/* Top: Lock icon, Title & 6 iOS Passcode Dots with authentic shake */}
            <div className="relative z-10 mt-2 flex flex-col items-center sm:mt-4">
              <Lock className="mb-3 h-4 w-4 text-white/70" />
              <h1 className="text-[21px] font-medium tracking-wide text-white/95">
                Nhập mật mã
              </h1>

              <motion.div
                key={pinShakeKey}
                animate={
                  pinShakeKey > 0
                    ? { x: [0, -14, 14, -10, 10, -5, 5, 0] }
                    : { x: 0 }
                }
                transition={{ duration: 0.42, ease: "easeInOut" }}
                className="mt-5 flex items-center justify-center gap-5"
              >
                {[0, 1, 2, 3, 4, 5].map((idx) => {
                  const filled = idx < pinInput.length;
                  return (
                    <span
                      key={idx}
                      className={`h-3.5 w-3.5 rounded-full border-[1.5px] transition-all duration-150 ${
                        filled
                          ? "scale-105 border-white bg-white shadow-[0_0_10px_rgba(255,255,255,0.65)]"
                          : "border-white/80 bg-transparent"
                      }`}
                    />
                  );
                })}
              </motion.div>

              <p className="mt-3 min-h-[18px] text-center text-xs font-medium text-[#ffb6cc]">
                {isVerifying ? "Đang mở khu vườn..." : pinError || "\u00A0"}
              </p>
            </div>

            {/* Center: Authentic iPhone 14 Plus 3×4 Circular Keypad (78px circles, 24px gap) */}
            <div className="relative z-10 my-auto grid grid-cols-3 gap-x-6 gap-y-4 sm:gap-x-7 sm:gap-y-4">
              {[
                { num: "1", sub: "\u00A0" },
                { num: "2", sub: "ABC" },
                { num: "3", sub: "DEF" },
                { num: "4", sub: "GHI" },
                { num: "5", sub: "JKL" },
                { num: "6", sub: "MNO" },
                { num: "7", sub: "PQRS" },
                { num: "8", sub: "TUV" },
                { num: "9", sub: "WXYZ" },
              ].map((item) => (
                <button
                  key={item.num}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleDigitPress(item.num);
                  }}
                  className="flex h-[72px] w-[72px] touch-manipulation flex-col items-center justify-center rounded-full bg-white/[0.14] text-white backdrop-blur-md transition-colors duration-100 hover:bg-white/[0.22] active:bg-white/45 focus:outline-none min-[400px]:h-[78px] min-[400px]:w-[78px]"
                >
                  <span className="text-[34px] font-light leading-none tracking-tight">
                    {item.num}
                  </span>
                  <span className="mt-1 text-[9.5px] font-semibold leading-none tracking-[0.2em] text-white/75">
                    {item.sub}
                  </span>
                </button>
              ))}

              {/* Row 4: Centered 0 */}
              <div aria-hidden="true" />
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleDigitPress("0");
                }}
                className="flex h-[72px] w-[72px] touch-manipulation flex-col items-center justify-center rounded-full bg-white/[0.14] text-white backdrop-blur-md transition-colors duration-100 hover:bg-white/[0.22] active:bg-white/45 focus:outline-none min-[400px]:h-[78px] min-[400px]:w-[78px]"
              >
                <span className="text-[34px] font-light leading-none tracking-tight">
                  0
                </span>
              </button>
              <div aria-hidden="true" />
            </div>

            {/* Bottom: Authentic iOS Left/Right whisper actions */}
            <div className="relative z-10 flex w-full max-w-[290px] items-center justify-between px-2 text-[15px] font-medium text-white/90">
              <Link
                href="/"
                className="py-2 transition hover:text-[#ffd6e4] active:opacity-60"
              >
                Trang khách
              </Link>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleBackspace();
                }}
                disabled={pinInput.length === 0 || isVerifying}
                className="py-2 transition hover:text-[#ffd6e4] active:opacity-60 disabled:opacity-0 focus:outline-none"
              >
                Xóa
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unlocked Admin Interface */}
      {isUnlocked && (
        <>
          <TopHudBar
            totalCount={totalCount}
            ownerWaterCount={treeState.ownerWaterCount || 0}
            guestWaterCount={treeState.guestWaterCount || 0}
            streak={treeState.streak || 0}
            isAdminPage={true}
            branchCount={branches.length}
            activeZone={activeZone}
            onOpenBranchesDrawer={() => setIsDrawerOpen(true)}
            onLockGarden={handleLockGarden}
            dbConfigWarning={dbConfigWarning}
          />

          {/* Toast Notification */}
          <AnimatePresence>
            {toast && (
              <motion.div
                key="admin-toast"
                initial={{ opacity: 0, y: -20, x: "-50%" }}
                animate={{ opacity: 1, y: 0, x: "-50%" }}
                exit={{ opacity: 0, y: -20, x: "-50%" }}
                className={`fixed left-1/2 top-24 z-50 flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold shadow-[0_10px_28px_rgba(18,52,86,0.16)] backdrop-blur-md sm:text-sm ${
                  toast.type === "error"
                    ? "border-[#f1bfd0] bg-[#fff5f7]/95 text-[#9e2249]"
                    : "border-[#b7e4c7] bg-[#f4fbf6]/95 text-[#1c6b3a]"
                }`}
              >
                <span>{toast.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 10-Stage 3D Peach Tree, Bình Tưới & Hoa 3D trên sân + Khu Namblee */}
          <PhoenixTreeStage
            totalCount={totalCount}
            branches={branches}
            isAdmin={true}
            isWatering={isWatering}
            celebrateBurst={celebrateBurst}
            disabledWater={isSubmittingWater}
            activeZone={activeZone}
            onChangeZone={setActiveZone}
            onWaterClick={handleOwnerWater}
            onOpenScroll={handleOpenScroll}
          />

          {/* Drawer danh sách toàn bộ lời nhắn & lượt tưới (chỉ có ở /admin) */}
          <BranchesDrawer
            isOpen={isDrawerOpen}
            onClose={() => setIsDrawerOpen(false)}
            branches={branches}
            isAdmin={true}
            onOpenScroll={(branch) => {
              setIsDrawerOpen(false);
              handleOpenScroll(branch);
            }}
            onToggleVisibility={handleToggleVisibility}
            togglingBranchId={togglingBranchId}
          />

          {/* Modal: Read Any Scroll (Public & Locked Secret) on /assets/scroll_open_bg.png */}
          <ScrollModal
            branch={activeScrollBranch}
            onClose={() => setActiveScrollBranch(null)}
            isAdmin={true}
            onToggleVisibility={handleToggleVisibility}
            isTogglingVisibility={Boolean(
              activeScrollBranch && togglingBranchId === activeScrollBranch._id
            )}
          />
        </>
      )}
    </main>
  );
}
