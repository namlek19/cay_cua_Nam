"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import TopHudBar from "@/components/TopHudBar";
import PhoenixTreeStage from "@/components/PhoenixTreeStage";
import GuestSideNoteCard from "@/components/GuestSideNoteCard";
import ScrollModal from "@/components/ScrollModal";
import { getTreeStageInfo } from "@/lib/treeConfig";

function getLocalTodayVN() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
}

let memoryClientId = "";

function safeGetStorage(key) {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Restricted mobile WebView / private mode
  }
}

function safeRemoveStorage(key) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Restricted mobile WebView / private mode
  }
}

function getOrCreateClientId() {
  if (typeof window === "undefined") return "";
  let cid = safeGetStorage("cay_phuong_client_id") || memoryClientId;
  if (!cid) {
    cid = `cid_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
  memoryClientId = cid;
  safeSetStorage("cay_phuong_client_id", cid);
  return cid;
}

export default function HomePage() {
  const [treeState, setTreeState] = useState({
    ownerWaterCount: 0,
    guestWaterCount: 0,
    totalCount: 0,
    streak: 0,
    lastOwnerWaterDate: null,
  });
  const [branches, setBranches] = useState([]);
  const [myTodayWaterCount, setMyTodayWaterCount] = useState(0);
  const [myTodayNote, setMyTodayNote] = useState(null);
  const [dbConfigWarning, setDbConfigWarning] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isWatering, setIsWatering] = useState(false);
  const [waterTapSeq, setWaterTapSeq] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [celebrateBurst, setCelebrateBurst] = useState(0);

  const [isSideNoteOpen, setIsSideNoteOpen] = useState(false);

  const [activeScrollBranch, setActiveScrollBranch] = useState(null);
  const [activeZone, setActiveZone] = useState("tree");
  const [toast, setToast] = useState(null);

  const pendingWaterRef = useRef(0);
  const flushTimerRef = useRef(null);
  const sideCardTimerRef = useRef(null);
  const waterAnimTimerRef = useRef(null);
  const flushingPromiseRef = useRef(null);
  const myTodayNoteRef = useRef(null);
  const myTodayCountRef = useRef(0);

  useEffect(() => {
    myTodayNoteRef.current = myTodayNote;
  }, [myTodayNote]);

  useEffect(() => {
    myTodayCountRef.current = myTodayWaterCount;
  }, [myTodayWaterCount]);

  // Hide side note card gracefully if user walks to Khu Namblee
  useEffect(() => {
    if (activeZone !== "tree") {
      setIsSideNoteOpen(false);
    }
  }, [activeZone]);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const syncTodayWaterCount = useCallback((serverCount, todayStr) => {
    if (typeof window === "undefined") {
      myTodayCountRef.current = serverCount;
      setMyTodayWaterCount(serverCount);
      return;
    }
    const dateKey = todayStr || getLocalTodayVN();
    const storedRaw = safeGetStorage("cay_phuong_today_water");
    let localCount = 0;

    if (storedRaw) {
      try {
        const parsed = JSON.parse(storedRaw);
        if (parsed.dateStr === dateKey) {
          localCount = Number(parsed.count) || 0;
        }
      } catch {
        localCount = 0;
      }
    }

    const synced = Math.min(10, Math.max(Number(serverCount) || 0, localCount));
    myTodayCountRef.current = synced;
    setMyTodayWaterCount(synced);
    safeSetStorage(
      "cay_phuong_today_water",
      JSON.stringify({ dateStr: dateKey, count: synced })
    );
  }, []);

  const fetchTreeData = useCallback(async () => {
    try {
      const clientId = getOrCreateClientId();
      const res = await fetch("/api/tree", {
        headers: { "x-client-id": clientId },
        cache: "no-store",
      });
      const data = await res.json();
      if (data.ok) {
        setTreeState(data.treeState);
        setBranches(data.branches || []);
        setMyTodayNote(data.myTodayNote || null);
        if (data.myTodayNote?.hasNote) {
          safeSetStorage(
            "cay_phuong_note_sent_date",
            data.todayVN || getLocalTodayVN()
          );
        }
        setDbConfigWarning(data.dbConfigWarning || null);
        syncTodayWaterCount(data.myTodayWaterCount || 0, data.todayVN);
      }
    } catch {
      showToast("Không thể kết nối máy chủ, vui lòng thử lại.", "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast, syncTodayWaterCount]);

  useEffect(() => {
    fetchTreeData();
  }, [fetchTreeData]);

  const triggerWaterAnimation = useCallback((prevTotal, nextTotal) => {
    setIsWatering(true);
    setWaterTapSeq((s) => s + 1);

    const prevStage = getTreeStageInfo(prevTotal).stage;
    const nextStage = getTreeStageInfo(nextTotal).stage;

    if (nextStage > prevStage) {
      setCelebrateBurst((c) => c + 1);
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.65 },
        colors: ["#fbbf24", "#f472b6", "#38bdf8", "#4ade80"],
      });
    }

    if (waterAnimTimerRef.current) clearTimeout(waterAnimTimerRef.current);
    waterAnimTimerRef.current = setTimeout(() => {
      setIsWatering(false);
    }, 680);
  }, []);

  // Flush batched watering taps to /api/water cleanly in 1 request
  const flushPendingWater = useCallback(
    async ({ useKeepalive = false } = {}) => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      const countToSend = pendingWaterRef.current;
      if (countToSend <= 0) {
        if (flushingPromiseRef.current) await flushingPromiseRef.current;
        return;
      }
      pendingWaterRef.current = 0;

      const clientId = getOrCreateClientId();
      const savedName = safeGetStorage("cay_phuong_guest_name") || "";
      const savedAnon = safeGetStorage("cay_phuong_guest_anon") === "true";

      const task = (async () => {
        try {
          const res = await fetch("/api/water", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-client-id": clientId,
            },
            keepalive: useKeepalive,
            body: JSON.stringify({
              count: countToSend,
              name: savedAnon ? null : savedName,
              isAnonymous: savedAnon,
              note: "",
              isPublic: true,
            }),
          });
          if (useKeepalive) return;
          const data = await res.json();

          if (!res.ok || !data.ok) {
            if (res.status === 429) {
              syncTodayWaterCount(10, getLocalTodayVN());
            }
            return;
          }

          // Reconcile server state while preserving any extra taps made while in-flight
          const extraInFlight = pendingWaterRef.current;
          setTreeState({
            ...data.treeState,
            guestWaterCount: data.treeState.guestWaterCount + extraInFlight,
            totalCount: data.treeState.totalCount + extraInFlight,
          });
          setBranches(data.branches || []);
          setMyTodayNote(data.myTodayNote || null);
          if (data.dbConfigWarning) setDbConfigWarning(data.dbConfigWarning);
          const todayKey = data.todayVN || getLocalTodayVN();
          syncTodayWaterCount(
            Math.min(10, (data.myTodayWaterCount || 0) + extraInFlight),
            todayKey
          );
        } catch {
          // Restore unsent taps so user doesn't lose them on next tap
          pendingWaterRef.current += countToSend;
        }
      })();

      flushingPromiseRef.current = task;
      await task;
      if (flushingPromiseRef.current === task) {
        flushingPromiseRef.current = null;
      }
    },
    [syncTodayWaterCount]
  );

  // Flush any remaining taps if the visitor leaves or switches away from the page
  useEffect(() => {
    const onHide = () => {
      if (pendingWaterRef.current > 0) {
        flushPendingWater({ useKeepalive: true });
      }
    };
    const onVisChange = () => {
      if (document.visibilityState === "hidden") onHide();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisChange);
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      if (sideCardTimerRef.current) clearTimeout(sideCardTimerRef.current);
      if (waterAnimTimerRef.current) clearTimeout(waterAnimTimerRef.current);
    };
  }, [flushPendingWater]);

  // Optimistic instant 0ms watering + batched background DB sync + non-blocking translucent side card
  const handleWaterButtonClick = () => {
    if (isLoading) return;

    const currentCount = myTodayCountRef.current;
    if (currentCount >= 10) {
      showToast(
        "Hôm nay bạn đã tưới đủ 10 lần, mai quay lại nhé!",
        "warning"
      );
      return;
    }

    const todayKey = getLocalTodayVN();
    const prevTotal =
      (treeState.ownerWaterCount || 0) + (treeState.guestWaterCount || 0);
    const nextTotal = prevTotal + 1;
    const nextMyCount = Math.min(10, currentCount + 1);
    myTodayCountRef.current = nextMyCount;

    // 1. Instant UI & 3D animation (0ms latency!)
    setTreeState((prev) => ({
      ...prev,
      guestWaterCount: (prev.guestWaterCount || 0) + 1,
      totalCount: nextTotal,
    }));
    syncTodayWaterCount(nextMyCount, todayKey);
    triggerWaterAnimation(prevTotal, nextTotal);

    // Optimistically update existing today's flower count right away
    setBranches((prev) =>
      prev.map((b) =>
        b.isMineToday
          ? { ...b, waterCountOnBranch: nextMyCount }
          : b
      )
    );

    // 2. Batch DB sync (flush immediately at 10, otherwise 850ms after last tap)
    pendingWaterRef.current += 1;
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    if (nextMyCount >= 10) {
      flushPendingWater();
    } else {
      flushTimerRef.current = setTimeout(() => {
        flushPendingWater();
      }, 850);
    }

    // 3. Gently invite name/note via translucent side card AFTER pausing (never interrupts tap rhythm!)
    const alreadyNotedLocal =
      safeGetStorage("cay_phuong_note_sent_date") === todayKey;
    const alreadyAskedLocal =
      safeGetStorage("cay_phuong_asked_once_date") === todayKey;

    if (
      !myTodayNoteRef.current?.hasNote &&
      !alreadyNotedLocal &&
      !alreadyAskedLocal
    ) {
      if (sideCardTimerRef.current) clearTimeout(sideCardTimerRef.current);
      const delayMs = nextMyCount >= 10 ? 700 : 2100;
      sideCardTimerRef.current = setTimeout(() => {
        safeSetStorage("cay_phuong_asked_once_date", todayKey);
        setIsSideNoteOpen(true);
      }, delayMs);
    }
  };

  // Khi người dùng bấm vào bông hoa phát sáng của mình để thêm/đổi tên hoặc lời nhắn
  const handleClickMyBranch = () => {
    setIsSideNoteOpen(true);
  };

  const handleSaveNote = async ({ name, isAnonymous, note, isPublic }) => {
    setIsSubmitting(true);
    // Ensure pending optimistic water taps are persisted before PUT updates the branch
    await flushPendingWater();
    const clientId = getOrCreateClientId();
    try {
      const res = await fetch("/api/water", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": clientId,
        },
        body: JSON.stringify({
          name,
          isAnonymous,
          note,
          isPublic,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        showToast(data.error || "Không thể lưu thay đổi.", "error");
        return false;
      }

      setBranches(data.branches || []);
      setMyTodayNote(data.myTodayNote || null);
      if (note && note.trim() !== "") {
        safeSetStorage("cay_phuong_note_sent_date", getLocalTodayVN());
      } else {
        safeRemoveStorage("cay_phuong_note_sent_date");
      }
      showToast(
        data.message || "Đã lưu trên bông hoa của bạn.",
        "success"
      );
      return true;
    } catch {
      showToast("Lỗi kết nối khi lưu thay đổi.", "error");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteNote = async () => {
    setIsSubmitting(true);
    const clientId = getOrCreateClientId();
    try {
      const res = await fetch("/api/water", {
        method: "DELETE",
        headers: { "x-client-id": clientId },
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        showToast(data.error || "Không thể xóa lời nhắn.", "error");
        return false;
      }

      setBranches(data.branches || []);
      setMyTodayNote(data.myTodayNote || null);
      if (typeof window !== "undefined") {
        localStorage.removeItem("cay_phuong_note_sent_date");
      }
      showToast("Đã xóa lời nhắn của bạn.", "success");
      return true;
    } catch {
      showToast("Lỗi kết nối khi xóa lời nhắn.", "error");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenScroll = (branch) => {
    if (!branch) return;
    if (branch.isPublic === false && !branch.isMineToday) return;
    setActiveScrollBranch(branch);
  };

  const totalCount =
    (treeState.ownerWaterCount || 0) + (treeState.guestWaterCount || 0);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden select-none">
      {/* Top HUD Bar */}
      <TopHudBar
        totalCount={totalCount}
        ownerWaterCount={treeState.ownerWaterCount || 0}
        guestWaterCount={treeState.guestWaterCount || 0}
        streak={treeState.streak || 0}
        isAdminPage={false}
        activeZone={activeZone}
        dbConfigWarning={dbConfigWarning}
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="toast-banner"
            initial={{ opacity: 0, y: -20, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: -20, x: "-50%" }}
            className={`fixed left-1/2 top-24 z-50 flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold shadow-[0_10px_28px_rgba(18,52,86,0.16)] backdrop-blur-md sm:text-sm ${
              toast.type === "warning" || toast.type === "error"
                ? "border-[#f1bfd0] bg-[#fff5f7]/95 text-[#9e2249]"
                : "border-[#b7e4c7] bg-[#f4fbf6]/95 text-[#1c6b3a]"
            }`}
          >
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Centerpiece: 10-Stage 3D Peach Tree, Bình Tưới & Hoa 3D trên sân + Khu Namblee */}
      <PhoenixTreeStage
        totalCount={totalCount}
        branches={branches}
        isAdmin={false}
        isWatering={isWatering}
        celebrateBurst={celebrateBurst}
        disabledWater={isLoading}
        myTodayWaterCount={myTodayWaterCount}
        waterTapSeq={waterTapSeq}
        activeZone={activeZone}
        onChangeZone={setActiveZone}
        onWaterClick={handleWaterButtonClick}
        onOpenScroll={handleOpenScroll}
        onClickMyBranch={handleClickMyBranch}
      />

      {/* Thẻ trong suốt ghi tên & lời nhắn nổi nhẹ bên cạnh cây (không che màn hình, vẫn tưới tiếp mượt mà) */}
      <GuestSideNoteCard
        isOpen={isSideNoteOpen && activeZone === "tree"}
        existingData={myTodayNote}
        onClose={() => setIsSideNoteOpen(false)}
        onSave={handleSaveNote}
        isSubmitting={isSubmitting}
      />

      {/* Modal: Read Scroll Note on /assets/scroll_open_bg.png */}
      <ScrollModal
        branch={activeScrollBranch}
        onClose={() => setActiveScrollBranch(null)}
      />
    </main>
  );
}
