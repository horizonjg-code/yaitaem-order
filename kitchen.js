function buildVersionCodeFromDate(d) {
  var dateObj = d instanceof Date ? d : new Date();
  var m = (dateObj.getMonth() + 1).toString().padStart(2, "0");
  var day = dateObj.getDate().toString().padStart(2, "0");
  var hh = dateObj.getHours().toString().padStart(2, "0");
  var mm = dateObj.getMinutes().toString().padStart(2, "0");
  var checkChar = String.fromCharCode(65 + ((dateObj.getHours() + dateObj.getMinutes()) % 26));
  return "YT-" + m + day + "-" + hh + mm + "-" + checkChar;
}

var APP_VERSION = buildVersionCodeFromDate(new Date(2026, 11, 13, 9, 13, 0));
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

var activeItemRevertTimer = null;
var activeItemRevertRow = null;
var activeItemRevertPointerId = null;

var storedVolRaw = localStorage.getItem("yt_kitchen_volume");
var speechVolume = storedVolRaw !== null ? Number(storedVolRaw) : 1;
if (isNaN(speechVolume) || speechVolume < 0.3 || speechVolume > 1) speechVolume = 1;

var speechRate = Number(localStorage.getItem("yt_kitchen_rate") || "1");
if (isNaN(speechRate) || speechRate < 0.6 || speechRate > 1.5) speechRate = 1;

var autoPlayOrders = localStorage.getItem("yt_kitchen_autoplay") === "1";
var speakZoneCustomerName = localStorage.getItem("yt_kitchen_speak_zone_customer") !== "0";

var showRiceZone = localStorage.getItem("yt_kitchen_show_rice") !== "0";
var showNoodleZone = localStorage.getItem("yt_kitchen_show_noodle") !== "0";
if (!showRiceZone && !showNoodleZone) {
  showRiceZone = true;
  showNoodleZone = true;
}

// ==================== ตัวแปรสำหรับ Pull-to-Refresh แบบยืดหยุ่นและปัดซ้าย-ขวา ====================
var gestureStartX = 0;
var gestureStartY = 0;
var gestureTracking = false;
var isPullingRefresh = false;
var pullReadyToTrigger = false;
var isPtrRefreshingNow = false;
var lastStretchStep = 0;

// ==================== เลือกเสียงภาษาไทยในเครื่องให้อัตโนมัติ ====================
function getPreferredThaiVoice() {
  if (!("speechSynthesis" in window)) return null;
  var voices = window.speechSynthesis.getVoices() || [];
  for (var i = 0; i < voices.length; i++) {
    if (voices[i].lang && voices[i].lang.toLowerCase().indexOf("th") === 0) {
      return voices[i];
    }
  }
  return null;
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
  setupPullAndSwipeGestures();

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
    var gainScale = Math.min(0.65, calculateActualChimeGain(speechVolume) * 0.22);

    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(gainScale, now);
    masterGain.connect(ctx.destination);

    var baseFreq = 260 + (stepLevel * 75);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.045);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.35, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(g);
    g.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.06);
  }

  try {
    var ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === "running") {
      runTick(ctx);
    }
  } catch (e) {}
}

function playUiFeedbackTone(toneType) {
  if (!soundEnabled || speechVolume <= 0) return;

  function runTone(ctx) {
    if (!ctx) return;
    var now = ctx.currentTime + 0.005;
    var gainScale = Math.min(1.0, calculateActualChimeGain(speechVolume) * 0.35);

    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(gainScale, now);
    masterGain.connect(ctx.destination);

    if (toneType === "refresh") {
      var notes = [
        { freq: 523.25, start: 0.00, dur: 0.09, vol: 0.38 },
        { freq: 783.99, start: 0.07, dur: 0.16, vol: 0.44 }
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

// ==================== ระบบดึงลงเพื่อรีเฟรชแบบดันเนื้อหาลง (ไม่ลอยบังกล่องด้านบน) + ปัดซ้าย-ขวา ====================
function setupPullAndSwipeGestures() {
  var slotEl = document.getElementById("pullRefreshSlot");
  var circleEl = document.getElementById("pullRefreshCircle");

  function resetPullSlot() {
    if (!slotEl) return;
    slotEl.classList.add("is-snapping");
    slotEl.classList.remove("is-active", "is-ready", "is-refreshing");
    slotEl.style.height = "0px";
    if (circleEl) {
      circleEl.style.transform = "scale(0.6)";
    }
    lastStretchStep = 0;
  }

  document.addEventListener("touchstart", function(ev) {
    if (document.body.classList.contains("modal-open")) return;
    if (activeHoldTimer || activeItemRevertTimer || isPtrRefreshingNow) return;
    if (!ev.touches || ev.touches.length !== 1) return;

    gestureStartX = ev.touches[0].clientX;
    gestureStartY = ev.touches[0].clientY;
    gestureTracking = true;
    isPullingRefresh = false;
    pullReadyToTrigger = false;
    lastStretchStep = 0;
  }, { passive: true });

  document.addEventListener("touchmove", function(ev) {
    if (!gestureTracking || !ev.touches || ev.touches.length !== 1) return;
    if (document.body.classList.contains("modal-open")) return;

    var curX = ev.touches[0].clientX;
    var curY = ev.touches[0].clientY;
    var dx = curX - gestureStartX;
    var dy = curY - gestureStartY;

    var scrollTop = window.scrollY || window.pageYOffset || 0;

    if (scrollTop <= 2 && dy > 14 && Math.abs(dy) > Math.abs(dx) * 1.35) {
      isPullingRefresh = true;
      // คำนวณแรงยืดแบบหนืดๆ (Rubber-band effect) ดันเนื้อหาลงด้านล่างโดยไม่บังหัวข้อ
      var rawPull = dy - 14;
      var elasticHeight = Math.min(76, Math.round(Math.pow(rawPull, 0.82) * 1.45));
      var progress = Math.min(1, elasticHeight / 58);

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
          var scaleVal = 0.65 + (0.35 * progress);
          circleEl.style.transform = "scale(" + scaleVal.toFixed(2) + ")";
        }

        if (elasticHeight >= 56) {
          pullReadyToTrigger = true;
          slotEl.classList.add("is-ready");
        } else {
          pullReadyToTrigger = false;
          slotEl.classList.remove("is-ready");
        }
      }
    }
  }, { passive: true });

  document.addEventListener("touchend", function(ev) {
    if (!gestureTracking) return;
    gestureTracking = false;

    if (isPullingRefresh) {
      isPullingRefresh = false;
      if (pullReadyToTrigger && !isPtrRefreshingNow) {
        pullReadyToTrigger = false;
        isPtrRefreshingNow = true;
        playUiFeedbackTone("refresh");

        if (slotEl) {
          slotEl.classList.add("is-snapping", "is-active", "is-refreshing");
          slotEl.classList.remove("is-ready");
          slotEl.style.height = "58px";
          if (circleEl) {
            circleEl.style.transform = "scale(1)";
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
      return;
    }

    // ปัดซ้ายหรือขวาทั้งหน้าจอเพื่อสลับโหมดวนลูปพร้อมเสียงคลิก
    if (document.body.classList.contains("modal-open")) return;
    if (activeHoldTimer || activeItemRevertTimer) return;
    if (!ev.changedTouches || ev.changedTouches.length === 0) return;

    var endX = ev.changedTouches[0].clientX;
    var endY = ev.changedTouches[0].clientY;
    var deltaX = endX - gestureStartX;
    var deltaY = endY - gestureStartY;

    if (Math.abs(deltaX) >= 72 && Math.abs(deltaX) > Math.abs(deltaY) * 1.6) {
      var nextMode = (currentFilter === "active") ? "done" : "active";
      var targetBtn = document.querySelector('.fb-nav-pill[data-filter="' + nextMode + '"]');
      setFilter(nextMode, targetBtn, true);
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

function manualRefreshOrders() {
  var btn = document.getElementById("refreshCornerBtn");
  if (btn) {
    btn.classList.remove("is-spinning");
    void btn.offsetWidth;
    btn.classList.add("is-spinning");
  }
  playUiFeedbackTone("refresh");
  setTimeout(forceReloadPageNow, 250);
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
}

function onSettingsBackdropClick(ev) {
  if (ev && ev.target && ev.target.id === "settingsModalBackdrop") {
    closeSettingsModal();
  }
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

  var hasDoneOrders = allOrders.some(function(ord) {
    return ord && ord.status === "done";
  });
  clearBtn.disabled = !hasDoneOrders;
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

  var doneOrders = allOrders.filter(function(ord) {
    return ord && ord.status === "done";
  });

  if (doneOrders.length === 0) {
    updateClearDoneButtonState();
    return;
  }

  isClearingDoneOrders = true;
  updateClearDoneButtonState();

  var doneKeyMap = {};
  var deletePromises = doneOrders.map(function(ord) {
    doneKeyMap[ord._key] = true;
    delete knownBatchIds[ord._key];
    delete unreadOrderKeys[ord._key];
    return fetch(FIREBASE_DB_URL + "/orders/" + ord._key + ".json", {
      method: "DELETE"
    }).catch(function() {});
  });

  Promise.all(deletePromises).then(function() {
    allOrders = allOrders.filter(function(ord) {
      return !doneKeyMap[ord._key];
    });
    expandedPastDates = {};
    isClearingDoneOrders = false;
    playActionChimeEffect("complete");
    renderOrders();
  });
}

function onVolumeSliderInput(val) {
  var pct = Math.max(30, Math.min(100, Number(val)));
  speechVolume = pct / 100;
  localStorage.setItem("yt_kitchen_volume", String(speechVolume));
  var volLabel = document.getElementById("volumeLabel");
  if (volLabel) volLabel.innerText = pct + "%";
}

function previewChimeSetting() {
  if (!soundEnabled) {
    unlockAudioCore(true, false);
    return;
  }
  playSingleChimeOnce(null);
}

function onSpeedSliderInput(val) {
  speechRate = Math.max(0.6, Math.min(1.5, Number(val)));
  localStorage.setItem("yt_kitchen_rate", String(speechRate));
  var spdLabel = document.getElementById("speedLabel");
  if (spdLabel) spdLabel.innerText = formatSpeedLabel(speechRate);
}

function onAutoPlayToggleChange(isChecked) {
  autoPlayOrders = Boolean(isChecked);
  localStorage.setItem("yt_kitchen_autoplay", autoPlayOrders ? "1" : "0");
}

function onSpeakZoneCustomerToggleChange(isChecked) {
  speakZoneCustomerName = Boolean(isChecked);
  localStorage.setItem("yt_kitchen_speak_zone_customer", speakZoneCustomerName ? "1" : "0");
}

function previewVoiceSetting(sampleText) {
  var nowMs = Date.now();
  if (nowMs - lastSpeedPreviewAt < 250) return;
  lastSpeedPreviewAt = nowMs;

  if (!soundEnabled) {
    soundEnabled = true;
    userManuallyMuted = false;
    updateSoundUI();
    syncForegroundStateToServiceWorker();
  }

  if (!("speechSynthesis" in window)) return;
  try {
    speechQueue = [];
    speechPhraseQueue = [];
    if (speechPauseTimer) {
      clearTimeout(speechPauseTimer);
      speechPauseTimer = null;
    }
    isSpeakingQueueActive = false;
    speakingZoneType = null;

    window.speechSynthesis.cancel();

    setTimeout(function() {
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        var utter = new SpeechSynthesisUtterance(sampleText || "ทดสอบความเร็วเสียง");
        utter.lang = "th-TH";
        var thVoice = getPreferredThaiVoice();
        if (thVoice) utter.voice = thVoice;
        utter.volume = 1.0;
        utter.rate = speechRate;
        window.speechSynthesis.speak(utter);
      } catch (err) {}
    }, 60);
  } catch (e) {}
}

// ==================== ระบบเสียงระฆังและคิวเสียงแจ้งเตือนรายคน ====================
function getOrCreateAudioContext() {
  var AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx || audioCtx.state === "closed") {
    audioCtx = new AudioContextClass();
  }
  return audioCtx;
}

function playActionChimeEffect(effectType) {
  if (!soundEnabled || speechVolume <= 0) return;

  function runEffectWithContext(ctx) {
    if (!ctx) return;
    var now = ctx.currentTime + 0.01;
    var baseGain = Math.min(1.6, calculateActualChimeGain(speechVolume) * 0.58);

    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(baseGain, now);
    masterGain.connect(ctx.destination);

    if (effectType === "reopen") {
      var reopenTones = [
        { freq: 349.23, start: 0.00, dur: 0.11, vol: 0.42 },
        { freq: 293.66, start: 0.09, dur: 0.12, vol: 0.44 },
        { freq: 261.63, start: 0.18, dur: 0.28, vol: 0.48 }
      ];
      for (var r = 0; r < reopenTones.length; r++) {
        var rt = reopenTones[r];
        var rOsc = ctx.createOscillator();
        var rGain = ctx.createGain();
        rOsc.type = "triangle";
        rOsc.frequency.setValueAtTime(rt.freq, now + rt.start);

        rGain.gain.setValueAtTime(0.0001, now + rt.start);
        rGain.gain.exponentialRampToValueAtTime(rt.vol, now + rt.start + 0.015);
        rGain.gain.exponentialRampToValueAtTime(0.0001, now + rt.start + rt.dur);

        rOsc.connect(rGain);
        rGain.connect(masterGain);

        rOsc.start(now + rt.start);
        rOsc.stop(now + rt.start + rt.dur + 0.02);
      }
    } else {
      var doneTones = [
        { freq: 587.33, start: 0.00, dur: 0.13, vol: 0.44 },
        { freq: 880.00, start: 0.10, dur: 0.28, vol: 0.52 }
      ];
      for (var d = 0; d < doneTones.length; d++) {
        var dt = doneTones[d];
        var dOsc = ctx.createOscillator();
        var dGain = ctx.createGain();
        dOsc.type = "sine";
        dOsc.frequency.setValueAtTime(dt.freq, now + dt.start);

        dGain.gain.setValueAtTime(0.0001, now + dt.start);
        dGain.gain.exponentialRampToValueAtTime(dt.vol, now + dt.start + 0.018);
        dGain.gain.exponentialRampToValueAtTime(0.0001, now + dt.start + dt.dur);

        dOsc.connect(dGain);
        dGain.connect(masterGain);

        dOsc.start(now + dt.start);
        dOsc.stop(now + dt.start + dt.dur + 0.02);
      }
    }
  }

  try {
    var ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === "running") {
      runEffectWithContext(ctx);
    } else if (typeof ctx.resume === "function") {
      ctx.resume().then(function() {
        runEffectWithContext(ctx);
      }).catch(function() {});
    }
  } catch (e) {}
}

function scheduleThreeToneChime(ctx, onFinishedCallback) {
  if (speechVolume <= 0 || !ctx) {
    if (typeof onFinishedCallback === "function") onFinishedCallback();
    return;
  }

  var now = ctx.currentTime + 0.03;
  var effectiveGainScale = calculateActualChimeGain(speechVolume);

  var masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(effectiveGainScale, now);

  if (typeof ctx.createDynamicsCompressor === "function") {
    var compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(10, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.002, now);
    compressor.release.setValueAtTime(0.14, now);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);
  } else {
    masterGain.connect(ctx.destination);
  }

  var notes = [
    { freq: 659.25, start: 0.00, dur: 0.42, vol: 0.46 },
    { freq: 830.61, start: 0.15, dur: 0.50, vol: 0.50 },
    { freq: 987.77, start: 0.30, dur: 0.80, vol: 0.55 }
  ];

  for (var i = 0; i < notes.length; i++) {
    var n = notes[i];
    var osc = ctx.createOscillator();
    var noteGain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(n.freq, now + n.start);

    noteGain.gain.setValueAtTime(0.0001, now + n.start);
    noteGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, n.vol), now + n.start + 0.025);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

    osc.connect(noteGain);
    noteGain.connect(masterGain);

    osc.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.02);
  }

  if (typeof onFinishedCallback === "function") {
    setTimeout(onFinishedCallback, 1400);
  }
}

function unlockAudioCore(playChime, requireRunningState) {
  var playedInThisCall = false;

  function confirmUnlockedAndPlay(ctx) {
    soundEnabled = true;
    userManuallyMuted = false;
    updateSoundUI();
    syncForegroundStateToServiceWorker();

    if (playedInThisCall || !playChime) return;
    playedInThisCall = true;
    hasPlayedWelcomeChime = true;
    scheduleThreeToneChime(ctx, null);
  }

  try {
    var ctx = getOrCreateAudioContext();
    if (!ctx) {
      if (!requireRunningState) {
        soundEnabled = true;
        userManuallyMuted = false;
        updateSoundUI();
        syncForegroundStateToServiceWorker();
      }
      return;
    }

    if (ctx.state === "running") {
      confirmUnlockedAndPlay(ctx);
    } else if (typeof ctx.resume === "function") {
      ctx.resume().then(function() {
        if (ctx.state === "running" || !requireRunningState) {
          confirmUnlockedAndPlay(ctx);
        }
      }).catch(function() {
        if (!requireRunningState) {
          confirmUnlockedAndPlay(ctx);
        }
      });
    } else if (!requireRunningState) {
      confirmUnlockedAndPlay(ctx);
    }
  } catch (e) {}

  try {
    if ("speechSynthesis" in window && !window.speechSynthesis.speaking) {
      var dummyUtter = new SpeechSynthesisUtterance(" ");
      dummyUtter.volume = 0;
      window.speechSynthesis.speak(dummyUtter);
    }
  } catch (e) {}
}

function toggleKitchenSound() {
  if (!soundEnabled) {
    unlockAudioCore(true, false);
  } else {
    soundEnabled = false;
    userManuallyMuted = true;
    isUnlockInProgress = false;
    stopChimeQueueNow();
    stopSpeakingNow();
    updateSoundUI();
    syncForegroundStateToServiceWorker();
  }
}

document.addEventListener("visibilitychange", function() {
  syncForegroundStateToServiceWorker();
  if (document.hidden) {
    hiddenSinceAt = Date.now();
  } else {
    var sleptMs = hiddenSinceAt > 0 ? (Date.now() - hiddenSinceAt) : 0;
    hiddenSinceAt = 0;
    if (sleptMs >= HARD_RELOAD_SLEEP_MS) {
      forceReloadPageNow();
      return;
    }
    needsWakeRefresh = true;
    fetchOrdersFromFirebase();
    if (!userManuallyMuted) {
      unlockAudioCore(!hasPlayedWelcomeChime, true);
    }
    if (keepAwakeMinutes > 0) {
      refreshScreenWakeLockTimer();
    }
  }
});

window.addEventListener("pageshow", function(ev) {
  syncForegroundStateToServiceWorker();
  if (!userManuallyMuted) {
    unlockAudioCore(!hasPlayedWelcomeChime, true);
  }
  if (ev && ev.persisted) {
    needsWakeRefresh = true;
    fetchOrdersFromFirebase();
  }
});

window.addEventListener("focus", function() {
  if (!soundEnabled && !userManuallyMuted) {
    unlockAudioCore(!hasPlayedWelcomeChime, true);
  }
});

function handleScreenGesture(ev) {
  var nowMs = Date.now();
  var wasIdleLongTime = (nowMs - lastUserInteractionAt) >= IDLE_WAKE_THRESHOLD_MS;
  lastUserInteractionAt = nowMs;

  if (keepAwakeMinutes > 0) {
    refreshScreenWakeLockTimer();
  }

  if (needsWakeRefresh || wasIdleLongTime) {
    needsWakeRefresh = false;
    fetchOrdersFromFirebase();
    if (!userManuallyMuted && !isUnlockInProgress) {
      isUnlockInProgress = true;
      unlockAudioCore(!hasPlayedWelcomeChime, true);
      setTimeout(function() {
        isUnlockInProgress = false;
      }, 350);
    }
    return;
  }

  if (soundEnabled || userManuallyMuted || isUnlockInProgress) {
    return;
  }
  if (ev && ev.target && ev.target.closest && ev.target.closest("#soundToggleBtn")) {
    return;
  }
  isUnlockInProgress = true;
  unlockAudioCore(!hasPlayedWelcomeChime, true);
  setTimeout(function() {
    isUnlockInProgress = false;
  }, 300);
}

document.addEventListener("touchstart", handleScreenGesture, { passive: true });
document.addEventListener("touchmove", handleScreenGesture, { passive: true });
document.addEventListener("touchend", handleScreenGesture, { passive: true });
document.addEventListener("pointerdown", handleScreenGesture, { passive: true });
document.addEventListener("pointerup", handleScreenGesture, { passive: true });
document.addEventListener("wheel", handleScreenGesture, { passive: true });
document.addEventListener("click", handleScreenGesture);

function stopSpeakingNow() {
  speechQueue = [];
  speechPhraseQueue = [];
  if (speechPauseTimer) {
    clearTimeout(speechPauseTimer);
    speechPauseTimer = null;
  }
  isSpeakingQueueActive = false;
  syncForegroundStateToServiceWorker();
  try {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  } catch (e) {}
  if (speakingZoneType !== null) {
    speakingZoneType = null;
    renderOrders();
  }
  if (incomingChimeQueue.length > 0 && !isChimePlayingNow) {
    scheduleNextIncomingChime();
  }
}

function stopChimeQueueNow() {
  incomingChimeQueue = [];
  isChimePlayingNow = false;
  if (chimeDelayTimer) {
    clearTimeout(chimeDelayTimer);
    chimeDelayTimer = null;
  }
  syncForegroundStateToServiceWorker();
}

function updateSoundUI() {
  var btn = document.getElementById("soundToggleBtn");
  if (!btn) return;
  if (soundEnabled) {
    btn.className = "btn-sound is-on";
    btn.innerText = "🔊 เปิดเสียงแล้ว";
  } else {
    btn.className = "btn-sound is-off";
    btn.innerText = "🔇 แตะหรือสไลด์เพื่อเปิดเสียง";
  }
}

function playSingleChimeOnce(onFinishedCallback) {
  if (!soundEnabled || speechVolume <= 0) {
    if (typeof onFinishedCallback === "function") onFinishedCallback();
    return;
  }

  try {
    var ctx = getOrCreateAudioContext();
    if (!ctx) {
      if (typeof onFinishedCallback === "function") onFinishedCallback();
      return;
    }
    if (ctx.state !== "running" && typeof ctx.resume === "function") {
      ctx.resume().then(function() {
        scheduleThreeToneChime(ctx, onFinishedCallback);
      }).catch(function() {
        if (typeof onFinishedCallback === "function") onFinishedCallback();
      });
      return;
    }
    scheduleThreeToneChime(ctx, onFinishedCallback);
  } catch (e) {
    if (typeof onFinishedCallback === "function") onFinishedCallback();
  }
}

function scheduleNextIncomingChime() {
  if (!soundEnabled) {
    stopChimeQueueNow();
    return;
  }
  if (isChimePlayingNow || isSpeakingQueueActive || chimeDelayTimer) {
    return;
  }
  if (incomingChimeQueue.length === 0) {
    syncForegroundStateToServiceWorker();
    return;
  }

  var nowMs = Date.now();
  var elapsedSinceLast = lastChimeFinishedAt > 0 ? (nowMs - lastChimeFinishedAt) : CHIME_STAGGER_DELAY_MS;
  var waitMs = elapsedSinceLast < CHIME_STAGGER_DELAY_MS
    ? (CHIME_STAGGER_DELAY_MS - elapsedSinceLast)
    : 0;

  chimeDelayTimer = setTimeout(function() {
    chimeDelayTimer = null;
    if (!soundEnabled || incomingChimeQueue.length === 0) {
      syncForegroundStateToServiceWorker();
      return;
    }
    if (isSpeakingQueueActive) {
      return;
    }

    var nextOrderKey = incomingChimeQueue.shift();
    isChimePlayingNow = true;
    syncForegroundStateToServiceWorker();

    playSingleChimeOnce(function() {
      isChimePlayingNow = false;
      lastChimeFinishedAt = Date.now();
      syncForegroundStateToServiceWorker();

      if (soundEnabled && autoPlayOrders && nextOrderKey) {
        enqueueOrderSpeech(nextOrderKey, true);
      } else if (incomingChimeQueue.length > 0) {
        scheduleNextIncomingChime();
      }
    });
  }, waitMs);
}

// แจ้งเตือนนับเป็นรายคน: ดัง 1 ครั้งต่อคน แต่ถ้าคนเดิมสั่งซ้ำหลังผ่านไป 3 นาที จะดังแจ้งเตือนใหม่ได้
function triggerIncomingOrderChime(newlyArrivedOrders) {
  if (!soundEnabled || !Array.isArray(newlyArrivedOrders) || newlyArrivedOrders.length === 0) return;

  var nowMs = Date.now();
  var keysToRing = [];

  for (var i = 0; i < newlyArrivedOrders.length; i++) {
    var ord = newlyArrivedOrders[i];
    if (!ord || !ord._key) continue;
    var custNorm = String(ord.customer || ord._key).trim().toLowerCase();
    var lastAt = lastCustomerChimeAt[custNorm] || 0;

    if ((nowMs - lastAt) >= CUSTOMER_CHIME_COOLDOWN_MS) {
      lastCustomerChimeAt[custNorm] = nowMs;
      keysToRing.push(ord._key);
    }
  }

  if (keysToRing.length === 0) return;

  for (var k = 0; k < keysToRing.length; k++) {
    incomingChimeQueue.push(keysToRing[k]);
  }
  scheduleNextIncomingChime();
}

function detectDishCategory(item) {
  if (!item) return "rice";
  var opts = item.options || {};
  var menuId = (opts.menuId || "").toLowerCase();
  var title = (item.menuLabel || item.menu || item.baseMenu || "").toLowerCase();
  var combined = menuId + " " + title;

  if (
    menuId === "radna" ||
    menuId === "padseeew" ||
    menuId === "noodle" ||
    /ราดหน้า|ผัดซีอิ๊ว|ก๋วยเตี๋ยว|เส้นใหญ่|เส้นหมี่|เส้นเล็ก|บะหมี่|หมี่กรอบ|วุ้นเส้น|เกาเหลา|โกยซีหมี่|คั่วไก่/.test(combined)
  ) {
    return "noodle";
  }

  return "rice";
}

// ==================== จัดรูปแบบชื่อเมนู: เอาวงเล็บออกทั้งหมด รวมถึง พิเศษ/ธรรมดา ====================
function parseDishDisplayParts(item) {
  if (!item) return { title: "", portionTag: "" };
  var raw = item.menuLabel || item.menu || "";
  var cleaned = raw
    .replace(/\s*·\s*ทานที่ร้าน/g, "")
    .replace(/\s*·\s*กลับบ้าน/g, "")
    .trim();

  var portionTag = "";
  if (/\(\s*พิเศษ\s*\)|พิเศษ/.test(cleaned)) {
    portionTag = "พิเศษ";
  } else if (/\(\s*ธรรมดา\s*\)|ธรรมดา/.test(cleaned)) {
    portionTag = "ธรรมดา";
  }

  var titleWithoutPortion = cleaned
    .replace(/\(\s*พิเศษ\s*\)/g, "")
    .replace(/\(\s*ธรรมดา\s*\)/g, "")
    .replace(/\s+พิเศษ(?=\s|$|\+)/g, "")
    .replace(/\s+ธรรมดา(?=\s|$|\+)/g, "");

  var titleNoParens = titleWithoutPortion
    .replace(/\(([^()]+)\)/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    title: titleNoParens,
    portionTag: portionTag
  };
}

function formatCleanDishTitle(item) {
  return parseDishDisplayParts(item).title;
}

// ==================== วิเคราะห์เมนูข้าวที่ผัดร่วมกันได้ (แสดงตลอดเวลาในโซนข้าว) ====================
function extractDishCoreSignature(item) {
  var clean = formatCleanDishTitle(item);
  var core = clean
    .replace(/\+.*$/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\s*(ไข่ดาว|ไข่เจียว|ไข่ข้น|พิเศษ|ธรรมดา|ไม่ผัก|เผ็ดน้อย|เผ็ดมาก