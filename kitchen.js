function buildVersionCodeFromDate(d) {
  var dateObj = d instanceof Date ? d : new Date();
  var m = (dateObj.getMonth() + 1).toString().padStart(2, "0");
  var day = dateObj.getDate().toString().padStart(2, "0");
  var hh = dateObj.getHours().toString().padStart(2, "0");
  var mm = dateObj.getMinutes().toString().padStart(2, "0");
  var checkChar = String.fromCharCode(65 + ((dateObj.getHours() + dateObj.getMinutes()) % 26));
  return "YT-" + m + day + "-" + hh + mm + "-" + checkChar;
}

var APP_VERSION = buildVersionCodeFromDate(new Date(2026, 11, 13, 17, 8, 0));
var FIREBASE_DB_URL = "https://yaitaem-default-rtdb.asia-southeast1.firebasedatabase.app";
var FIREBASE_APP_CONFIG = {
  apiKey: "AIzaSyChKUrLj3VWLGnJpX2FhmDAbdwTHIUyHSM",
  authDomain: "yaitaem.firebaseapp.com",
  databaseURL: "https://yaitaem-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "yaitaem",
  storageBucket: "yaitaem.firebasestorage.app",
  messagingSenderId: "684082092982",
  appId: "1:684082092982:web:696d55097f3f260490bf17",
  measurementId: "G-CPBEYNJ16N"
};
var VAPID_PUBLIC_KEY = "BCMQOzrFIp_87FL22RAXPTNLhBxz2X7G-GA4v8D_8iky0DR4T_PCW2GzVR3lOMJjmLlu_d6bzRaHBDXdRv3yJo4";

var firebaseMessagingInstance = null;
try {
  if (window.firebase && !firebase.apps.length) {
    firebase.initializeApp(FIREBASE_APP_CONFIG);
  }
  if (window.firebase && firebase.messaging && firebase.messaging.isSupported()) {
    firebaseMessagingInstance = firebase.messaging();
  }
} catch (e) {}

function calculateActualChimeGain(volRatio) {
  var clamped = Math.max(0.3, Math.min(1.0, Number(volRatio) || 1.0));
  var t = (clamped - 0.3) / 0.7;
  return 0.3 * Math.pow(10, t);
}

var CUSTOMER_GROUP_PALETTES = [
  { bg: "#f4f8ff", accent: "#2563eb" },
  { bg: "#f2fbf6", accent: "#059669" },
  { bg: "#fdf6ff", accent: "#9333ea" },
  { bg: "#fff9f0", accent: "#d97706" },
  { bg: "#f2fafe", accent: "#0284c7" },
  { bg: "#fff5f8", accent: "#db2777" }
];

var allOrders = [];
var currentFilter = "active";
var knownBatchIds = {};
var unreadOrderKeys = {};
var unreadReadTimers = {};
var unreadCardObserver = null;
var UNREAD_HOLD_MS = 10000;
var expandedPastDates = {};
var isFirstLoad = true;
var soundEnabled = false;
var userManuallyMuted = false;
var hasPlayedWelcomeChime = false;
var isUnlockInProgress = false;
var audioCtx = null;
var speakingZoneType = null;
var speechQueue = [];
var speechPhraseQueue = [];
var speechPauseTimer = null;
var isSpeakingQueueActive = false;
var isClearingDoneOrders = false;
var lastSpeedPreviewAt = 0;

var clearHoldTimer = null;
var clearCountdownInterval = null;
var activeClearPointerId = null;

var lastUserInteractionAt = Date.now();
var hiddenSinceAt = 0;
var needsWakeRefresh = false;
var IDLE_WAKE_THRESHOLD_MS = 15 * 60 * 1000;
var HARD_RELOAD_SLEEP_MS = 30 * 60 * 1000;

var keepAwakeMinutes = Math.max(0, Math.min(120, Math.round(Number(localStorage.getItem("yt_kitchen_keep_awake_mins") || "0")) || 0));
var screenWakeLockSentinel = null;
var keepAwakeExpireTimer = null;

var incomingChimeQueue = [];
var isChimePlayingNow = false;
var chimeDelayTimer = null;
var lastChimeFinishedAt = 0;
var CHIME_STAGGER_DELAY_MS = 2500;
var lastCustomerChimeAt = {};
var CUSTOMER_CHIME_COOLDOWN_MS = 3 * 60 * 1000;

var activeHoldTimer = null;
var activeHoldBtn = null;
var activeHoldDefaultText = "";

// ตัวแปรสำหรับหน่วงเวลาก่อนขึ้นแถบโหลดทั้งหน้า "บิลรายคน" และหน้า "กำลังทำ"
var activeItemRevertDelayTimer = null;
var activeItemRevertTimer = null;
var activeItemRevertRow = null;
var activeItemRevertPointerId = null;

var activeDishDelayTimer = null;
var activeDishCompleteTimer = null;
var activeDishCompleteRow = null;
var activeDishCompletePointerId = null;
var didJustCompleteDishHold = false;

var DISH_HOLD_START_DELAY_MS = 240;
var DISH_HOLD_FILL_MS = 550;
var REVERT_HOLD_START_DELAY_MS = 240;
var REVERT_HOLD_FILL_MS = 550;

var storedVolRaw = localStorage.getItem("yt_kitchen_volume");
var speechVolume = storedVolRaw !== null ? Number(storedVolRaw) : 1;
if (isNaN(speechVolume) || speechVolume < 0.3 || speechVolume > 1) speechVolume = 1;

var speechRate = Number(localStorage.getItem("yt_kitchen_rate") || "1");
if (isNaN(speechRate) || speechRate < 0.6 || speechRate > 1.5) speechRate = 1;

var autoPlayOrders = localStorage.getItem("yt_kitchen_autoplay") === "1";
var speakZoneCustomerName = localStorage.getItem("yt_kitchen_speak_zone_customer") === "1";

var showRiceZone = localStorage.getItem("yt_kitchen_show_rice") !== "0";
var showNoodleZone = localStorage.getItem("yt_kitchen_show_noodle") !== "0";
if (!showRiceZone && !showNoodleZone) {
  showRiceZone = true;
  showNoodleZone = true;
}

// ==================== Pull-to-Refresh + แถบล่าง GPU 120Hz Native Class Toggle ====================
var gestureStartY = 0;
var gestureTracking = false;
var ptrTopAnchorY = null;
var isPullingRefresh = false;
var pullReadyToTrigger = false;
var isPtrRefreshingNow = false;
var lastStretchStep = 0;
var PTR_TRIGGER_PULL_PX = 66;

var lastDockScrollY = 0;
var dockScrollAccum = 0;
var isDockHiddenState = false;
var dockIdleHideTimer = null;
var cachedDockEl = null;
var DOCK_IDLE_HIDE_DELAY_MS = 2750;

function applyDockVisibility(shouldHide) {
  if (!cachedDockEl) {
    cachedDockEl = document.querySelector(".fb-floating-dock-wrap");
  }
  if (!cachedDockEl) return;

  if (isDockHiddenState !== shouldHide) {
    isDockHiddenState = shouldHide;
    cachedDockEl.classList.toggle("is-dock-hidden", shouldHide);
  }
}

function scheduleDockIdleAutoHide() {
  if (dockIdleHideTimer) {
    clearTimeout(dockIdleHideTimer);
  }
  dockIdleHideTimer = setTimeout(function() {
    dockIdleHideTimer = null;
    if (document.body.classList.contains("modal-open")) return;
    applyDockVisibility(true);
  }, DOCK_IDLE_HIDE_DELAY_MS);
}

function showBottomDockNow() {
  dockScrollAccum = 0;
  applyDockVisibility(false);
  scheduleDockIdleAutoHide();
}

function setupDockAutoHideOnScroll() {
  cachedDockEl = document.querySelector(".fb-floating-dock-wrap");
  lastDockScrollY = Math.max(0, window.scrollY || window.pageYOffset || 0);
  scheduleDockIdleAutoHide();

  window.addEventListener("scroll", function() {
    var curY = Math.max(0, window.scrollY || window.pageYOffset || 0);
    var deltaY = curY - lastDockScrollY;
    lastDockScrollY = curY;

    if (curY <= 16) {
      dockScrollAccum = 0;
      applyDockVisibility(false);
      scheduleDockIdleAutoHide();
      return;
    }

    if ((deltaY > 0 && dockScrollAccum < 0) || (deltaY < 0 && dockScrollAccum > 0)) {
      dockScrollAccum = 0;
    }
    dockScrollAccum += deltaY;

    if (dockScrollAccum > 14 && !isDockHiddenState) {
      dockScrollAccum = 0;
      if (dockIdleHideTimer) {
        clearTimeout(dockIdleHideTimer);
        dockIdleHideTimer = null;
      }
      applyDockVisibility(true);
    } else if (dockScrollAccum < -10) {
      dockScrollAccum = 0;
      applyDockVisibility(false);
      scheduleDockIdleAutoHide();
    } else if (!isDockHiddenState) {
      scheduleDockIdleAutoHide();
    }
  }, { passive: true });
}

// ==================== เลือกเสียงภาษาไทยโทนเดียวที่ชัดเจนที่สุดในเครื่อง ====================
var lockedThaiVoice = null;

function getPreferredThaiVoice() {
  if (!("speechSynthesis" in window)) return null;
  var voices = window.speechSynthesis.getVoices() || [];
  if (lockedThaiVoice) {
    for (var k = 0; k < voices.length; k++) {
      if (voices[k].name === lockedThaiVoice.name && voices[k].lang === lockedThaiVoice.lang) {
        return voices[k];
      }
    }
  }
  var fallbackVoice = null;
  for (var i = 0; i < voices.length; i++) {
    if (voices[i].lang && voices[i].lang.toLowerCase().indexOf("th") === 0) {
      if (!fallbackVoice) fallbackVoice = voices[i];
      if (/kanya|narisa|niwat|siri|google|thai/i.test(voices[i].name || "")) {
        lockedThaiVoice = voices[i];
        return voices[i];
      }
    }
  }
  lockedThaiVoice = fallbackVoice;
  return fallbackVoice;
}

if ("speechSynthesis" in window && typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
  window.speechSynthesis.onvoiceschanged = function() {
    getPreferredThaiVoice();
  };
}

// ==================== ระบบติดตามการมองเห็นรายการใหม่ค้างอย่างน้อย 10 วินาที ====================
function setupUnreadIntersectionObserver() {
  if (!("IntersectionObserver" in window)) return;
  if (unreadCardObserver) {
    unreadCardObserver.disconnect();
  }
  unreadCardObserver = new IntersectionObserver(function(entries) {
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var key = entry.target.getAttribute("data-order-key");
      if (!key || !unreadOrderKeys[key]) continue;

      if (entry.isIntersecting && !document.hidden) {
        if (!unreadReadTimers[key]) {
          unreadReadTimers[key] = setTimeout((function(targetKey) {
            return function() {
              markOrderAsRead(targetKey);
            };
          })(key), UNREAD_HOLD_MS);
        }
      } else {
        if (unreadReadTimers[key]) {
          clearTimeout(unreadReadTimers[key]);
          delete unreadReadTimers[key];
        }
      }
    }
  }, {
    threshold: 0.35
  });
}

function markOrderAsRead(orderKey) {
  if (unreadReadTimers[orderKey]) {
    clearTimeout(unreadReadTimers[orderKey]);
    delete unreadReadTimers[orderKey];
  }
  if (!unreadOrderKeys[orderKey]) return;
  delete unreadOrderKeys[orderKey];

  var rowEls = document.querySelectorAll('.kds-dish-row[data-order-key="' + orderKey + '"]');
  for (var i = 0; i < rowEls.length; i++) {
    var row = rowEls[i];
    row.classList.remove("is-unread");
    var tagEl = row.querySelector(".row-unread-tag");
    if (tagEl && tagEl.parentNode) {
      tagEl.parentNode.removeChild(tagEl);
    }
    if (unreadCardObserver) {
      unreadCardObserver.unobserve(row);
    }
  }
}

function syncForegroundStateToServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  var payload = {
    type: "KITCHEN_APP_STATE",
    isVisible: !document.hidden,
    isSpeakingOrChiming: Boolean(isChimePlayingNow || isSpeakingQueueActive),
    soundEnabled: Boolean(soundEnabled),
    updatedAt: Date.now()
  };
  try {
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage(payload);
    }
    navigator.serviceWorker.ready.then(function(reg) {
      if (reg && reg.active) {
        reg.active.postMessage(payload);
      }
    }).catch(function() {});
  } catch (e) {}
}

// ==================== ระบบรับแจ้งเตือนตอนปิดหน้าจอ (PWA Push) ====================
function isRunningAsStandaloneApp() {
  return (window.navigator && window.navigator.standalone === true) ||
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
}

function isAppleMobileDevice() {
  var ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function setPushGuideMessage(text) {
  var box = document.getElementById("pushGuideBanner");
  if (!box) return;
  if (!text) {
    box.classList.remove("is-visible");
    box.innerText = "";
  } else {
    box.innerText = text;
    box.classList.add("is-visible");
  }
}

function updatePushButtonUI() {
  var btn = document.getElementById("pushEnableBtn");
  var settingsDot = document.getElementById("settingsAlertDot");
  if (!btn) return;

  var isReady = false;

  if (isAppleMobileDevice() && !isRunningAsStandaloneApp()) {
    btn.className = "btn-push-status is-warn";
    btn.innerText = "📲 เพิ่มลงหน้าจอโฮมก่อนเปิดแจ้งเตือน";
  } else if (!("Notification" in window)) {
    btn.className = "btn-push-status is-warn";
    btn.innerText = "🔕 อุปกรณ์ไม่รองรับ Push";
  } else if (Notification.permission === "granted" && localStorage.getItem("yt_kitchen_fcm_token")) {
    btn.className = "btn-push-status is-ready";
    btn.innerText = "🔔 แจ้งเตือนตอนปิดหน้าจอพร้อมแล้ว";
    setPushGuideMessage("");
    isReady = true;
  } else if (Notification.permission === "denied") {
    btn.className = "btn-push-status is-warn";
    btn.innerText = "🔕 ถูกบล็อกแจ้งเตือนในเครื่อง";
  } else {
    btn.className = "btn-push-status";
    btn.innerText = "🔔 เปิดแจ้งเตือนตอนปิดหน้าจอ";
  }

  if (settingsDot) {
    settingsDot.classList.toggle("is-visible", !isReady);
  }
}

function saveKitchenDeviceToken(token) {
  if (!token) return;
  localStorage.setItem("yt_kitchen_fcm_token", token);
  var tokenKey = token.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  var payload = {
    token: token,
    updatedAt: Date.now(),
    platform: navigator.platform || "unknown",
    standalone: isRunningAsStandaloneApp()
  };
  fetch(FIREBASE_DB_URL + "/kitchenPushTokens/" + tokenKey + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }).catch(function() {});
}

function registerKitchenServiceWorkerAndToken() {
  if (!("serviceWorker" in navigator) || !firebaseMessagingInstance) return;
  navigator.serviceWorker.register("./sw-kitchen.js")
    .then(function(swReg) {
      if (swReg && typeof swReg.update === "function") {
        swReg.update().catch(function() {});
      }
      syncForegroundStateToServiceWorker();
      return firebaseMessagingInstance.getToken({
        vapidKey: VAPID_PUBLIC_KEY,
        serviceWorkerRegistration: swReg
      });
    })
    .then(function(currentToken) {
      if (currentToken) {
        saveKitchenDeviceToken(currentToken);
      }
      updatePushButtonUI();
    })
    .catch(function() {
      updatePushButtonUI();
    });
}

function enableBackgroundPushNotification() {
  if (isAppleMobileDevice() && !isRunningAsStandaloneApp()) {
    setPushGuideMessage("วิธีเปิดแจ้งเตือนตอนปิดจอสำหรับ iPhone / iPad: กดปุ่ม แชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น) ด้านล่างของ Safari แล้วเลือก 'เพิ่มไปยังหน้าจอโฮม' จากนั้นเปิดแอปจากไอคอนบนหน้าโฮมแล้วกดปุ่มนี้อีกครั้งครับ");
    return;
  }

  if (!("Notification" in window)) {
    setPushGuideMessage("เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนตอนปิดหน้าจอครับ");
    return;
  }

  if (Notification.permission === "denied") {
    setPushGuideMessage("การแจ้งเตือนถูกปิดกั้นไว้ กรุณาเข้าไปเปิดสิทธิ์แจ้งเตือนของแอป 'จอครัว ร้านยายแต้ม' ในเมนู การตั้งค่า (Settings) ของเครื่องครับ");
    return;
  }

  Notification.requestPermission().then(function(permission) {
    if (permission === "granted") {
      setPushGuideMessage("");
      registerKitchenServiceWorkerAndToken();
    } else {
      updatePushButtonUI();
    }
  }).catch(function() {});
}

if (firebaseMessagingInstance) {
  firebaseMessagingInstance.onMessage(function() {
    syncForegroundStateToServiceWorker();
    fetchOrdersFromFirebase();
  });
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", function(event) {
    if (event.data && event.data.type === "PLAY_KITCHEN_CHIME") {
      unlockAudioCore(true, false);
      fetchOrdersFromFirebase();
    }
  });
}

function initSettingsUI() {
  setupUnreadIntersectionObserver();
  setupPullToRefresh();
  setupDockAutoHideOnScroll();

  var volSlider = document.getElementById("volumeSlider");
  var volLabel = document.getElementById("volumeLabel");
  var spdSlider = document.getElementById("speedSlider");
  var spdLabel = document.getElementById("speedLabel");
  var autoToggle = document.getElementById("autoPlayToggle");
  var speakCustToggle = document.getElementById("speakZoneCustomerToggle");
  var riceZoneToggle = document.getElementById("showRiceZoneToggle");
  var noodleZoneToggle = document.getElementById("showNoodleZoneToggle");
  var verBadge = document.getElementById("appVersionBadge");

  var volPct = Math.max(30, Math.min(100, Math.round(speechVolume * 100)));
  if (volSlider) volSlider.value = volPct;
  if (volLabel) volLabel.innerText = volPct + "%";

  if (spdSlider) spdSlider.value = speechRate.toFixed(1);
  if (spdLabel) spdLabel.innerText = formatSpeedLabel(speechRate);

  updateKeepAwakeUI();
  updatePushButtonUI();
  updateClearDoneButtonState();
  syncForegroundStateToServiceWorker();

  if (autoToggle) autoToggle.checked = autoPlayOrders;
  if (speakCustToggle) speakCustToggle.checked = speakZoneCustomerName;
  if (riceZoneToggle) riceZoneToggle.checked = showRiceZone;
  if (noodleZoneToggle) noodleZoneToggle.checked = showNoodleZone;
  if (verBadge) verBadge.innerText = APP_VERSION;

  if ("Notification" in window && Notification.permission === "granted") {
    registerKitchenServiceWorkerAndToken();
  }

  unlockAudioCore(!hasPlayedWelcomeChime, true);
  setTimeout(function() {
    if (!soundEnabled && !userManuallyMuted) {
      unlockAudioCore(!hasPlayedWelcomeChime, true);
    }
  }, 350);
}

// ==================== เสียงเอฟเฟกต์ยืดหยุ่นตามระยะดึง + เปลี่ยนโหมด + รีเฟรช ====================
function playElasticStretchTick(stepLevel) {
  if (!soundEnabled || speechVolume <= 0) return;

  function runTick(ctx) {
    if (!ctx) return;
    var now = ctx.currentTime + 0.002;
    var gainScale = Math.min(0.75, calculateActualChimeGain(speechVolume) * 0.28);

    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(gainScale, now);
    masterGain.connect(ctx.destination);

    var baseFreq = 280 + (stepLevel * 85);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + 0.048);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.38, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(g);
    g.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.065);
  }

  try {
    var ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === "running") {
      runTick(ctx);
    } else if (typeof ctx.resume === "function") {
      ctx.resume().then(function() {
        runTick(ctx);
      }).catch(function() {});
    }
  } catch (e) {}
}

function playUiFeedbackTone(toneType) {
  if (!soundEnabled || speechVolume <= 0) return;

  function runTone(ctx) {
    if (!ctx) return;
    var now = ctx.currentTime + 0.005;
    var gainScale = Math.min(1.15, calculateActualChimeGain(speechVolume) * 0.42);

    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(gainScale, now);
    masterGain.connect(ctx.destination);

    if (toneType === "refresh") {
      var notes = [
        { freq: 523.25, start: 0.00, dur: 0.10, vol: 0.44 },
        { freq: 783.99, start: 0.07, dur: 0.18, vol: 0.50 }
      ];
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        g.gain.setValueAtTime(0.0001, now + n.start);
        g.gain.exponentialRampToValueAtTime(n.vol, now + n.start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.015);
      }
    } else {
      var clickOsc = ctx.createOscillator();
      var clickGain = ctx.createGain();
      clickOsc.type = "sine";
      clickOsc.frequency.setValueAtTime(460, now);
      clickOsc.frequency.exponentialRampToValueAtTime(620, now + 0.055);

      clickGain.gain.setValueAtTime(0.0001, now);
      clickGain.gain.exponentialRampToValueAtTime(0.45, now + 0.01);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      clickOsc.connect(clickGain);
      clickGain.connect(masterGain);

      clickOsc.start(now);
      clickOsc.stop(now + 0.085);
    }
  }

  try {
    var ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === "running") {
      runTone(ctx);
    } else if (typeof ctx.resume === "function") {
      ctx.resume().then(function() {
        runTone(ctx);
      }).catch(function() {});
    }
  } catch (e) {}
}

// ==================== ระบบดึงลงเพื่อรีเฟรช (ระยะคงที่สม่ำเสมอทุกครั้ง) ====================
function setupPullToRefresh() {
  var slotEl = document.getElementById("pullRefreshSlot");
  var circleEl = document.getElementById("pullRefreshCircle");
  var svgEl = document.getElementById("pullRefreshSpinner");

  function resetPullSlot() {
    if (!slotEl) return;
    slotEl.classList.add("is-snapping");
    slotEl.classList.remove("is-active", "is-ready", "is-refreshing");
    slotEl.style.height = "0px";
    if (circleEl) {
      circleEl.style.transform = "scale(0.55)";
    }
    if (svgEl) {
      svgEl.style.transform = "rotate(0deg)";
    }
    lastStretchStep = 0;
  }

  document.addEventListener("touchstart", function(ev) {
    if (document.body.classList.contains("modal-open")) return;
    if (activeHoldTimer || activeItemRevertTimer || activeItemRevertDelayTimer || activeDishCompleteTimer || activeDishDelayTimer || isPtrRefreshingNow) return;
    if (!ev.touches || ev.touches.length !== 1) return;

    gestureStartY = ev.touches[0].clientY;
    var scrollTop = window.scrollY || window.pageYOffset || 0;
    ptrTopAnchorY = scrollTop <= 1 ? gestureStartY : null;
    gestureTracking = true;
    isPullingRefresh = false;
    pullReadyToTrigger = false;
    lastStretchStep = 0;
  }, { passive: true });

  document.addEventListener("touchmove", function(ev) {
    if (!gestureTracking || !ev.touches || ev.touches.length !== 1) return;
    if (document.body.classList.contains("modal-open")) return;

    var curY = ev.touches[0].clientY;
    var scrollTop = window.scrollY || window.pageYOffset || 0;

    if (scrollTop <= 1 && ptrTopAnchorY === null) {
      ptrTopAnchorY = curY;
    } else if (scrollTop > 2 && !isPullingRefresh) {
      ptrTopAnchorY = null;
      return;
    }

    if (ptrTopAnchorY === null) return;
    var dy = curY - ptrTopAnchorY;

    if (scrollTop <= 1 && dy > 6) {
      isPullingRefresh = true;
      showBottomDockNow();

      if (!soundEnabled) {
        unlockAudioCore(false, false);
      }

      var rawPull = dy - 6;
      var progress = Math.min(1, rawPull / PTR_TRIGGER_PULL_PX);
      var elasticHeight = Math.round(progress * 58 + Math.max(0, rawPull - PTR_TRIGGER_PULL_PX) * 0.22);
      elasticHeight = Math.min(76, elasticHeight);

      var currentStep = Math.floor(progress * 4);
      if (currentStep > lastStretchStep) {
        lastStretchStep = currentStep;
        playElasticStretchTick(currentStep);
      }

      if (slotEl) {
        slotEl.classList.remove("is-snapping");
        slotEl.classList.add("is-active");
        slotEl.style.height = elasticHeight + "px";

        if (circleEl) {
          var scaleVal = 0.55 + (0.45 * progress);
          circleEl.style.transform = "scale(" + scaleVal.toFixed(2) + ")";
        }
        if (svgEl) {
          var degVal = Math.round(progress * 270);
          svgEl.style.transform = "rotate(" + degVal + "deg)";
        }

        if (progress >= 1) {
          pullReadyToTrigger = true;
          slotEl.classList.add("is-ready");
        } else {
          pullReadyToTrigger = false;
          slotEl.classList.remove("is-ready");
        }
      }
    }
  }, { passive: true });

  document.addEventListener("touchend", function() {
    if (!gestureTracking) return;
    gestureTracking = false;
    ptrTopAnchorY = null;

    if (!isPullingRefresh) return;
    isPullingRefresh = false;

    if (pullReadyToTrigger && !isPtrRefreshingNow) {
      pullReadyToTrigger = false;
      isPtrRefreshingNow = true;

      userManuallyMuted = false;
      hasPlayedWelcomeChime = true;
      unlockAudioCore(false, false);
      setTimeout(function() {
        playUiFeedbackTone("refresh");
      }, 30);

      if (slotEl) {
        slotEl.classList.add("is-snapping", "is-active", "is-refreshing");
        slotEl.classList.remove("is-ready");
        slotEl.style.height = "58px";
        if (circleEl) {
          circleEl.style.transform = "scale(1)";
        }
        if (svgEl) {
          svgEl.style.transform = "";
        }
      }
      fetchOrdersFromFirebase();
      setTimeout(function() {
        isPtrRefreshingNow = false;
        resetPullSlot();
      }, 620);
    } else {
      resetPullSlot();
    }
  }, { passive: true });
}

// เปิด-ปิดการแสดงหมวดข้าว / หมวดก๋วยเตี๋ยว
function onZoneVisibilityToggleChange(zoneKey, isChecked) {
  if (zoneKey === "rice") {
    showRiceZone = Boolean(isChecked);
    if (!showRiceZone && !showNoodleZone) {
      showNoodleZone = true;
      var noodleEl = document.getElementById("showNoodleZoneToggle");
      if (noodleEl) noodleEl.checked = true;
    }
  } else if (zoneKey === "noodle") {
    showNoodleZone = Boolean(isChecked);
    if (!showNoodleZone && !showRiceZone) {
      showRiceZone = true;
      var riceEl = document.getElementById("showRiceZoneToggle");
      if (riceEl) riceEl.checked = true;
    }
  }

  localStorage.setItem("yt_kitchen_show_rice", showRiceZone ? "1" : "0");
  localStorage.setItem("yt_kitchen_show_noodle", showNoodleZone ? "1" : "0");
  renderOrders();
}

// ==================== จัดการเปิดจอค้างไว้ ====================
function updateKeepAwakeUI() {
  var btns = document.querySelectorAll("#keepAwakeOptions .btn-awake-opt");
  for (var i = 0; i < btns.length; i++) {
    var m = Number(btns[i].getAttribute("data-mins"));
    btns[i].classList.toggle("is-selected", m === keepAwakeMinutes);
  }
}

function releaseScreenWakeLock() {
  if (keepAwakeExpireTimer) {
    clearTimeout(keepAwakeExpireTimer);
    keepAwakeExpireTimer = null;
  }
  if (screenWakeLockSentinel) {
    try {
      screenWakeLockSentinel.release();
    } catch (e) {}
    screenWakeLockSentinel = null;
  }
}

function refreshScreenWakeLockTimer() {
  if (keepAwakeMinutes <= 0) {
    releaseScreenWakeLock();
    return;
  }

  if (keepAwakeExpireTimer) {
    clearTimeout(keepAwakeExpireTimer);
  }

  keepAwakeExpireTimer = setTimeout(function() {
    if (screenWakeLockSentinel) {
      try {
        screenWakeLockSentinel.release();
      } catch (e) {}
      screenWakeLockSentinel = null;
    }
  }, keepAwakeMinutes * 60 * 1000);

  if (!screenWakeLockSentinel && "wakeLock" in navigator && !document.hidden) {
    navigator.wakeLock.request("screen").then(function(sentinel) {
      screenWakeLockSentinel = sentinel;
      sentinel.addEventListener("release", function() {
        if (screenWakeLockSentinel === sentinel) {
          screenWakeLockSentinel = null;
        }
      });
    }).catch(function() {});
  }
}

function setKeepAwakeMinutes(mins) {
  var parsed = Math.round(Number(mins) || 0);
  keepAwakeMinutes = Math.max(0, Math.min(120, parsed));
  localStorage.setItem("yt_kitchen_keep_awake_mins", String(keepAwakeMinutes));
  updateKeepAwakeUI();
  if (keepAwakeMinutes > 0) {
    refreshScreenWakeLockTimer();
  } else {
    releaseScreenWakeLock();
  }
}

function formatSpeedLabel(rateVal) {
  var r = Number(rateVal);
  if (Math.abs(r - 1.0) < 0.05) return "ปกติ (1.0x)";
  if (r < 1.0) return "ช้า (" + r.toFixed(1) + "x)";
  return "เร็ว (" + r.toFixed(1) + "x)";
}

function forceReloadPageNow() {
  try {
    var url = new URL(window.location.href);
    url.searchParams.set("v", String(Date.now()));
    window.location.replace(url.toString());
  } catch (e) {
    window.location.reload(true);
  }
}

function openSettingsModal() {
  var backdrop = document.getElementById("settingsModalBackdrop");
  var btn = document.getElementById("settingsCornerBtn");
  if (!backdrop) return;
  document.body.classList.add("modal-open");
  backdrop.classList.add("is-visible");
  if (btn) btn.classList.add("is-open");
  updateClearDoneButtonState();
  updatePushButtonUI();
}

function closeSettingsModal() {
  var backdrop = document.getElementById("settingsModalBackdrop");
  var btn = document.getElementById("settingsCornerBtn");
  cancelClearDoneHold(false);
  document.body.classList.remove("modal-open");
  if (backdrop) backdrop.classList.remove("is-visible");
  if (btn) btn.classList.remove("is-open");
  scheduleDockIdleAutoHide();
}

function onSettingsBackdropClick(ev) {
  if (ev && ev.target && ev.target.id === "settingsModalBackdrop") {
    closeSettingsModal();
  }
}

// เช็กว่ามีบิลที่ทำเสร็จแล้ว หรือ บิลของวันที่ผ่านมา (เก่ากว่าวันนี้) ที่ต้องล้างหรือไม่
function isOrderEligibleForClear(ord, todayKey) {
  if (!ord) return false;
  if (ord.status === "done") return true;
  var dk = ord._dateKey || getOrderDateKey(ord);
  if (dk && dk < todayKey) return true;
  return false;
}

function updateClearDoneButtonState() {
  var clearBtn = document.getElementById("clearDoneOrdersBtn");
  if (!clearBtn) return;
  var labelEl = clearBtn.querySelector(".clear-btn-label");

  if (isClearingDoneOrders) {
    clearBtn.disabled = true;
    if (labelEl) labelEl.innerText = "กำลังล้างรายการ...";
    return;
  }

  var todayKey = getTodayDateKey();
  var hasClearableOrders = allOrders.some(function(ord) {
    return isOrderEligibleForClear(ord, todayKey);
  });
  clearBtn.disabled = !hasClearableOrders;
  if (!clearHoldTimer && labelEl) {
    labelEl.innerText = "ล้างรายการที่ทำเสร็จแล้ว";
  }
}

function startClearDoneHold(btnEl, ev) {
  if (!btnEl || btnEl.disabled || isClearingDoneOrders) return;
  if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
  cancelClearDoneHold(false);

  if (ev && ev.pointerId !== undefined) {
    activeClearPointerId = ev.pointerId;
    try {
      btnEl.setPointerCapture(ev.pointerId);
    } catch (e) {}
  }

  var labelEl = btnEl.querySelector(".clear-btn-label");
  var secsLeft = 3;
  if (labelEl) {
    labelEl.innerText = "กดค้าง " + secsLeft + " วิ เพื่อล้าง...";
  }

  void btnEl.offsetWidth;
  btnEl.classList.add("is-holding");

  clearCountdownInterval = setInterval(function() {
    secsLeft -= 1;
    if (secsLeft > 0 && labelEl) {
      labelEl.innerText = "กดค้าง " + secsLeft + " วิ เพื่อล้าง...";
    }
  }, 1000);

  clearHoldTimer = setTimeout(function() {
    cancelClearDoneHold(true);
    clearCompletedKitchenOrders();
  }, 3000);
}

function checkClearDoneMove(btnEl, ev) {
  if (!clearHoldTimer || !btnEl || !ev) return;
  var rect = btnEl.getBoundingClientRect();
  var margin = 30;
  var isOutside =
    ev.clientX < rect.left - margin ||
    ev.clientX > rect.right + margin ||
    ev.clientY < rect.top - margin ||
    ev.clientY > rect.bottom + margin;

  if (isOutside) {
    cancelClearDoneHold(false, ev);
  }
}

function cancelClearDoneHold(isCompleted, ev) {
  if (clearCountdownInterval) {
    clearInterval(clearCountdownInterval);
    clearCountdownInterval = null;
  }
  if (clearHoldTimer) {
    clearTimeout(clearHoldTimer);
    clearHoldTimer = null;
  }
  var clearBtn = document.getElementById("clearDoneOrdersBtn");
  if (clearBtn) {
    if (activeClearPointerId !== null) {
      try {
        clearBtn.releasePointerCapture(activeClearPointerId);
      } catch (e) {}
      activeClearPointerId = null;
    }
    clearBtn.classList.remove("is-holding");
    if (!isCompleted) {
      var labelEl = clearBtn.querySelector(".clear-btn-label");
      if (labelEl) {
        labelEl.innerText = "ล้างรายการที่ทำเสร็จแล้ว";
      }
    }
  }
}

function clearCompletedKitchenOrders() {
  if (isClearingDoneOrders) return;

  var todayKey = getTodayDateKey();
  var ordersToClear = allOrders.filter(function(ord) {
    return isOrderEligibleForClear(ord, todayKey);
  });

  if (ordersToClear.length === 0) {
    updateClearDoneButtonState();
    return;
  }

  isClearingDoneOrders = true;
  updateClearDoneButtonState();

  var clearKeyMap = {};
  var deletePromises = ordersToClear.map(function(ord) {
    clearKeyMap[ord._key] = true;
    delete knownBatchIds[ord._key];
    delete unreadOrderKeys[ord._key];
    return fetch(FIREBASE_DB_URL + "/orders/" + ord._key + ".json", {
      method: "DELETE"
    }).catch(function() {});
  });

  Promise.all(deletePromises).then