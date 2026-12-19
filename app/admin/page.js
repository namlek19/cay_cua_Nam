"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  KeyRound,
  ArrowLeft,
  Delete,
} from "lucide-react";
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
            setPinError(
              data.error || "Mã PIN 6 số không chính xác! Vui lòng thử lại."
            );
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

  const handleDigitPress = (digit) => {
    if (pinInput.length >= 6) return;
    const nextPin = `${pinInput}${digit}`;
    setPinInput(nextPin);
    setPinError("");
    if (nextPin.length === 6) {
      verifyAdminPin(nextPin, false);
    }
  };

  const handleBackspace = () => {
    setPinInput((prev) => prev.slice(0, -1));
    setPinError("");
  };

  const handlePinFormSubmit = (e) => {
    e.preventDefault();
    verifyAdminPin(pinInput, false);
  };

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
      {/* PIN Lock Screen Overlay when not unlocked */}
      <AnimatePresence>
        {!isUnlocked && (
          <motion.div
            key="admin-pin-lock"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-[#0e2236]/45 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-[calc(1rem+env(safe-area-inset-top,0px))] backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.96, y: 12, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.96, y: 10, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-[#dfd1bc] bg-[#fbf6ec] p-6 text-[#35271f] shadow-[0_24px_60px_rgba(10,18,28,0.34)]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-1.5 rounded-[20px] border border-[#bca587]/35"
              />
              <img
                src="/assets/modal_peach_sprig.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute -bottom-2 -right-2 h-24 w-24 select-none object-contain opacity-25"
              />

              <div className="relative z-10 mb-5 flex flex-col items-center text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#e6bcc9] bg-[#faedf1] text-[#c95477]">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h1 className="text-lg font-bold text-[#35271f] sm:text-xl">
                  Khu Vườn Của Nam
                </h1>
                <p className="mt-1 text-xs text-[#746256]">
                  Nhập PIN 6 số để mở khu vườn.
                </p>
              </div>

              <form onSubmit={handlePinFormSubmit} className="relative z-10 space-y-4">
                <div className="flex justify-center gap-2.5">
                  {[0, 1, 2, 3, 4, 5].map((idx) => {
                    const filled = idx < pinInput.length;
                    return (
                      <div
                        key={idx}
                        className={`flex h-10 w-10 items-center justify-center rounded-2xl border text-lg font-bold transition ${
                          filled
                            ? "border-[#e6bcc9] bg-[#faedf1] text-[#c95477]"
                            : "border-[#dfd1bc] bg-[#f4ede0] text-[#9a887a]"
                        }`}
                      >
                        {filled ? "•" : ""}
                      </div>
                    );
                  })}
                </div>

                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setPinInput(clean);
                    setPinError("");
                    if (clean.length === 6) {
                      verifyAdminPin(clean, false);
                    }
                  }}
                  placeholder="Nhập 6 số PIN"
                  className="w-full rounded-2xl border border-[#dfd1bc] bg-[#f4ede0] px-3.5 py-2.5 text-center text-xs text-[#35271f] placeholder-[#9a887a] outline-none transition focus:border-[#c95477] focus:bg-[#fffdf8]"
                />

                {pinError && (
                  <p className="rounded-xl border border-[#e6bcc9] bg-[#faedf1] px-3 py-2 text-center text-xs font-semibold text-[#9e3556]">
                    {pinError}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleDigitPress(num)}
                      className="h-11 rounded-2xl border border-[#dfd1bc] bg-[#f4ede0] text-base font-bold text-[#35271f] transition hover:bg-[#ebe1cf] active:scale-95"
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setPinInput("");
                      setPinError("");
                    }}
                    className="h-11 rounded-2xl border border-[#dfd1bc] bg-[#f4ede0] text-xs font-semibold text-[#746256] transition hover:bg-[#ebe1cf] active:scale-95"
                  >
                    Xóa hết
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDigitPress(0)}
                    className="h-11 rounded-2xl border border-[#dfd1bc] bg-[#f4ede0] text-base font-bold text-[#35271f] transition hover:bg-[#ebe1cf] active:scale-95"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label="Xóa 1 số"
                    className="flex h-11 items-center justify-center rounded-2xl border border-[#dfd1bc] bg-[#f4ede0] text-[#746256] transition hover:bg-[#ebe1cf] active:scale-95"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isVerifying || pinInput.length !== 6}
                  className="w-full rounded-2xl bg-[#c95477] py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(185,68,102,0.25)] transition hover:bg-[#b34264] active:scale-[0.98] disabled:opacity-50"
                >
                  {isVerifying ? "Đang kiểm tra..." : "Mở khóa"}
                </button>
              </form>

              <div className="relative z-10 mt-4 flex items-center justify-center border-t border-[#dfd1bc]/70 pt-3">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#746256] transition hover:text-[#c95477]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Về trang khách
                </Link>
              </div>
            </motion.div>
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
