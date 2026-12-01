# SCORM / External Link Step-by-Step Integration Guide

Yeh guide un developers ke liye hai jo **Articulate Storyline / SCORM packages** (jaise `Demo/`) ya **hosted HTML5 link** ko LMS ke sath connect kar rahe hain—jahan **Demo vs Full**, **Language**, aur **Resume/Save Progress** control hota hai **bina lambi URL banaye**.

---

## Sabse Zaroori Baat: Auth / Token & Chhoti URL Kaise Kaam Karti Hai?

1. **URL Bilkul Chhoti Rahegi:** LMS iframe sirf chhote flags bhejta hai:
   ```text
   https://your-game-link.com/index.html?isSubscribed=0&checkpoint=1&demoLimit=1&lang=hi
   ```
   *(Koi lamba JWT token ya `lastVisitedUrl` URL me nahi bheja jata!)*

2. **Student Auth / Token Kaise Milta Hai?**
   - **Recommended (`postMessage` Bridge — ZERO URL Token):** Game iframe me hota hai aur Student Dashboard (`window.parent`) ke paas student ka real login session (`lms_sid` HttpOnly cookie) pehle se maujood hai.
     - Game jab **`EDUCATION_GAME_GET_STATE`** bhejta hai -> Dashboard student ka `lang`, `languageName`, `isSubscribed`, `lastVisitedUrl`, `suspendData`, aur in-memory `activityToken` + `apiBase` reply karta hai (URL clean rehta hai!).
     - Game jab **`EDUCATION_GAME_SAVE_STATE`** bhejta hai -> Dashboard khud **student ke logged-in session** se `POST /api/v1/activities/scorm/state` save kar deta hai.
   - **Same-Origin Activity (`/activities-storage/...`):** Browser automatically student ka `lms_sid` cookie bhejta hai (`credentials: "include"`).
   - **Cross-Origin Direct REST Call:** First `postMessage` handshake se mila `activityToken` `sessionStorage` me save karke `Authorization: Bearer <token>` bhej sakte hain.

> **Kya sirf itne se hi poora kaam ho jayega?**
> **Haan!** Login, Registration Language, Admin Language CRUD, Student Panel Switcher, Device Lock, Razorpay Subscription aur Paywall LMS khud chalata hai.

---

## Step 1: Load Hote Hi State & Language Read Karein

Game ke entry page (`index.html`) par Dashboard se **`EDUCATION_GAME_GET_STATE`** maangein (ya direct `GET /api/v1/activities/scorm/state` call karein):

```javascript
let API_BASE = sessionStorage.getItem("lms_api_base") || "https://opsir.manasrai.tech/api/v1";
let ACTIVITY_TOKEN = sessionStorage.getItem("lms_activity_token") || null;

const LMS_WIN = window.top !== window ? window.top : (window.parent !== window ? window.parent : null);

// Dashboard (window.top) se student ka state, lang, aur token lena (URL me token bheje bina)
function getStateFromDashboard(timeoutMs = 1200) {
  return new Promise((resolve) => {
    if (!LMS_WIN) return resolve(null);

    let done = false;
    function onMsg(event) {
      if (event.data?.type === "EDUCATION_GAME_STATE_RESPONSE") {
        done = true;
        window.removeEventListener("message", onMsg);
        const data = event.data.data;
        if (data?.apiBase) {
          API_BASE = data.apiBase;
          sessionStorage.setItem("lms_api_base", API_BASE);
        }
        if (data?.activityToken) {
          ACTIVITY_TOKEN = data.activityToken;
          sessionStorage.setItem("lms_activity_token", ACTIVITY_TOKEN);
        }
        resolve(data);
      }
    }
    window.addEventListener("message", onMsg);
    LMS_WIN.postMessage({ type: "EDUCATION_GAME_GET_STATE" }, "*");
    setTimeout(() => {
      if (!done) {
        window.removeEventListener("message", onMsg);
        resolve(null);
      }
    }, timeoutMs);
  });
}

// Direct REST READ API (same-origin cookie OR postMessage se mile activityToken ke sath)
async function readStudentProgress() {
  const parentState = await getStateFromDashboard();
  try {
    const res = await fetch(`${API_BASE}/activities/scorm/state`, {
      method: "GET",
      headers: ACTIVITY_TOKEN ? { Authorization: `Bearer ${ACTIVITY_TOKEN}` } : {},
      credentials: "include",
    });
    const json = await res.json();
    if (json.success) return json.data;
  } catch (e) {
    console.warn("Direct API read skipped, using parent state:", e);
  }
  return parentState ? { variables: parentState, progress: parentState } : null;
}
```

### `GET /api/v1/activities/scorm/state` Response Example:
```json
{
  "success": true,
  "data": {
    "student": {
      "id": 12,
      "fullName": "Manas Rai",
      "classGrade": "Class 1",
      "preferredLanguage": "hi"
    },
    "activity": {
      "id": 5,
      "title": "Class 1 Learning",
      "totalCheckpoints": 3,
      "demoLimit": 1
    },
    "variables": {
      "isSubscribed": false,
      "hasActiveSubscription": false,
      "lang": "hi",
      "languageName": "Hindi",
      "demoLimit": 1,
      "checkpoint": 1,
      "maxCompleted": 0,
      "totalCheckpoints": 3
    },
    "availableLanguages": [
      { "code": "en", "name": "English" },
      { "code": "hi", "name": "Hindi" }
    ],
    "progress": {
      "currentCheckpoint": 1,
      "maxCompletedCheckpoint": 0,
      "isCompleted": false,
      "lastVisitedUrl": "story_content/WebObjects/5uOkQUqQ4Ak/index1.html",
      "lessonLocation": "slide_2",
      "suspendData": "{\"coins\":50}",
      "preferredLanguage": "hi",
      "journeyState": { "lastScore": 10 }
    }
  }
}
```

---

## Step 2: Language, Demo/Full aur Last Link Resume Apply Karein

```javascript
window.addEventListener("DOMContentLoaded", async function () {
  const data = await readStudentProgress();

  // 1. Language save/apply karein ('en', 'hi', 'mr'...)
  const lang = data?.variables?.lang || new URLSearchParams(location.search).get("lang") || "en";
  sessionStorage.setItem("lms_lang", lang);
  if (typeof applyGameLanguage === "function") {
    applyGameLanguage(lang);
  }

  // 2. Demo vs Full Mode check karein
  const isPaid = Boolean(data?.variables?.isSubscribed);
  sessionStorage.setItem("lms_is_subscribed", isPaid ? "1" : "0");

  // 3. Last visited sub-page par resume karein (entry index.html par)
  const lastUrl = data?.progress?.lastVisitedUrl;
  if (lastUrl && !window.location.href.includes(lastUrl)) {
    window.location.href = lastUrl;
  }
});
```

---

## Step 3: Progress Aur Last Link SAVE Karna (Student Session / Save API)

Jab student kisi naye sub-page (`index1.html`, `game/index.html`) par jaye ya stage complete kare:

- **Option A (`window.top.postMessage` — Sabse Aasan, Nested Storyline WebObject me bhi Student Session Khud Use Hota Hai):**
> Note: Har alag HTML sub-page (`index1.html`, `game/index.html`) me `LMS_WIN` declare karna zaroori hai!
```javascript
const LMS_WIN = window.top !== window ? window.top : (window.parent !== window ? window.parent : null);

function saveViaDashboard(payload) {
  if (LMS_WIN) {
    LMS_WIN.postMessage(
      {
        type: "EDUCATION_GAME_SAVE_STATE",
        lastVisitedUrl: payload.lastVisitedUrl,
        lessonLocation: payload.lessonLocation,
        suspendData: payload.suspendData,
        score: payload.score,
        completedCheckpoint: payload.completedCheckpoint,
        nextCheckpoint: payload.nextCheckpoint,
      },
      "*"
    );
  }
}

// Sub-page open hote hi current link LMS DB me save karein
window.addEventListener("DOMContentLoaded", function () {
  saveViaDashboard({
    lastVisitedUrl: window.location.pathname + window.location.search,
    lessonLocation: document.title || "subpage",
  });
});
```

- **Option B (Direct `POST /api/v1/activities/scorm/state` — Sub-pages & Offline/Direct REST ke liye):**
```javascript
async function saveStudentProgress(payload) {
  // Dashboard iframe me hai to postMessage + REST dono support
  if (LMS_WIN && !ACTIVITY_TOKEN) {
    saveViaDashboard(payload);
    return { savedViaParent: true };
  }

  const res = await fetch(`${API_BASE}/activities/scorm/state`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(ACTIVITY_TOKEN ? { Authorization: `Bearer ${ACTIVITY_TOKEN}` } : {}),
    },
    credentials: "include",
    body: JSON.stringify(payload), // { lastVisitedUrl, lessonLocation, suspendData, score, completedCheckpoint, nextCheckpoint }
  });
  const json = await res.json();

  if (json?.data?.subscriptionRequired && LMS_WIN) {
    LMS_WIN.postMessage({ type: "EDUCATION_GAME_SAVE_STATE", ...payload }, "*");
  }
  return json.data;
}
```

### Sub-Pages (`index1.html`, `project_1/index.html`) par:
```javascript
window.addEventListener("DOMContentLoaded", function () {
  saveStudentProgress({
    lastVisitedUrl: window.location.pathname + window.location.search,
    lessonLocation: document.title,
  });
});
```

---

## Step 4 (Shortcut): Ready-Made `doc/lms-bridge.js` Lagayein

Sab kuch automatic handle karne ke liye bas **`doc/lms-bridge.js`** include karein:

```html
<script src="lms-bridge.js"></script>
<script>
  window.addEventListener("DOMContentLoaded", async () => {
    const data = await EduGameBridge.readProgress(); // postMessage + GET API automatic!
    console.log("Lang:", EduGameBridge.state.lang, "Paid:", EduGameBridge.state.isSubscribed);

    await EduGameBridge.saveProgress({
      lastVisitedUrl: window.location.pathname + window.location.search,
      lessonLocation: "slide_1",
    });
  });
</script>
```

---

## Step 5: Native SCORM 1.2 / 2004 (`Articulate Storyline`)

Same-origin `/activities-storage/...` packages ke liye LMS Dashboard khud `window.parent.API` & `window.parent.API_1484_11` deta hai:
- `cmi.core.lesson_location` -> `lesson_location` & `last_visited_url` me save hota hai.
- `cmi.suspend_data` -> `suspend_data` me save hota hai.
- `cmi.comments_from_lms` -> LMS variables (`isSubscribed`, `lang`, `demoLimit`, `checkpoint`, `lastVisitedUrl`) mil jaate hain.
