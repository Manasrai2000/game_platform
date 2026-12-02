# Non-Tech / Easy SCORM Integration Guide (Step-by-Step Copy-Paste)

Yeh guide bilkul simple tarike se banayi gayi hai taaki koi bhi **non-tech ya junior developer** kisi bhi nayi **Articulate Storyline SCORM activity** me **Save Progress, Exact Page Resume, Language Switch, aur Demo/Paid Paywall** aasani se laga sake—**bina SCORM UI ko disturb kiye**.

> **Reference Working Example:** Aap [Demo/](../backend/sample_activity/Demo/index.html) folder ko live working example ki tarah dekh sakte hain.

---

## Pehle 3 Golden Rules Samajh Lein (Bohot Zaroori)

1. **Admin me hamesha outer `index.html` ka link lagayein** (jaise `https://domain.com/activity1/` ya ZIP upload karein). **Kabhi bhi** `story_content/WebObjects/.../index1.html` ka direct link Admin me na daalein, warna Storyline ki scaling aur UI design toot jayega.
2. **Browser / Hostinger Cache se bachne ke liye `?v=1` badalte rahein:** Jab bhi aap koi JS file edit karke server par upload karein, HTML me `lms-sync.js?v=2`, `mainscript.js?v=2` number badha dein aur browser me **Hard Refresh (`Cmd+Shift+R` / `Ctrl+Shift+R`)** karein.
3. **Kuch bhi change karne ki zaroorat nahi:** Neeche diye gaye **Step 1** aur **Step 2** ke codes 100% generic hain—har Storyline package me bina ID change kiye chal jayenge.

---

## Step 1: Outer `index.html` (Storyline Root) Me Resume Controller Lagayein

Apne SCORM folder ke **sabse bahar wale `index.html`** ko kholein.
Bilkul neeche jayein aur jahan `<script src="html5/lib/scripts/bootstrapper.min.js"></script>` likha hai, **uske theek UPAR** yeh pura code copy-paste kar dein:

```html
<!-- ========================================================================
     LMS SCORM WRAPPER RESUME CONTROLLER
     Outer Storyline UI (layout + scaling) ko intact rakhta hai aur saved
     progress sirf andar ke WebObject iframe ke andar hi resume karta hai.
     ======================================================================== -->
<script>
  (function () {
    var LMS_WIN = window.top !== window ? window.top : (window.parent !== window ? window.parent : null);
    var isPreview = /[?&]preview=1(&|$)/.test(window.location.search);
    var savedWebObjectUrl = null;
    var resumeChecked = isPreview;
    var hookedIframe = null;
    var origSrc = null;

    function extractWebObjectRelativePath(rawUrl) {
      if (!rawUrl || typeof rawUrl !== "string") return null;
      var m = rawUrl.match(/story_content\/WebObjects\/.*$/i);
      return m ? m[0] : null;
    }

    function applyResumeToIframe(iframe) {
      if (!iframe) return;
      if (!origSrc) {
        origSrc = iframe.getAttribute("data-orig-src") || iframe.getAttribute("src") || "";
      }
      if (isPreview) {
        iframe.dataset.lmsResumed = "1";
        if (origSrc && !/[?&]preview=1(&|$)/.test(origSrc)) {
          iframe.setAttribute("src", origSrc + (origSrc.indexOf("?") >= 0 ? "&" : "?") + "preview=1");
        }
        return;
      }
      if (!resumeChecked) {
        if (origSrc && iframe.getAttribute("src") !== "about:blank") {
          iframe.setAttribute("data-orig-src", origSrc);
          iframe.style.visibility = "hidden";
          iframe.setAttribute("src", "about:blank");
        }
        return;
      }
      var targetSrc = savedWebObjectUrl || origSrc;
      var currentSrc = iframe.getAttribute("src") || "";
      if (targetSrc && currentSrc !== targetSrc && (!iframe.dataset.lmsResumed || currentSrc === origSrc || currentSrc === "about:blank")) {
        iframe.dataset.lmsResumed = "1";
        iframe.setAttribute("src", targetSrc);
      }
      iframe.style.visibility = "visible";
    }

    var origProvideData = window.globalProvideData;
    window.globalProvideData = function (type, jsonStr) {
      if (!isPreview && type === "slide" && savedWebObjectUrl && typeof jsonStr === "string" && jsonStr.indexOf("story_content/WebObjects/") !== -1) {
        jsonStr = jsonStr.replace(/story_content\/WebObjects\/[^/"']+\/index1?\.html/g, savedWebObjectUrl);
      }
      if (typeof origProvideData === "function") {
        return origProvideData.call(this, type, jsonStr);
      }
    };

    var observer = new MutationObserver(function () {
      var iframe = document.querySelector(".webobject iframe, iframe[src*='story_content/WebObjects'], iframe[data-orig-src*='story_content/WebObjects']");
      if (iframe) {
        hookedIframe = iframe;
        applyResumeToIframe(iframe);
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src"],
    });

    function fetchStateFromLms() {
      return new Promise(function (resolve) {
        var resolved = false;
        function finish(val) {
          if (resolved) return;
          resolved = true;
          resolve(val);
        }

        if (LMS_WIN) {
          function onMsg(event) {
            if (event.data && event.data.type === "EDUCATION_GAME_STATE_RESPONSE") {
              window.removeEventListener("message", onMsg);
              var d = event.data.data || {};
              try {
                if (d.apiBase) sessionStorage.setItem("lms_api_base", d.apiBase);
                if (d.activityToken) sessionStorage.setItem("lms_activity_token", d.activityToken);
                if (d.lang) sessionStorage.setItem("lms_lang", d.lang);
                sessionStorage.setItem("lms_is_subscribed", d.isSubscribed ? "1" : "0");
              } catch (e) {}

              var rel = extractWebObjectRelativePath(d.lastVisitedUrl);
              if (rel) return finish(rel);

              if (d.apiBase) {
                fetch(d.apiBase + "/activities/scorm/state", {
                  method: "GET",
                  headers: d.activityToken ? { Authorization: "Bearer " + d.activityToken } : {},
                  credentials: "include",
                })
                  .then(function (r) { return r.json(); })
                  .then(function (json) {
                    finish(extractWebObjectRelativePath(json && json.data && json.data.progress && json.data.progress.lastVisitedUrl));
                  })
                  .catch(function () { finish(null); });
                return;
              }
              finish(null);
            }
          }
          window.addEventListener("message", onMsg);
          LMS_WIN.postMessage({ type: "EDUCATION_GAME_GET_STATE" }, "*");
          setTimeout(function () {
            window.removeEventListener("message", onMsg);
            finish(null);
          }, 900);
        } else {
          finish(null);
        }
      });
    }

    if (!isPreview) {
      fetchStateFromLms().then(function (resumedPath) {
        savedWebObjectUrl = resumedPath;
        try {
          if (resumedPath) sessionStorage.setItem("lms_resume_target", resumedPath);
          else sessionStorage.removeItem("lms_resume_target");
        } catch (e) {}
        resumeChecked = true;
        var iframe = hookedIframe || document.querySelector(".webobject iframe, iframe[src*='story_content/WebObjects'], iframe[data-orig-src*='story_content/WebObjects']");
        if (iframe) applyResumeToIframe(iframe);
      });
    }
  })();
</script>
```

---

## Step 2: `lms-sync.js` File Banayein (WebObject Ke Andar)

1. Apne SCORM package me is folder me jayein:
   `story_content/WebObjects/<Aapka_WebObject_Folder>/assets/js/`
   *(Jaise Demo me: `story_content/WebObjects/5uOkQUqQ4Ak/assets/js/`)*
2. Wahan **`lms-sync.js`** naam ki ek nayi file banayein aur yeh code copy-paste karein:

```javascript
/**
 * LMS SYNC HELPER FOR STORYLINE WEBOBJECT SUB-PAGES
 * - Har HTML page ki position automatic LMS DB me save karta hai.
 * - Entry video page par agar aage ka game saved hai to wahi resume kar deta hai.
 */
(function (global) {
  var LMS_WIN =
    window.top !== window ? window.top : window.parent !== window ? window.parent : null;

  var urlParams = new URLSearchParams(window.location.search);
  var isPreview = urlParams.get("preview") === "1";

  var API_BASE =
    urlParams.get("apiBase") ||
    (function () {
      try { return sessionStorage.getItem("lms_api_base"); } catch (e) { return null; }
    })() ||
    "https://opsir.manasrai.tech/api/v1";

  var ACTIVITY_TOKEN =
    urlParams.get("activityToken") ||
    (function () {
      try { return sessionStorage.getItem("lms_activity_token"); } catch (e) { return null; }
    })() ||
    null;

  function getRelativeWebObjectPath() {
    var path = window.location.pathname || "";
    var cleanParams = new URLSearchParams(window.location.search || "");
    cleanParams.delete("preview");
    cleanParams.delete("apiBase");
    cleanParams.delete("activityToken");
    var qs = cleanParams.toString();
    var suffix = qs ? "?" + qs : "";

    var match = path.match(/story_content\/WebObjects\/.*$/i);
    if (match) return match[0] + suffix;
    return path + suffix;
  }

  function saveProgress(payload) {
    if (isPreview) return Promise.resolve({ skippedPreview: true });
    payload = payload || {};
    var body = {
      lastVisitedUrl:
        payload.lastVisitedUrl !== undefined ? payload.lastVisitedUrl : getRelativeWebObjectPath(),
      lessonLocation:
        payload.lessonLocation !== undefined ? payload.lessonLocation : document.title || "subpage",
      suspendData: payload.suspendData,
      score: payload.score,
      completedCheckpoint: payload.completedCheckpoint,
      nextCheckpoint: payload.nextCheckpoint,
    };

    if (LMS_WIN) {
      LMS_WIN.postMessage(
        {
          type: "EDUCATION_GAME_SAVE_STATE",
          lastVisitedUrl: body.lastVisitedUrl,
          lessonLocation: body.lessonLocation,
          suspendData: body.suspendData,
          score: body.score,
          completedCheckpoint: body.completedCheckpoint,
          nextCheckpoint: body.nextCheckpoint,
        },
        "*"
      );
      return Promise.resolve({ savedViaParent: true, lastVisitedUrl: body.lastVisitedUrl });
    }

    return fetch(API_BASE + "/activities/scorm/state", {
      method: "POST",
      headers: Object.assign(
        { "Content-Type": "application/json" },
        ACTIVITY_TOKEN ? { Authorization: "Bearer " + ACTIVITY_TOKEN } : {}
      ),
      credentials: "include",
      body: JSON.stringify(body),
    })
      .then(function (res) { return res.json(); })
      .catch(function () { return null; });
  }

  function syncStateFromDashboard() {
    return new Promise(function (resolve) {
      if (!LMS_WIN) return resolve(null);
      var settled = false;
      function onMsg(event) {
        if (event.data && event.data.type === "EDUCATION_GAME_STATE_RESPONSE") {
          settled = true;
          window.removeEventListener("message", onMsg);
          var d = event.data.data || {};
          try {
            if (d.apiBase) {
              API_BASE = d.apiBase;
              sessionStorage.setItem("lms_api_base", d.apiBase);
            }
            if (d.activityToken) {
              ACTIVITY_TOKEN = d.activityToken;
              sessionStorage.setItem("lms_activity_token", d.activityToken);
            }
            if (d.lang) sessionStorage.setItem("lms_lang", d.lang);
            sessionStorage.setItem("lms_is_subscribed", d.isSubscribed ? "1" : "0");
          } catch (e) {}
          global.LMS_STATE = d;
          resolve(d);
        }
      }
      window.addEventListener("message", onMsg);
      LMS_WIN.postMessage({ type: "EDUCATION_GAME_GET_STATE" }, "*");
      setTimeout(function () {
        if (!settled) {
          window.removeEventListener("message", onMsg);
          resolve(null);
        }
      }, 1000);
    });
  }

  function getSuspendData() {
    var raw = global.LMS_STATE && global.LMS_STATE.suspendData;
    if (!raw) return null;
    if (typeof raw === "object") return raw;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  var readyResolve;
  var readyPromise = new Promise(function (res) { readyResolve = res; });

  function runInit() {
    if (isPreview) {
      readyResolve(null);
      return;
    }
    var relPath = getRelativeWebObjectPath();
    var isEntryVideo =
      /story_content\/WebObjects\/[^/]+\/index1?\.html(\?|$)/i.test(relPath) &&
      !/\/data\/game\//i.test(relPath);

    syncStateFromDashboard().then(function (state) {
      var targetUrl =
        (state && state.lastVisitedUrl) ||
        (function () {
          try { return sessionStorage.getItem("lms_resume_target"); } catch (e) { return null; }
        })();

      if (isEntryVideo && targetUrl && /\/data\/game\//i.test(targetUrl)) {
        var subMatch = targetUrl.match(/story_content\/WebObjects\/[^/]+\/(.+)$/i);
        var relInsideWebObj = subMatch ? subMatch[1] : targetUrl;
        if (relInsideWebObj && !window.location.href.includes(relInsideWebObj)) {
          window.location.replace(relInsideWebObj);
          return;
        }
      }

      readyResolve(state);
      if (isEntryVideo && targetUrl && /\/data\/game\//i.test(targetUrl)) return;
      saveProgress({ lastVisitedUrl: relPath });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", runInit);
  } else {
    runInit();
  }

  global.LmsSync = {
    isPreview: isPreview,
    readyPromise: readyPromise,
    saveProgress: saveProgress,
    syncStateFromDashboard: syncStateFromDashboard,
    getRelativeWebObjectPath: getRelativeWebObjectPath,
    getSuspendData: getSuspendData,
    getSavedState: function () { return global.LMS_STATE || null; },
  };
})(window);
```

---

## Step 3: Har HTML Sub-Page Me Bas 1 Line Add Karein

Ab aapki activity me jitne bhi HTML pages hain, un sab me **`lms-sync.js?v=1`** wali 1 `<script>` line jod dein:

| HTML File Kahan Hai? | Kya Line Lagani Hai? | Kahan Lagayein? |
| :--- | :--- | :--- |
| `WebObjects/<id>/index.html` aur `index1.html` | `<script src="assets/js/lms-sync.js?v=1"></script>` | `<head>` ke andar |
| `WebObjects/<id>/data/game/project_1/index.html` aur `index1.html` | `<script src="../../../assets/js/lms-sync.js?v=1"></script>` | **`mainscript.js` ke theek UPAR** |
| `WebObjects/<id>/data/game/project_1/end.html` (ya koi aur end page) | `<script src="../../../assets/js/lms-sync.js?v=1"></script>` | `</body>` ke theek upar |

> **Shortcut Rule (`../` kitne lagayein):**
> - Agar file `WebObjects/<id>/` me hai -> `assets/js/lms-sync.js?v=1`
> - 1 folder andar -> `../assets/js/lms-sync.js?v=1`
> - 2 folders andar -> `../../assets/js/lms-sync.js?v=1`
> - 3 folders andar (`data/game/project_1/`) -> `../../../assets/js/lms-sync.js?v=1`

---

## Step 4 (Optional): Game Ke Andar Questions, Lives & Level Complete Save Karna

Agar game me **questions (`qIndex`), lives (`currentLives`), ya stages/levels (`completedCheckpoint`)** hain (jaise `project_1/assets/js/level1/mainscript.js`), to game ke JS me yeh 3 chhoti cheezein add karein:

### 4A. Save Helper Function (file ke top par daalein):
```javascript
function saveLmsGameProgress(extra = {}) {
  if (!window.LmsSync || window.LmsSync.isPreview) return;
  const nextQ = extra.qIndex !== undefined ? extra.qIndex : qIndex;
  window.LmsSync.saveProgress({
    lessonLocation: `Level ${currentLevelKey} - Q${nextQ + 1}`,
    score: (extra.correctCount !== undefined ? extra.correctCount : correctCount) * 10,
    suspendData: JSON.stringify({
      levelKey: currentLevelKey,
      qIndex: nextQ,
      correctCount: extra.correctCount !== undefined ? extra.correctCount : correctCount,
      waterfallIndex: extra.waterfallIndex !== undefined ? extra.waterfallIndex : waterfallIndex,
      currentLives: extra.currentLives !== undefined ? extra.currentLives : currentLives,
    }),
    ...extra,
  });
}
```

### 4B. Jab Question Sahi / Galat Ho Tab Call Karein:
```javascript
// Right Answer ke baad:
saveLmsGameProgress({ qIndex: qIndex + 1, correctCount, waterfallIndex, currentLives });

// Wrong Answer (life kam hone) ke baad:
saveLmsGameProgress({ qIndex: qIndex + 1, correctCount, waterfallIndex, currentLives });
```

### 4C. Jab Demo / Level Complete Ho (Checkpoints Update & Paywall Trigger):
```javascript
saveLmsGameProgress({
  completedCheckpoint: 1, // Demo stage complete (Admin ke demoLimit ke hisab se)
  nextCheckpoint: 2,
  qIndex,
  correctCount,
  waterfallIndex,
  currentLives,
});
```

### 4D. Game Open Hone Par Saved Question Restore Karein:
```javascript
if (window.LmsSync && window.LmsSync.readyPromise) {
  window.LmsSync.readyPromise.then(() => {
    const saved = window.LmsSync.getSuspendData(); // { levelKey, qIndex, correctCount, waterfallIndex, currentLives }
    startGameAfterVideos(saved);
  });
}
```

---

## Step 5: Language (`en`, `hi`, `mr`) Game Me Kaise Padhein?

Student ne Registration ya Student Panel dropdown se jo language chuni hai, wo automatically mil jati hai:

```javascript
// Option 1: URL se (?lang=hi)
const langFromUrl = new URLSearchParams(window.location.search).get("lang");

// Option 2: LMS Sync se (sabse reliable)
window.LmsSync?.readyPromise.then((state) => {
  const activeLang = state?.lang || sessionStorage.getItem("lms_lang") || langFromUrl || "en";
  console.log("Active Language:", activeLang);
});
```

---

## Quick Troubleshooting Checklist (Agar Problem Aaye To Yahan Dekhein)

| Problem | Asli Reason | Turant Fix |
| :--- | :--- | :--- |
| **Game open hone par UI toot raha hai / bada dikh raha hai** | Direct `WebObjects/...` link khul gaya, outer `index.html` miss hua | Step 1 outer `index.html` me lagayein aur Admin me sirf outer `index.html` URL daalein |
| **Update upload karne ke baad bhi purana behavior dikh raha hai** | CDN/Browser purani `.js` file cache kar raha hai | HTML `<script src="...lms-sync.js?v=4">` me `?v=` number badha dein aur Hard Refresh karein |
| **Page resume ho gaya par Question #1 se shuru hua** | `mainscript.js` me `saveLmsGameProgress` / `readyPromise` nahi laga | Step 3 me `lms-sync.js` ko `mainscript.js` se **upar** rakhein aur Step 4 lagayein |
| **Dashboard par Progress `0 / 3` dikh raha hai** | Level win par `completedCheckpoint` nahi bheja gaya | Step 4C (`completedCheckpoint: 1, nextCheckpoint: 2`) Level Win par call karein |
| **Play click karne par white blank screen aati hai** | Ek hi page par preview + player iframe clash (fixed in Dashboard) | Ensure `frontend` latest build chal raha ho |
