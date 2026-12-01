/**
 * ============================================================================
 * EDU-GAME UNIFIED LMS & SCORM BRIDGE (All-In-One Helper)
 * ============================================================================
 * Supports:
 *  - Variables passed via URL: isSubscribed, lang, checkpoint, maxCompleted, demoLimit, lastVisitedUrl
 *  - Scoped Token Auth (`activityToken`) + Cookie fallback for external hosted links
 *  - Read Progress API: EduGameBridge.readProgress()
 *  - Save Progress API: EduGameBridge.saveProgress({ lastVisitedUrl, lessonLocation, suspendData, score, completedCheckpoint })
 *  - Stage Locking & Paywall: init, canPlayStage, getStageItems, showLockScreen, completeStage
 * ============================================================================
 */
const EduGameBridge = (function () {
  const params = new URLSearchParams(window.location.search);

  let apiBase =
    params.get("apiBase") ||
    sessionStorage.getItem("lms_api_base") ||
    (window.location.origin && window.location.origin !== "null"
      ? window.location.origin + "/api/v1"
      : "http://localhost:4000/api/v1");

  let activityToken =
    params.get("activityToken") ||
    sessionStorage.getItem("lms_activity_token") ||
    null;

  const state = {
    currentCheckpoint: parseInt(params.get("checkpoint"), 10) || 1,
    maxCompleted: parseInt(params.get("maxCompleted"), 10) || 0,
    demoLimit: parseInt(params.get("demoLimit"), 10) || 1,
    isSubscribed: !params.has("isSubscribed") || params.get("isSubscribed") === "1",
    lang: params.get("lang") || "en",
    languageName: params.get("lang") ? params.get("lang").toUpperCase() : "English",
    availableLanguages: [],
    lastVisitedUrl: params.get("lastVisitedUrl") || null,
    isPreviewMode: !params.has("isSubscribed"),
  };

  function configure(options = {}) {
    if (options.apiBase) {
      apiBase = String(options.apiBase).replace(/\/+$/, "");
    }
  }

  function authHeaders(extra = {}) {
    return {
      ...extra,
      ...(activityToken ? { Authorization: `Bearer ${activityToken}` } : {}),
    };
  }

  function init(onResumeCallback, options = {}) {
    const allowStandalone = Boolean(options.allowStandalone);

    if (!allowStandalone && window.self === window.top) {
      document.body.innerHTML =
        '<div style="font-family:sans-serif;text-align:center;padding:60px 20px;">' +
        '<h2 style="color:#4f46e5;">🔒 Authorized LMS Portal Required</h2>' +
        '<p style="color:#475569;">Please open this activity from your Student Dashboard.</p>' +
        "</div>";
      return;
    }

    try {
      window.history.pushState(null, "", window.location.href);
      window.addEventListener("popstate", function () {
        window.history.pushState(null, "", window.location.href);
      });
    } catch (e) {}

    window.addEventListener(
      "keydown",
      function (e) {
        const isInput =
          e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA");
        if (e.key === "Backspace" && !isInput) e.preventDefault();
        if (
          (e.altKey && e.key === "ArrowLeft") ||
          (e.metaKey && (e.key === "ArrowLeft" || e.key === "["))
        ) {
          e.preventDefault();
        }
      },
      true
    );

    if (typeof onResumeCallback === "function") {
      onResumeCallback(state.currentCheckpoint, state);
    }
  }

  function canPlayStage(stageNumber) {
    if (stageNumber <= state.maxCompleted) {
      return { allowed: false, reason: "COMPLETED_NO_REPLAY" };
    }
    if (!state.isSubscribed && stageNumber > state.demoLimit) {
      return { allowed: false, reason: "PREMIUM_LOCKED" };
    }
    if (stageNumber > state.currentCheckpoint) {
      return { allowed: false, reason: "FUTURE_STAGE_LOCKED" };
    }
    return { allowed: true, reason: "OK" };
  }

  function getStageItems(allItems, totalStages = 1, stageNumber = state.currentCheckpoint) {
    if (!Array.isArray(allItems) || allItems.length === 0) return [];
    const safeTotal = Math.max(1, Number(totalStages) || 1);
    const safeStage = Math.min(safeTotal, Math.max(1, Number(stageNumber) || 1));
    const perStage = Math.ceil(allItems.length / safeTotal);
    const start = (safeStage - 1) * perStage;
    return allItems.slice(start, start + perStage);
  }

  function showLockScreen(reason) {
    const messages = {
      PREMIUM_LOCKED: {
        title: "Premium Stage Locked",
        body: "Your free demo is complete. Subscribe from your Dashboard to unlock the full version!",
        color: "#4f46e5",
      },
      COMPLETED_NO_REPLAY: {
        title: "Stage Already Completed",
        body: "You have already completed this stage.",
        color: "#059669",
      },
      FUTURE_STAGE_LOCKED: {
        title: "Stage Locked",
        body: "Please complete the previous stage first.",
        color: "#d97706",
      },
    };
    const info = messages[reason] || messages.FUTURE_STAGE_LOCKED;

    let existing = document.getElementById("edugame-lock-overlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "edugame-lock-overlay";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:9999999;background:rgba(15,23,42,0.88);display:flex;align-items:center;justify-content:center;padding:20px;font-family:sans-serif;";
    overlay.innerHTML =
      '<div style="max-width:420px;width:100%;background:#fff;border-radius:20px;padding:32px;text-align:center;box-shadow:0 20px 45px rgba(0,0,0,0.35);">' +
      `<h2 style="margin:0 0 10px;font-size:20px;color:${info.color};">${info.title}</h2>` +
      `<p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">${info.body}</p>` +
      "</div>";
    document.body.appendChild(overlay);
  }

  function getLmsWindow() {
    if (window.top && window.top !== window) return window.top;
    if (window.parent && window.parent !== window) return window.parent;
    return null;
  }

  /**
   * Fetch state via Parent Dashboard postMessage (zero long URL params, uses student session),
   * or fall back directly to GET /api/v1/activities/scorm/state.
   */
  function requestStateFromParent(timeoutMs = 1200) {
    return new Promise((resolve) => {
      const targetWin = getLmsWindow();
      if (!targetWin) {
        resolve(null);
        return;
      }
      let settled = false;
      function onMsg(event) {
        if (event.data && event.data.type === "EDUCATION_GAME_STATE_RESPONSE") {
          settled = true;
          window.removeEventListener("message", onMsg);
          resolve(event.data.data || null);
        }
      }
      window.addEventListener("message", onMsg);
      targetWin.postMessage({ type: "EDUCATION_GAME_GET_STATE" }, "*");
      setTimeout(() => {
        if (!settled) {
          window.removeEventListener("message", onMsg);
          resolve(null);
        }
      }, timeoutMs);
    });
  }

  /**
   * READ API: Syncs via parent postMessage first (receiving short-lived token + state cleanly),
   * then calls GET /api/v1/activities/scorm/state (cookie OR Bearer token).
   */
  async function readProgress() {
    const parentData = await requestStateFromParent();
    if (parentData) {
      if (parentData.apiBase) {
        apiBase = parentData.apiBase;
        try { sessionStorage.setItem("lms_api_base", apiBase); } catch (e) {}
      }
      if (parentData.activityToken) {
        activityToken = parentData.activityToken;
        try { sessionStorage.setItem("lms_activity_token", activityToken); } catch (e) {}
      }
      state.isSubscribed = Boolean(parentData.isSubscribed);
      state.lang = parentData.lang || state.lang;
      state.languageName = parentData.languageName || state.languageName;
      if (Array.isArray(parentData.availableLanguages)) {
        state.availableLanguages = parentData.availableLanguages;
      }
      state.demoLimit = parentData.demoLimit ?? state.demoLimit;
      state.currentCheckpoint = parentData.currentCheckpoint || state.currentCheckpoint;
      state.maxCompleted = parentData.maxCompletedCheckpoint ?? state.maxCompleted;
      state.lastVisitedUrl = parentData.lastVisitedUrl || state.lastVisitedUrl;
    }

    const res = await fetch(`${apiBase}/activities/scorm/state`, {
      method: "GET",
      headers: authHeaders(),
      credentials: "include",
    });
    const json = await res.json();
    if (!json.success) {
      if (parentData) return { variables: state, progress: parentData };
      throw new Error(json.error?.message || "Failed to read progress");
    }
    if (json.data?.variables) {
      state.isSubscribed = Boolean(json.data.variables.isSubscribed);
      state.lang = json.data.variables.lang || state.lang;
      state.languageName = json.data.variables.languageName || state.languageName;
      state.demoLimit = json.data.variables.demoLimit ?? state.demoLimit;
      state.currentCheckpoint = json.data.variables.checkpoint || state.currentCheckpoint;
      state.maxCompleted = json.data.variables.maxCompleted ?? state.maxCompleted;
    }
    if (Array.isArray(json.data?.availableLanguages)) {
      state.availableLanguages = json.data.availableLanguages;
    }
    if (json.data?.progress) {
      state.lastVisitedUrl = json.data.progress.lastVisitedUrl || state.lastVisitedUrl;
    }
    return json.data;
  }

  /**
   * SAVE API: Persists via parent postMessage (uses student's logged-in session cookie)
   * AND/OR direct POST /api/v1/activities/scorm/state.
   */
  async function saveProgress(payload = {}) {
    if (state.isPreviewMode && !activityToken && window.parent === window) return null;

    if (payload.lastVisitedUrl !== undefined) {
      state.lastVisitedUrl = payload.lastVisitedUrl;
    }

    // Prefer saving via LMS Dashboard (uses real HttpOnly student session cookie)
    const targetWin = getLmsWindow();
    if (targetWin && !activityToken) {
      targetWin.postMessage(
        {
          type: "EDUCATION_GAME_SAVE_STATE",
          ...payload,
        },
        "*"
      );
      return { savedViaParent: true, ...payload };
    }

    const res = await fetch(`${apiBase}/activities/scorm/state`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!json.success) {
      throw new Error(json.error?.message || "Failed to save progress");
    }

    if (targetWin) {
      targetWin.postMessage(
        {
          type: "EDUCATION_GAME_SAVE_STATE",
          ...payload,
        },
        "*"
      );
    }

    return json.data;
  }

  function completeStage(completedStageNumber, nextStageNumber, extraStateData = {}) {
    state.maxCompleted = Math.max(state.maxCompleted, completedStageNumber);
    state.currentCheckpoint = Math.max(state.currentCheckpoint, nextStageNumber);

    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: "EDUCATION_GAME_CHECKPOINT_COMPLETED",
          completedCheckpoint: completedStageNumber,
          nextCheckpoint: nextStageNumber,
          stateData: {
            currentLevel: nextStageNumber,
            lastCompleted: completedStageNumber,
            timestamp: Date.now(),
            ...extraStateData,
          },
        },
        "*"
      );
    }

    const needsSubscription = !state.isSubscribed && completedStageNumber >= state.demoLimit;
    return { needsSubscription, nextStage: nextStageNumber };
  }

  async function trackEvent(eventType, metadata = {}, classId = null) {
    if (state.isPreviewMode) return false;
    try {
      const res = await fetch(`${apiBase}/tracking/event`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ eventType, classId, metadata }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  return {
    state,
    configure,
    init,
    canPlayStage,
    getStageItems,
    showLockScreen,
    readProgress,
    saveProgress,
    completeStage,
    trackEvent,
  };
})();
