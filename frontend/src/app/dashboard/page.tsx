"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  api,
  ApiUser,
  LanguageItem,
  StudentJourneyResponse,
  ReferralStatsResponse,
  BACKEND_BASE_URL,
} from "@/lib/api";
import { SubscriptionPaywall } from "@/components/SubscriptionPaywall";
import { ReferAndEarnView } from "@/components/ReferAndEarnView";
import {
  School,
  BookOpen,
  Phone,
  Mail,
  MapPin,
  LogOut,
  Gamepad2,
  Play,
  CheckCircle2,
  Lock,
  X,
  Maximize2,
  RefreshCw,
  Edit3,
  Check,
  AlertCircle,
  Loader2,
  Zap,
  Crown,
  Gift,
  Sparkles,
  Copy,
  IndianRupee,
  LifeBuoy,
  Globe,
} from "lucide-react";

function buildActivityIframeUrl(
  rawPlayUrl: string | null | undefined,
  params: {
    checkpoint: number;
    demoLimit: number;
    isSubscribed: boolean;
    lang?: string | null;
    isPreview?: boolean;
  }
): string | null {
  if (!rawPlayUrl) return null;
  const base = rawPlayUrl.startsWith("http://") || rawPlayUrl.startsWith("https://")
    ? rawPlayUrl
    : `${BACKEND_BASE_URL}${rawPlayUrl}`;
  const sep = base.includes("?") ? "&" : "?";
  const qs = new URLSearchParams({
    isSubscribed: params.isSubscribed ? "1" : "0",
    checkpoint: String(params.checkpoint),
    demoLimit: String(params.demoLimit),
  });
  if (params.lang) qs.set("lang", params.lang);
  if (params.isPreview) qs.set("preview", "1");
  return `${base}${sep}${qs.toString()}`;
}

function getSafeOrigin(url: string | null): string | null {
  if (!url || typeof window === "undefined") return null;
  try {
    return new URL(url, window.location.origin).origin;
  } catch {
    return null;
  }
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Journey state
  const [journeyData, setJourneyData] = useState<StudentJourneyResponse | null>(null);
  const [loadingJourney, setLoadingJourney] = useState(true);
  const [isPlayingGame, setIsPlayingGame] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [showReferAndEarn, setShowReferAndEarn] = useState(false);
  const [referralStats, setReferralStats] = useState<ReferralStatsResponse | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedLangCode, setSelectedLangCode] = useState<string>("");
  const [platformLanguages, setPlatformLanguages] = useState<LanguageItem[]>([]);
  const [switchingLang, setSwitchingLang] = useState(false);
  const activeOriginRef = useRef<string | null>(null);

  // Profile Update Modal State
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({
    fullName: "",
    mobileNumber: "",
    schoolName: "",
    city: "",
    state: "",
  });

  const loadJourney = useCallback(async (langOverride?: string) => {
    setLoadingJourney(true);
    try {
      const res = await api.getMyJourney(langOverride);
      if (res.success && res.data) {
        setJourneyData(res.data);
        const activeCode =
          res.data.activity?.selectedLanguage?.languageCode ||
          res.data.progress?.preferredLanguage ||
          "";
        if (activeCode) setSelectedLangCode(activeCode);
      }
    } catch (err) {
      console.error("Failed to load journey:", err);
    } finally {
      setLoadingJourney(false);
    }
  }, []);

  useEffect(() => {
    async function loadUser() {
      const res = await api.getMe();
      if (!res.success || !res.data?.user) {
        router.push("/login");
        return;
      }
      if (res.data.user.role === "ADMIN") {
        router.push("/admin");
        return;
      }
      if (res.data.user.role === "SALES") {
        router.push("/sales");
        return;
      }
      setUser(res.data.user);
      if (res.data.user.preferredLanguage) {
        setSelectedLangCode(res.data.user.preferredLanguage);
      }
      setLoading(false);
      loadJourney(res.data.user.preferredLanguage);
      api.getActiveLanguages().then((r) => {
        if (r.success && r.data?.languages) {
          setPlatformLanguages(r.data.languages);
        }
      });
      api.getMyReferralStats().then((r) => {
        if (r.success && r.data) setReferralStats(r.data);
      });
    }
    loadUser();
  }, [router, loadJourney]);

  // Handle postMessage events sent from the sandboxed game iframe
  useEffect(() => {
    let advancing = false;
    async function handleMessage(event: MessageEvent) {
      // Security: Accept messages from our backend, same origin, or active external activity origin
      const allowedOrigins = [BACKEND_BASE_URL, window.location.origin];
      if (activeOriginRef.current && !allowedOrigins.includes(activeOriginRef.current)) {
        allowedOrigins.push(activeOriginRef.current);
      }
      if (!allowedOrigins.includes(event.origin)) {
        return;
      }

      if (
        !advancing &&
        event.data &&
        event.data.type === "EDUCATION_GAME_CHECKPOINT_COMPLETED" &&
        event.data.completedCheckpoint
      ) {
        advancing = true;
        const { completedCheckpoint, nextCheckpoint, stateData } = event.data;

        try {
          const res = await api.advanceCheckpoint(completedCheckpoint, nextCheckpoint, stateData);
          if (res.success && res.data?.progress) {
            const updatedProg = res.data.progress;
            const subReq = !!res.data.subscriptionRequired;

            // Update local state
            setJourneyData((prev) => {
              if (!prev || !prev.progress) return prev;
              return {
                ...prev,
                progress: {
                  ...prev.progress,
                  currentCheckpoint: updatedProg.currentCheckpoint,
                  maxCompletedCheckpoint: updatedProg.maxCompletedCheckpoint,
                  isCompleted: updatedProg.isCompleted,
                  journeyState: updatedProg.journeyState,
                },
                monetization: prev.monetization
                  ? {
                      ...prev.monetization,
                      isDemoCompleted: !!res.data?.demoCompleted,
                      subscriptionRequired: subReq,
                    }
                  : prev.monetization,
              };
            });

            if (subReq) {
              setToastMessage("🌟 Demo Activity Completed! Unlocking Subscription Plans...");
              setTimeout(() => {
                setToastMessage(null);
                setIsPlayingGame(false);
                setShowPaywall(true);
              }, 1400);
            } else {
              setToastMessage(`🎉 Stage ${completedCheckpoint} Completed! Resumed progress saved.`);
              setTimeout(() => setToastMessage(null), 4000);
            }
          }
        } catch (err) {
          console.error("Failed to advance checkpoint:", err);
        } finally {
          advancing = false;
        }
      } else if (event.data && event.data.type === "EDUCATION_GAME_SAVE_STATE") {
        // SCORM / WebObject save state (lastVisitedUrl, lessonLocation, suspendData, optional checkpoint)
        try {
          const res = await api.saveScormState({
            lastVisitedUrl: event.data.lastVisitedUrl,
            lessonLocation: event.data.lessonLocation,
            suspendData: event.data.suspendData,
            preferredLanguage: event.data.preferredLanguage,
            score: event.data.score,
            completedCheckpoint: event.data.completedCheckpoint,
            nextCheckpoint: event.data.nextCheckpoint,
            stateData: event.data.stateData,
          });
          if (res.success && res.data?.progress) {
            const updatedProg = res.data.progress;
            const subReq = !!res.data.subscriptionRequired;
            setJourneyData((prev) => {
              if (!prev || !prev.progress) return prev;
              return {
                ...prev,
                progress: {
                  ...prev.progress,
                  currentCheckpoint: updatedProg.currentCheckpoint,
                  maxCompletedCheckpoint: updatedProg.maxCompletedCheckpoint,
                  isCompleted: updatedProg.isCompleted,
                  lastVisitedUrl: updatedProg.lastVisitedUrl,
                  lessonLocation: updatedProg.lessonLocation,
                  suspendData: updatedProg.suspendData,
                  journeyState: updatedProg.journeyState,
                },
                monetization: prev.monetization
                  ? {
                      ...prev.monetization,
                      isDemoCompleted: !!res.data?.demoCompleted,
                      subscriptionRequired: subReq,
                    }
                  : prev.monetization,
              };
            });
            if (subReq) {
              setToastMessage("🌟 Demo Activity Completed! Unlocking Subscription Plans...");
              setTimeout(() => {
                setToastMessage(null);
                setIsPlayingGame(false);
                setShowPaywall(true);
              }, 1400);
            }
          }
        } catch (err) {
          console.error("Failed to save SCORM state:", err);
        }
      } else if (event.data && event.data.type === "EDUCATION_GAME_GET_STATE") {
        const sourceWin = event.source as Window | null;
        if (sourceWin) {
          sourceWin.postMessage(
            {
              type: "EDUCATION_GAME_STATE_RESPONSE",
              data: {
                isSubscribed: Boolean(journeyData?.monetization?.hasActiveSubscription),
                lang:
                  selectedLangCode ||
                  user?.preferredLanguage ||
                  journeyData?.activity?.selectedLanguage?.languageCode ||
                  "en",
                languageName:
                  journeyData?.activity?.selectedLanguage?.languageName ||
                  platformLanguages.find(
                    (l) =>
                      l.code ===
                      (selectedLangCode ||
                        user?.preferredLanguage ||
                        journeyData?.activity?.selectedLanguage?.languageCode ||
                        "en")
                  )?.name ||
                  "English",
                availableLanguages: (journeyData?.activity?.languages || []).map((l) => ({
                  code: l.languageCode,
                  name: l.languageName,
                })),
                demoLimit: journeyData?.activity?.demoCheckpoints ?? 1,
                totalCheckpoints: journeyData?.activity?.totalCheckpoints || 3,
                currentCheckpoint: journeyData?.progress?.currentCheckpoint || 1,
                maxCompletedCheckpoint: journeyData?.progress?.maxCompletedCheckpoint || 0,
                lastVisitedUrl: journeyData?.progress?.lastVisitedUrl || null,
                lessonLocation: journeyData?.progress?.lessonLocation || null,
                suspendData: journeyData?.progress?.suspendData || null,
                journeyState: journeyData?.progress?.journeyState || null,
                apiBase: `${BACKEND_BASE_URL}/api/v1`,
                activityToken: journeyData?.activityToken || null,
              },
            },
            event.origin === "null" ? "*" : event.origin
          );
        }
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [journeyData, selectedLangCode]);

  // =========================================================================
  // SCORM 1.2 & 2004 ADAPTER (Same-origin Articulate Storyline Auto-Sync)
  // =========================================================================
  useEffect(() => {
    if (!isPlayingGame || !journeyData?.hasPackage) return;

    const cmiCache: Record<string, string> = {
      "cmi.core.student_id": String(user?.id || ""),
      "cmi.core.student_name": user?.fullName || "Student",
      "cmi.core.lesson_location":
        journeyData.progress?.lessonLocation || journeyData.progress?.lastVisitedUrl || "",
      "cmi.suspend_data": journeyData.progress?.suspendData || "",
      "cmi.core.lesson_status": journeyData.progress?.isCompleted ? "completed" : "incomplete",
      "cmi.comments_from_lms": JSON.stringify({
        isSubscribed: Boolean(journeyData.monetization?.hasActiveSubscription),
        lang: journeyData.activity?.selectedLanguage?.languageCode || "en",
        demoLimit: journeyData.activity?.demoCheckpoints ?? 1,
        checkpoint: journeyData.progress?.currentCheckpoint || 1,
        lastVisitedUrl: journeyData.progress?.lastVisitedUrl || null,
      }),
    };

    const commitToServer = () => {
      const lessonStatus = cmiCache["cmi.core.lesson_status"] || cmiCache["cmi.completion_status"];
      const completed =
        lessonStatus === "completed" || lessonStatus === "passed"
          ? journeyData.progress?.currentCheckpoint || 1
          : undefined;
      api.saveScormState({
        lessonLocation: cmiCache["cmi.core.lesson_location"] || cmiCache["cmi.location"] || null,
        lastVisitedUrl: cmiCache["cmi.core.lesson_location"] || cmiCache["cmi.location"] || null,
        suspendData: cmiCache["cmi.suspend_data"] || null,
        ...(completed ? { completedCheckpoint: completed, nextCheckpoint: completed + 1 } : {}),
      });
    };

    const win = window as unknown as Record<string, any>;
    win.API = {
      LMSInitialize: () => "true",
      LMSFinish: () => {
        commitToServer();
        return "true";
      },
      LMSGetValue: (k: string) => cmiCache[k] ?? "",
      LMSSetValue: (k: string, v: string) => {
        cmiCache[k] = String(v ?? "");
        return "true";
      },
      LMSCommit: () => {
        commitToServer();
        return "true";
      },
      LMSGetLastError: () => "0",
      LMSGetErrorString: () => "No error",
      LMSGetDiagnostic: () => "",
    };

    win.API_1484_11 = {
      Initialize: () => "true",
      Terminate: () => {
        commitToServer();
        return "true";
      },
      GetValue: (k: string) => cmiCache[k] ?? "",
      SetValue: (k: string, v: string) => {
        cmiCache[k] = String(v ?? "");
        return "true";
      },
      Commit: () => {
        commitToServer();
        return "true";
      },
      GetLastError: () => "0",
      GetErrorString: () => "No error",
      GetDiagnostic: () => "",
    };

    return () => {
      delete win.API;
      delete win.API_1484_11;
    };
  }, [isPlayingGame, journeyData, user]);

  // =========================================================================
  // BROWSER RESTRICTION ENGINE (Point 3: Lock browser back & navigation controls)
  // =========================================================================
  useEffect(() => {
    if (!isPlayingGame) return;

    // 1. Push a dummy state so browser history has a forward position to trap
    window.history.pushState({ inGame: true }, "", window.location.href);

    // 2. Intercept browser native Back button (PopState event)
    const handlePopState = () => {
      // Re-push history state forward immediately to neutralize the Back action
      window.history.pushState({ inGame: true }, "", window.location.href);
      setToastMessage("⚠️ Browser Back is disabled during the game! Use the 'Exit' button above to return.");
      setTimeout(() => setToastMessage(null), 4000);
    };

    // 3. Intercept accidental page refresh or tab close
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Your game is currently in progress. Please use the 'Exit' button to leave safely.";
      return e.returnValue;
    };

    // 4. Intercept keyboard back navigation shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      // Block Backspace outside text input fields
      if (e.key === "Backspace" && !isInput) {
        e.preventDefault();
        return;
      }

      // Block Alt + ArrowLeft (Windows/Linux back) or Cmd + ArrowLeft / Cmd + [ (Mac back)
      if (
        (e.altKey && e.key === "ArrowLeft") ||
        (e.metaKey && (e.key === "ArrowLeft" || e.key === "["))
      ) {
        e.preventDefault();
        setToastMessage("⚠️ Browser Back shortcut is disabled during the game! Use the 'Exit' button.");
        setTimeout(() => setToastMessage(null), 3500);
      }
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isPlayingGame]);

  const handleExitGame = useCallback(() => {
    setIsPlayingGame(false);
    loadJourney();
  }, [loadJourney]);

  async function handleLogout() {
    await api.logout();
    window.location.href = "/login";
  }

  function handleOpenProfileModal() {
    if (!user) return;
    setProfileForm({
      fullName: user.fullName || "",
      mobileNumber: user.mobileNumber || "",
      schoolName: user.schoolName || "",
      city: user.city || "",
      state: user.state || "",
    });
    setProfileError(null);
    setShowProfileModal(true);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileError(null);

    try {
      if (!profileForm.fullName.trim()) {
        throw new Error("Full name is required");
      }

      const payload: {
        fullName?: string;
        mobileNumber?: string;
        schoolName?: string;
        city?: string;
        state?: string;
      } = {
        fullName: profileForm.fullName.trim(),
        mobileNumber: profileForm.mobileNumber.trim() || undefined,
        schoolName: profileForm.schoolName.trim() || undefined,
        city: profileForm.city.trim() || undefined,
        state: profileForm.state.trim() || undefined,
      };

      const res = await api.updateMyProfile(payload);
      if (res.success && res.data?.user) {
        setUser(res.data.user);
        setShowProfileModal(false);
        setToastMessage("🎉 Profile updated successfully!");
        setTimeout(() => setToastMessage(null), 4000);
      } else {
        throw new Error(res.error?.message || res.message || "Failed to update profile");
      }
    } catch (err: any) {
      setProfileError(err.message || "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900/10 backdrop-blur-md text-slate-700">
        <div className="flex items-center gap-3 bg-white/90 px-6 py-4 rounded-2xl shadow-xl border border-white/60">
          <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-semibold">Loading Education Game Portal...</span>
        </div>
      </div>
    );
  }

  const currentCp = journeyData?.progress?.currentCheckpoint || 1;
  const maxCp = journeyData?.progress?.maxCompletedCheckpoint || 0;
  const totalCp = journeyData?.activity?.totalCheckpoints || 3;
  const demoCp = journeyData?.activity?.demoCheckpoints ?? 1;
  const hasActiveSubscription = journeyData?.monetization?.hasActiveSubscription ?? false;
  const isDemoCompleted = journeyData?.monetization?.isDemoCompleted ?? (maxCp >= demoCp);
  const subscriptionRequired =
    journeyData?.monetization?.subscriptionRequired ?? (!hasActiveSubscription && isDemoCompleted);

  const availableLanguages =
    journeyData?.activity?.languages && journeyData.activity.languages.length > 0
      ? journeyData.activity.languages
      : platformLanguages.map((l, idx) => ({
          languageCode: l.code,
          languageName: l.name,
          isDefault: idx === 0,
          hasDemo: false,
          hasFull: false,
          playUrl: null,
        }));
  const activeLangCode =
    selectedLangCode ||
    user?.preferredLanguage ||
    journeyData?.activity?.selectedLanguage?.languageCode ||
    availableLanguages[0]?.languageCode ||
    "en";
  const activeLangOption =
    availableLanguages.find((l) => l.languageCode === activeLangCode) || availableLanguages[0];
  const rawPlayUrl = activeLangOption?.playUrl ?? journeyData?.activity?.playUrl ?? null;

  const iframeSrcUrl = buildActivityIframeUrl(rawPlayUrl, {
    checkpoint: currentCp,
    demoLimit: demoCp,
    isSubscribed: hasActiveSubscription,
    lang: activeLangCode,
    isPreview: true,
  });
  const playerIframeSrcUrl = buildActivityIframeUrl(rawPlayUrl, {
    checkpoint: currentCp,
    demoLimit: demoCp,
    isSubscribed: hasActiveSubscription,
    lang: activeLangCode,
  });
  activeOriginRef.current = getSafeOrigin(playerIframeSrcUrl);

  async function handleLanguageSwitch(code: string) {
    if (!code || code === activeLangCode) return;
    setSwitchingLang(true);
    setSelectedLangCode(code);
    const res = await api.setStudentActivityLanguage(code);
    setUser((prev) => (prev ? { ...prev, preferredLanguage: code } : prev));
    await loadJourney(code);
    setSwitchingLang(false);
    const langLabel =
      res.data?.languageName ||
      availableLanguages.find((l) => l.languageCode === code)?.languageName ||
      code.toUpperCase();
    setToastMessage(`Language changed to ${langLabel}`);
    setTimeout(() => setToastMessage(null), 2200);
  }

  const progressPercent = Math.min(100, Math.round((maxCp / totalCp) * 100));
  const displayClass = user?.classGrade
    ? user.classGrade.toLowerCase().startsWith("class")
      ? user.classGrade
      : `Class ${user.classGrade}`
    : "Class 1";

  async function handleStartGame() {
    const trackRes = await api.getTrackingStatus();
    if (trackRes.success && trackRes.data?.activity) {
      if (
        !trackRes.data.activity.canProceed ||
        trackRes.data.activity.lockReason === "SUBSCRIPTION_REQUIRED"
      ) {
        setShowPaywall(true);
        return;
      }
    } else if (subscriptionRequired) {
      setShowPaywall(true);
      return;
    }

    if (!iframeSrcUrl) {
      if (!hasActiveSubscription) {
        setShowPaywall(true);
      } else {
        setToastMessage("Activity link for this language is being updated.");
        setTimeout(() => setToastMessage(null), 3500);
      }
      return;
    }

    api.trackEvent(
      hasActiveSubscription ? "PREMIUM_STAGE_STARTED" : "DEMO_STARTED",
      journeyData?.class?.id || null,
      { checkpoint: currentCp, language: activeLangCode }
    );
    setIsPlayingGame(true);
  }

  function handleCopyReferralCode() {
    if (!user?.referralCode) return;
    navigator.clipboard.writeText(user.referralCode);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  }

  return (
    <div className="min-h-screen bg-[url('/dashboard-campus-bg.jpg')] bg-cover bg-center bg-fixed text-slate-900 pb-20 relative">
      {/* Soft ambient overlay to ensure maximum readability while keeping the cartoon school campus scenic */}
      <div className="fixed inset-0 bg-slate-900/15 backdrop-blur-[1.5px] pointer-events-none -z-10" />

      {/* Top Frosted Glass Navigation Bar */}
      <header className="border-b border-white/50 bg-white/75 backdrop-blur-xl sticky top-0 z-30 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/30">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 tracking-tight text-base block leading-tight">
                Education Game
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Student Learning Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/helpdesk"
              className="px-3 py-2 rounded-2xl bg-white/80 hover:bg-white text-indigo-700 hover:text-indigo-800 text-xs font-bold border border-white/80 shadow-xs flex items-center gap-1.5 transition-all"
              title="Contact Admin Helpdesk"
            >
              <LifeBuoy className="w-4 h-4 text-indigo-600" />
              <span className="hidden sm:inline">Helpdesk</span>
            </Link>
            <div className="text-right hidden sm:block">
              <p className="text-xs font-bold text-slate-900">{user?.fullName}</p>
              <p className="text-[11px] text-indigo-600 font-semibold">{user?.classGrade || "1"}</p>
            </div>
            <button
              onClick={handleLogout}
              className="p-2.5 rounded-2xl bg-white/80 hover:bg-white text-slate-700 hover:text-rose-600 transition-all cursor-pointer border border-white/80 shadow-xs"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Glassmorphic Dashboard Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Toast Alert */}
        {toastMessage && (
          <div className="mb-6 p-4 rounded-2xl bg-emerald-500/95 backdrop-blur-md border border-emerald-400 text-white text-xs font-bold flex items-center justify-between shadow-xl animate-bounce">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-white" />
              <span>{toastMessage}</span>
            </div>
            <button onClick={() => setToastMessage(null)} className="text-emerald-100 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Big Frosted Glass Shell Container matching the user's reference mockup */}
        <div className="rounded-[32px] sm:rounded-[38px] bg-white/85 backdrop-blur-2xl border border-white/80 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.3)] p-5 sm:p-7 md:p-8 space-y-7">
          {/* ============================================================== */}
          {/* 1. TOP CARD: AVATAR, PROFILE INFO, PROGRESS & UPDATE (COMPACT) */}
          {/* ============================================================== */}
          <div className="bg-white/90 backdrop-blur-xl border border-white/80 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm relative overflow-hidden">
            {/* Top row: Avatar + Profile Info on Left, Update Profile Button on Right */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {/* Compact Circular Static Avatar using default_profile.jpeg */}
                <div className="relative shrink-0 flex items-center justify-center">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-tr from-sky-400 via-indigo-500 to-pink-500 p-[2.5px] shadow-md shadow-indigo-500/20">
                    <div className="w-full h-full rounded-full bg-white p-0.5 overflow-hidden">
                      <img
                        src="/default_profile.jpeg"
                        alt={user?.fullName || "Student Profile"}
                        className="w-full h-full rounded-full object-cover select-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Student Profile Info */}
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate leading-tight">
                    {user?.fullName || "Student"}
                  </h1>

                  {/* Profile Meta Info Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 mt-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-indigo-50 border border-indigo-200/80 rounded-lg font-bold text-indigo-900 text-[11px] shadow-xs">
                      <BookOpen className="w-3 h-3 text-indigo-600" />
                      <span>{displayClass}</span>
                    </span>

                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white/95 border border-slate-200/90 rounded-lg font-medium text-slate-700 text-[11px] shadow-xs">
                      <Mail className="w-3 h-3 text-blue-600" />
                      <span className="truncate max-w-[200px]">{user?.email}</span>
                    </span>

                    {user?.schoolName && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white/95 border border-slate-200/90 rounded-lg font-medium text-slate-700 text-[11px] shadow-xs">
                        <School className="w-3 h-3 text-purple-600" />
                        <span className="truncate max-w-[180px]">{user.schoolName}</span>
                      </span>
                    )}

                    {user?.mobileNumber && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white/95 border border-slate-200/90 rounded-lg font-medium text-slate-700 text-[11px] shadow-xs">
                        <Phone className="w-3 h-3 text-emerald-600" />
                        <span>{user.mobileNumber}</span>
                      </span>
                    )}

                    {(user?.city || user?.state) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white/95 border border-slate-200/90 rounded-lg font-medium text-slate-700 text-[11px] shadow-xs">
                        <MapPin className="w-3 h-3 text-rose-500" />
                        <span>{[user.city, user.state].filter(Boolean).join(", ")}</span>
                      </span>
                    )}

                    {hasActiveSubscription ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-50 border border-emerald-200 rounded-lg font-bold text-emerald-700 text-[11px] shadow-xs">
                        <Crown className="w-3 h-3 text-emerald-600" />
                        <span>Premium Active</span>
                      </span>
                    ) : (
                      <button
                        onClick={() => setShowPaywall(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg font-bold text-amber-800 text-[11px] shadow-xs cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3 h-3 text-amber-600" />
                        <span>{isDemoCompleted ? "Upgrade to Unlock" : "Free Demo"}</span>
                      </button>
                    )}

                    {user?.referralCode && (
                      <button
                        onClick={() => setShowReferAndEarn(true)}
                        title="Open Refer & Earn to invite friends and track referrals!"
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg font-bold text-purple-800 text-[11px] shadow-xs cursor-pointer transition-colors"
                      >
                        <Gift className="w-3 h-3 text-purple-600" />
                        <span>
                          Referred: {referralStats?.totalInvited ?? 0}/
                          {referralStats?.settings.maxReferralsPerStudent ?? 5}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Side: Language Selector + Refer & Earn Widget + Update Profile Button */}
              <div className="shrink-0 flex flex-wrap items-center gap-2.5">
                {availableLanguages.length > 0 && (
                  <label
                    className="px-3 py-2 bg-white hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-300 rounded-xl shadow-xs flex items-center gap-2 transition-colors"
                    title="Change Default Activity Language"
                  >
                    <Globe className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div className="leading-tight">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Language
                      </span>
                      <select
                        value={activeLangCode}
                        disabled={switchingLang}
                        onChange={(e) => handleLanguageSwitch(e.target.value)}
                        className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer pr-1"
                        aria-label="Change preferred language"
                      >
                        {availableLanguages.map((lang) => (
                          <option key={lang.languageCode} value={lang.languageCode}>
                            {lang.languageName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>
                )}

                {referralStats?.settings?.isEnabled !== false && (
                  <button
                    onClick={() => setShowReferAndEarn(true)}
                    className="px-3.5 py-2 bg-white hover:bg-emerald-50/60 border border-slate-200 hover:border-emerald-300 rounded-2xl transition-all shadow-xs flex items-center gap-2.5 cursor-pointer group"
                    title="Invite friends & earn rewards!"
                  >
                    <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <IndianRupee className="w-4 h-4 font-bold" />
                    </div>
                    <div className="text-left leading-tight">
                      <span className="block text-[11px] font-semibold text-slate-600">
                        Refer and Earn
                      </span>
                      <span className="block text-sm font-black text-slate-900">
                        {referralStats?.settings?.referrerRewardType === "PERCENT"
                          ? `${referralStats.settings.referrerRewardValue}%`
                          : `₹${referralStats?.settings?.maxEarnableAmount ?? 4000}`}
                      </span>
                    </div>
                  </button>
                )}

                <button
                  onClick={handleOpenProfileModal}
                  className="px-3.5 py-2 sm:px-4 sm:py-2.5 bg-white hover:bg-slate-50 text-indigo-700 font-bold border border-indigo-200 hover:border-indigo-300 rounded-xl text-xs transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer hover:shadow-sm"
                >
                  <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Update Profile</span>
                </button>
              </div>
            </div>

            {/* Bottom Progress Bar - Compact & Sleek */}
            <div className="mt-3.5 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-1.5">
                <span>Total Progress: {progressPercent}% Complete</span>
                <span className="text-indigo-600 font-semibold">
                  {maxCp} / {totalCp} Checkpoints
                </span>
              </div>

              {/* Compact Glowing Progress Track */}
              <div className="w-full bg-slate-100 h-2 sm:h-2.5 rounded-full overflow-hidden p-0.5 shadow-inner border border-slate-200/80">
                <div
                  className="bg-indigo-600 h-full rounded-full transition-all duration-700 shadow-sm"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* ============================================================== */}
          {/* 2. CLASS GAME JOURNEY (ACTIVITY GLANCE + CURRICULUM CHECKPOINTS) */}
          {/* ============================================================== */}
          {loadingJourney ? (
            <div className="bg-white/90 backdrop-blur-xl border border-white/80 rounded-3xl p-12 text-center text-slate-400">
              <div className="flex items-center justify-center gap-2">
                <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-semibold">Loading your learning checkpoints...</span>
              </div>
            </div>
          ) : journeyData?.hasPackage ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* LEFT SIDE: Active Activity Live Glance Preview */}
              <div
                onClick={handleStartGame}
                className="lg:col-span-7 relative overflow-hidden rounded-3xl min-h-[380px] sm:min-h-[440px] flex flex-col justify-between bg-slate-900 select-none group cursor-pointer"
                title={subscriptionRequired ? "Click to upgrade & unlock Stage 2" : "Click to play activity"}
              >
                {/* Sleek Non-Blocking Visual Card Backdrop (avoids Chrome dual-OOPIF iframe deadlock) */}
                <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none select-none bg-gradient-to-br from-indigo-950 via-slate-900 to-sky-950">
                  <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-indigo-500/20 blur-3xl" />
                  <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-sky-500/20 blur-3xl" />
                  <div
                    className="absolute inset-0 opacity-15"
                    style={{
                      backgroundImage:
                        "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.45) 1px, transparent 0)",
                      backgroundSize: "24px 24px",
                    }}
                  />
                </div>
                {/* Protective Glass & Gradient Overlay */}
                <div className="absolute inset-0 bg-slate-900/25 backdrop-blur-[0.5px] pointer-events-none z-10 transition-colors group-hover:bg-slate-900/15" />

                {/* Top Activity Badge & Language Switcher */}
                <div className="relative z-20 p-5 flex flex-wrap items-center justify-between gap-2">
                  <div className="px-3.5 py-1.5 rounded-full bg-slate-900/75 backdrop-blur-md border border-white/20 text-white text-xs font-bold flex items-center gap-2 shadow-sm">
                    <Gamepad2 className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{journeyData.activity?.title || "Active Activity"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {availableLanguages.length > 0 && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/25 text-white text-[11px] font-semibold shadow-sm"
                      >
                        <Globe className="w-3 h-3 text-sky-300" />
                        <select
                          value={activeLangCode}
                          disabled={switchingLang}
                          onChange={(e) => handleLanguageSwitch(e.target.value)}
                          className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
                          aria-label="Select activity language"
                        >
                          {availableLanguages.map((lang) => (
                            <option
                              key={lang.languageCode}
                              value={lang.languageCode}
                              className="text-slate-900 bg-white"
                            >
                              {lang.languageName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <span className={`text-[11px] font-bold px-3 py-1 rounded-full shadow-sm ${
                      hasActiveSubscription
                        ? "bg-emerald-400 text-emerald-950"
                        : isDemoCompleted
                        ? "bg-purple-400 text-purple-950"
                        : "bg-amber-400 text-amber-950"
                    }`}>
                      {hasActiveSubscription
                        ? `Stage ${currentCp} • Full Version`
                        : isDemoCompleted
                        ? "Demo Completed 🎉"
                        : `Stage ${currentCp} • Free Demo`}
                    </span>
                  </div>
                </div>

                {/* Centered Childish Rounded PLAY or UNLOCK Button */}
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
                  {subscriptionRequired ? (
                    <>
                      <div className="px-7 py-3.5 sm:px-9 sm:py-4 rounded-full bg-gradient-to-b from-purple-400 via-indigo-500 to-purple-700 text-white font-black text-sm sm:text-base tracking-wider uppercase shadow-[0_10px_30px_rgba(99,102,241,0.6)] border-3 border-white/80 flex items-center gap-2.5 transform transition-transform duration-200 group-hover:scale-110">
                        <Crown className="w-5 h-5 fill-amber-300 text-amber-300" />
                        <span>UNLOCK PREMIUM</span>
                      </div>
                      <span className="mt-2 text-xs font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                        Subscribe to continue Stage {currentCp}
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="px-8 py-3.5 sm:px-10 sm:py-4 rounded-full bg-gradient-to-b from-amber-300 via-orange-400 to-amber-500 text-white font-black text-base sm:text-lg tracking-wider uppercase shadow-[0_10px_30px_rgba(245,158,11,0.6)] border-3 border-white/80 flex items-center gap-2.5 transform transition-transform duration-200 group-hover:scale-110 active:scale-95">
                        <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-white text-white drop-shadow-sm" />
                        <span className="drop-shadow-md">PLAY</span>
                      </div>
                      <span className="mt-2 text-xs font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] tracking-wide">
                        Start Your Mission!
                      </span>
                    </>
                  )}
                </div>

                {/* Bottom Glance Hint */}
                <div className="relative z-20 p-4 text-center">
                  <span className="text-[11px] text-white/90 font-medium px-3 py-1 rounded-full bg-black/40 backdrop-blur-xs">
                    {subscriptionRequired
                      ? "Demo cleared • Click to unlock all remaining stages"
                      : "Live stage glance preview • Click to enter full page"}
                  </span>
                </div>
              </div>

              {/* RIGHT SIDE: Curriculum Details & Progressive Checkpoints */}
              <div className="lg:col-span-5 bg-white/90 backdrop-blur-xl border border-white/80 rounded-3xl p-6 sm:p-7 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                    <div className="flex items-center gap-3">     
                        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1">
                          Checkpoints
                        </h2>
                    </div>
                  </div>

                  {/* Stage Checkpoints */}
                  <div className="mt-5 space-y-3">
                    {Array.from({ length: totalCp }).map((_, idx) => {
                      const stageNum = idx + 1;
                      const isDemoStage = stageNum <= demoCp;
                      const isPaywalled = !hasActiveSubscription && !isDemoStage;
                      const isCompleted = stageNum <= maxCp;
                      const isActive = stageNum === currentCp && !isPaywalled;
                      const isLocked = stageNum > currentCp || isPaywalled;

                      return (
                        <div
                          key={stageNum}
                          className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isCompleted
                              ? "bg-emerald-50/70 border-emerald-200"
                              : isActive
                              ? "bg-indigo-50/80 border-indigo-300 ring-2 ring-indigo-200/70 shadow-xs"
                              : isPaywalled && isDemoCompleted && stageNum === demoCp + 1
                              ? "bg-purple-50/80 border-purple-300 ring-2 ring-purple-200/60"
                              : "bg-slate-50/70 border-slate-200 opacity-70"
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="text-xs font-black text-slate-800">Stage {stageNum}</span>
                              <span className="text-slate-300">•</span>
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {stageNum === 1
                                  ? "Alphabet & Words"
                                  : stageNum === 2
                                  ? "Math & Calculation"
                                  : "Shapes & Logic Quest"}
                              </span>
                              <span
                                className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md ${
                                  isDemoStage
                                    ? "bg-sky-100 text-sky-700"
                                    : "bg-purple-100 text-purple-700"
                                }`}
                              >
                                {isDemoStage ? "Demo" : "Premium"}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 leading-snug">
                              {isCompleted
                                ? "Completed! Past activities cannot be replayed."
                                : isPaywalled
                                ? "Subscription required to unlock this premium stage."
                                : isActive
                                ? "Ready to play! Complete this stage to unlock the next."
                                : "Will unlock automatically after previous stage."}
                            </p>
                          </div>

                          <div className="shrink-0">
                            {isCompleted ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Completed</span>
                              </span>
                            ) : isPaywalled ? (
                              <button
                                onClick={() => setShowPaywall(true)}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 bg-purple-100 hover:bg-purple-200 px-2.5 py-1 rounded-full cursor-pointer transition-colors"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Subscribe</span>
                              </button>
                            ) : isActive ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-100 px-2.5 py-1 rounded-full animate-pulse">
                                <span>Active Checkpoint</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 bg-slate-200/60 px-2.5 py-1 rounded-full">
                                <Lock className="w-3 h-3" />
                                <span>Locked</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {subscriptionRequired ? (
                  <button
                    onClick={() => setShowPaywall(true)}
                    className="w-full mt-5 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white text-xs font-extrabold rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-102"
                  >
                    <Crown className="w-4 h-4 text-amber-300" />
                    <span>Unlock Full Journey (Subscribe)</span>
                  </button>
                ) : (
                  <button
                    onClick={handleStartGame}
                    className="w-full sm:w-auto mt-5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all hover:scale-102"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play game</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white/90 backdrop-blur-xl border border-white/80 rounded-3xl p-8 text-center text-slate-500 text-xs">
              {journeyData?.message || "No game package uploaded for your class yet. Please contact your school administrator."}
            </div>
          )}
        </div>
      </main>

      {/* ============================================================== */}
      {/* PROFILE UPDATE MODAL                                           */}
      {/* ============================================================== */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg p-6 sm:p-7 shadow-2xl animate-in fade-in zoom-in-95 duration-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Update Profile Details</h3>
                  <p className="text-xs text-slate-500">Edit your personal contact info</p>
                </div>
              </div>
              <button
                onClick={() => setShowProfileModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {profileError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  placeholder="Enter full name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 text-xs text-slate-900"
                />
              </div>

              {/* Mobile Number & School Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={profileForm.mobileNumber}
                    onChange={(e) => setProfileForm({ ...profileForm, mobileNumber: e.target.value })}
                    placeholder="10-digit mobile"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    School Name
                  </label>
                  <input
                    type="text"
                    value={profileForm.schoolName}
                    onChange={(e) => setProfileForm({ ...profileForm, schoolName: e.target.value })}
                    placeholder="Enter school name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 text-xs text-slate-900"
                  />
                </div>
              </div>

              {/* City & State */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    City
                  </label>
                  <input
                    type="text"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                    placeholder="Enter city"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    State
                  </label>
                  <input
                    type="text"
                    value={profileForm.state}
                    onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                    placeholder="Enter state"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 text-xs text-slate-900"
                  />
                </div>
              </div>

              {/* Password message note */}
              <div className="pt-2 border-t border-slate-100">
                <div className="p-3.5 bg-amber-50/90 border border-amber-200/90 rounded-2xl flex items-start justify-between gap-3 text-xs text-amber-950">
                  <div className="flex items-start gap-3">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block text-amber-900">Password changes:</span>
                      <span className="text-[11px] text-amber-800 leading-snug">
                        To change or reset your password, please contact with Admin.
                      </span>
                    </div>
                  </div>
                  <Link
                    href="/helpdesk"
                    className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition-colors"
                  >
                    Contact Admin
                  </Link>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 mt-5">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  disabled={savingProfile}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL-PAGE GAME ACTIVITY VIEW */}
      {isPlayingGame && journeyData?.activity && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 w-screen h-screen overflow-hidden select-none">
          {/* Top Navigation Bar */}
          <header className="h-14 sm:h-16 px-4 sm:px-6 bg-slate-900 border-b border-slate-800 text-white flex items-center justify-between shrink-0 shadow-lg z-20">
            {/* Left: Activity Details */}
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-slate-800 text-indigo-400 border border-slate-700 flex">
                  <Gamepad2 className="w-4 h-4" />
                </div>
                <div>
                  <h1 className="text-xs sm:text-sm font-bold text-white truncate max-w-[180px] sm:max-w-xs md:max-w-md">
                    {journeyData.activity.title}
                  </h1>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <span className="text-indigo-300 font-semibold">Stage {currentCp} of {totalCp}</span>
                    <span>•</span>
                    <span className="text-emerald-400 flex items-center gap-1 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Auto-saving active
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Language Switcher, Sync / Refresh & Quick Exit */}
            <div className="flex items-center gap-2 sm:gap-3">
              {availableLanguages.length > 0 && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-200">
                  <Globe className="w-3.5 h-3.5 text-sky-400" />
                  <select
                    value={activeLangCode}
                    disabled={switchingLang}
                    onChange={(e) => handleLanguageSwitch(e.target.value)}
                    className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
                  >
                    {availableLanguages.map((lang) => (
                      <option
                        key={lang.languageCode}
                        value={lang.languageCode}
                        className="text-slate-900 bg-white"
                      >
                        {lang.languageName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                onClick={() => loadJourney(activeLangCode)}
                className="p-2 sm:px-3 sm:py-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 hover:border-slate-700 transition-colors text-xs flex items-center gap-1.5 cursor-pointer"
                title="Sync Journey Progress"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Sync Progress</span>
              </button>
              <button
                onClick={handleExitGame}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1"
                title="Exit Game"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exit</span>
              </button>
            </div>
          </header>

          {/* Full-Page Activity Container */}
          <main className="flex-1 w-full h-[calc(100vh-3.5rem)] sm:h-[calc(100vh-4rem)] bg-white relative overflow-hidden">
            {toastMessage && (
              <div
                className={`absolute top-4 left-1/2 -translate-x-1/2 z-30 px-5 py-2.5 rounded-2xl text-white shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-4 duration-300 max-w-md text-center ${
                  toastMessage.startsWith("⚠️")
                    ? "bg-amber-600/95 border border-amber-300 backdrop-blur-md"
                    : "bg-indigo-600 border border-indigo-400"
                }`}
              >
                {toastMessage.startsWith("⚠️") ? (
                  <AlertCircle className="w-4 h-4 text-amber-200 shrink-0" />
                ) : (
                  <Zap className="w-4 h-4 text-amber-300 shrink-0" />
                )}
                <span>{toastMessage}</span>
              </div>
            )}
            {playerIframeSrcUrl && (
              <iframe
                key={`player-${activeLangCode}-${hasActiveSubscription ? "full" : "demo"}`}
                src={playerIframeSrcUrl}
                className="w-full h-full border-0 bg-white"
                allow="autoplay; fullscreen; microphone; camera; display-capture"
                title="Class Game Journey Player"
              />
            )}
          </main>
        </div>
      )}

      {/* FULL-PAGE SUBSCRIPTION PAYWALL */}
      {showPaywall && user && (
        <SubscriptionPaywall
          studentName={user.fullName}
          classGrade={displayClass}
          isDemoCompleted={isDemoCompleted}
          myReferralCode={user.referralCode}
          referredByCode={user.referredByCode}
          rewardWalletBalance={referralStats?.rewardWalletBalance ?? user.rewardWalletBalance ?? 0}
          onClose={() => setShowPaywall(false)}
          onSubscriptionActivated={async () => {
            setShowPaywall(false);
            await loadJourney();
            const meRes = await api.getMe();
            if (meRes.success && meRes.data?.user) setUser(meRes.data.user);
            const refRes = await api.getMyReferralStats();
            if (refRes.success && refRes.data) setReferralStats(refRes.data);
            setToastMessage("🎉 Premium Subscription Activated! All stages are now unlocked.");
            setTimeout(() => setToastMessage(null), 5000);
          }}
        />
      )}

      {/* FULL-PAGE REFER & EARN SCREEN */}
      {showReferAndEarn && (
        <ReferAndEarnView
          onClose={() => {
            setShowReferAndEarn(false);
            api.getMyReferralStats().then((r) => {
              if (r.success && r.data) setReferralStats(r.data);
            });
          }}
          onGoToPaywall={() => {
            setShowReferAndEarn(false);
            setShowPaywall(true);
          }}
        />
      )}
    </div>
  );
}
