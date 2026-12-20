function buildVersionCodeFromDate(d) {
  var dateObj = d instanceof Date ? d : new Date();
  var m = (dateObj.getMonth() + 1).toString().padStart(2, "0");
  var day = dateObj.getDate().toString().padStart(2, "0");
  var hh = dateObj.getHours().toString().padStart(2, "0");
  var mm = dateObj.getMinutes().toString().padStart(2, "0");
  var checkChar = String.fromCharCode(65 + ((dateObj.getHours() + dateObj.getMinutes()) % 26));
  return "YT-" + m + day + "-" + hh + mm + "-" + checkChar;
}

var APP_VERSION = buildVersionCodeFromDate(new Date(2026, 11, 20, 21, 45, 0));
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
var lastOrdersJsonStr = "";
var pendingMutationCount = 0;
var isFetchingOrders = false;
var currentFilter = "active";
var knownBatchIds = {};
var handledPushBatchIds = {};
var unreadOrderKeys = {};
var unreadReadTimers = {};
var unreadCardObserver = null;
var UNREAD_HOLD_MS = 10000;
var expandedPastDates = {};
var isFirstLoad = true;
var soundEnabled = false;
var userManuallyMuted = false;
var hasPlayedWelcomeChime = false;
var hasDismissedWelcomeOverlay = false;
var isUnlockInProgress = false;
var audioCtx = null;
var speakingZoneType = null;
var speechQueue = [];
var speechPhraseQueue = [];
var speechPauseTimer = null;
var isSpeakingQueueActive = false;
var isClearingDoneOrders = false;
var isAddingPaperBill = false;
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
var CUSTOMER_CHIME_COOLDOWN_MS = 0;

var activeHoldTimer = null;
var activeHoldBtn = null;
var activeHoldDefaultText = "";

var activeItemRevertDelayTimer = null;
var activeItemRevertTimer = null;
var activeItemRevertRow = null;
var activeItemRevertPointerId = null;

var activeDishDelayTimer = null;
var activeDishCompleteTimer = null;
var activeDishCompleteRow = null;
var activeDishCompletePointerId = null;
var didJustCompleteDishHold = false;
var dishTapStartX = 0;
var dishTapStartY = 0;
var dishTapMoved = false;

var DISH_HOLD_START_DELAY_MS = 240;
var DISH_HOLD_FILL_MS = 550;
var REVERT_HOLD_START_DELAY_MS = 240;
var REVERT_HOLD_FILL_MS = 550;
var SAME_CUSTOMER_GROUP_MAX_GAP_MS = 5 * 60 * 1000;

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

var VALID_FONT_SCALES = [1, 1.5, 2];
function normalizeKitchenFontScale(rawVal) {
  var num = Number(rawVal);
  if (num === 1.5) return 1.5;
  if (num === 2) return 2;
  return 1;
}
var kitchenFontScale = normalizeKitchenFontScale(localStorage.getItem("yt_kitchen_font_scale") || "1");

// ==================== พจนานุกรมคำประสมภาษาไทยสำหรับการตัดบรรทัด (เรียงจับคู่คำยาวที่สุดก่อน) ====================
var THAI_COMPOUND_WORDS_RAW = [
  "ก๋วยเตี๋ยวต้มยำน้ำข้น",
  "ก๋วยเตี๋ยวต้มยำน้ำใส",
  "บะหมี่แห้งหมูกรอบ",
  "ต้มยำน้ำข้น",
  "ต้มยำน้ำใส",
  "บะหมี่เหลือง",
  "เส้นหมี่ขาว",
  "บะหมี่หยก",
  "เส้นบะหมี่",
  "เส้นมาม่า",
  "เส้นวุ้นเส้น",
  "ต้มเลือดหมู",
  "เส้นใหญ่",
  "เส้นเล็ก",
  "เส้นหมี่",
  "วุ้นเส้น",
  "เกาเหลา",
  "เย็นตาโฟ",
  "น้ำข้น",
  "น้ำใส",
  "หมูน้ำตก",
  "เนื้อน้ำตก",
  "น้ำตก",
  "ต้มยำ",
  "มาม่า",
  "เกี๊ยว",
  "แยกน้ำ",
  "ก๋วยเตี๋ยว",
  "ข้าวผัดพริกเผา",
  "ข้าวผัดพริกแกง",
  "ข้าวกะเพรา",
  "ข้าวไข่เจียว",
  "ข้าวไข่ข้น",
  "ผัดพริกแกง",
  "ผัดพริกเผา",
  "ผัดน้ำมันหอย",
  "ผัดผงกะหรี่",
  "ทอดกระเทียม",
  "ผัดกะเพรา",
  "ผัดซีอิ๊ว",
  "ผัดขี้เมา",
  "ข้าวผัด",
  "ข้าวเปล่า",
  "ข้าวต้ม",
  "ผัดไทย",
  "ราดหน้า",
  "กะเพรา",
  "พริกแกง",
  "พริกเผา",
  "กระเทียม",
  "สุกี้",
  "คะน้า",
  "ไข่ดาวไม่สุก",
  "ไข่ดาวสุก",
  "ไข่ดาวกรอบ",
  "ไข่ดาวเยิ้ม",
  "ไข่เยี่ยวม้า",
  "ลูกชิ้นหมู",
  "ลูกชิ้นปลา",
  "รวมมิตร",
  "เครื่องใน",
  "หมูกรอบ",
  "หมูสับ",
  "หมูชิ้น",
  "หมูหมัก",
  "หมูเด้ง",
  "หมูยอ",
  "หมูแดง",
  "ไก่ฉีก",
  "ไก่สับ",
  "ไก่ชิ้น",
  "กุ้งสด",
  "ปลาหมึก",
  "ปลากระป๋อง",
  "ปลาดุก",
  "เนื้อสับ",
  "เนื้อเปื่อย",
  "ไข่เจียว",
  "ไข่ดาว",
  "ไข่ข้น",
  "ไข่เค็ม",
  "เต้าหู้",
  "ทะเล",
  "ไม่ใส่ผงชูรส",
  "ไม่ใส่กระเทียม",
  "ไม่ใส่ถั่วงอก",
  "ไม่ใส่น้ำตาล",
  "เพิ่มไข่เจียว",
  "เพิ่มไข่ดาว",
  "เพิ่มพิเศษ",
  "ไม่ใส่พริก",
  "ไม่ใส่ผัก",
  "เพิ่มข้าว",
  "เพิ่มเส้น",
  "เผ็ดปกติ",
  "เผ็ดน้อย",
  "เผ็ดกลาง",
  "เผ็ดมาก",
  "ไม่เผ็ด",
  "ไม่ผัก",
  "ข้าวน้อย",
  "ข้าวเยอะ",
  "ทานที่ร้าน",
  "กลับบ้าน",
  "กับข้าว",
  "ราดข้าว",
  "ไม่ใส่ถั่วฝักยาว",
  "ใส่ถั่วฝักยาว",
  "ถั่วฝักยาว"
];

var THAI_COMPOUND_WORDS_SORTED = (function(list) {
  var uniq = {};
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var w = String(list[i] || "").trim();
    if (w && !uniq[w]) {
      uniq[w] = true;
      out.push(w);
    }
  }
  out.sort(function(a, b) {
    return b.length - a.length;
  });
  return out;
})(THAI_COMPOUND_WORDS_RAW);

function buildThaiCompoundRegex() {
  var escaped = THAI_COMPOUND_WORDS_SORTED.map(function(w) {
    return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  return new RegExp("(" + escaped.join("|") + ")", "g");
}

var THAI_COMPOUND_REGEX = buildThaiCompoundRegex();

function formatThaiDishTitle(rawTitle) {
  var text = String(rawTitle || "");
  if (!text) return "";

  text = text.replace(/\s*\+\s*/g, " +\u00A0").trim();

  var parts = text.split(/( +)/);
  var htmlPieces = [];

  for (var i = 0; i < parts.length; i++) {
    var token = parts[i];
    if (!token) continue;

    if (/^ +$/.test(token)) {
      htmlPieces.push(" ");
      continue;
    }

    var subTokens = token.split(THAI_COMPOUND_REGEX);
    var builtToken = [];
    for (var j = 0; j < subTokens.length; j++) {
      var st = subTokens[j];
      if (!st) continue;
      if (THAI_COMPOUND_WORDS_SORTED.indexOf(st) !== -1) {
        builtToken.push('<span class="thai-word-chunk">' + escapeHtml(st) + '</span>');
      } else {
        builtToken.push(escapeHtml(st));
      }
    }

    if (token.indexOf("+\u00A0") === 0) {
      htmlPieces.push('<span class="thai-word-chunk">' + builtToken.join("") + '</span>');
    } else {
      htmlPieces.push(builtToken.join("<wbr>"));
    }
  }

  return htmlPieces.join("");
}

// ==================== Pull-to-Refresh + แถบล่าง + ปัดซ้ายขวา ====================
var gestureStartY = 0;
var gestureTracking = false;
var ptrTopAnchorY = null;
var isPullingRefresh = false;
var pullReadyToTrigger = false;
var isPtrRefreshingNow = false;
var ptrSafetyTimer = null;
var lastStretchStep = 0;
var PTR_TRIGGER_PULL_PX = 66;

var lastDockScrollY = 0;
var dockScrollAccum = 0;
var isDockHiddenState = false;
var dockIdleHideTimer = null;
var cachedDockEl = null;
var DOCK_IDLE_HIDE_DELAY_MS = 2750;

var pagerTouchStartX = 0;
var pagerTouchStartY = 0;
var pagerTouchStartTime = 0;
var pagerAxisLock = "";
var isPagerDragging = false;
var pagerScrollByPage = { active: 0, billing: 0 };

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function ensureIgPagerStructure() {
  var gridEl = document.getElementById("ordersGrid");
  if (!gridEl) return null;

  var viewport = document.getElementById("igPagerViewport");
  if (!viewport) {
    viewport = document.createElement("div");
    viewport.id = "igPagerViewport";
    viewport.className = "ig-pager-viewport";

    var track = document.createElement("div");
    track.id = "igPagerTrack";
    track.className = "ig-pager-track";

    var leftPage = document.createElement("div");
    leftPage.id = "igPageActive";
    leftPage.className = "ig-pager-page ig-pager-page-left is-current-page";

    var rightPage = document.createElement("div");
    rightPage.id = "igPageBilling";
    rightPage.className = "ig-pager-page ig-pager-page-right is-standby-page";

    track.appendChild(leftPage);
    track.appendChild(rightPage);
    viewport.appendChild(track);

    gridEl.innerHTML = "";
    gridEl.appendChild(viewport);
  }

  return {
    viewport: document.getElementById("igPagerViewport"),
    track: document.getElementById("igPagerTrack"),
    activePage: document.getElementById("igPageActive"),
    billingPage: document.getElementById("igPageBilling")
  };
}

function getPagerPageRefs(activeKey) {
  var els = ensureIgPagerStructure();
  if (!els) return null;
  var curEl = activeKey === "billing" ? els.billingPage : els.activePage;
  var otherEl = activeKey === "billing" ? els.activePage : els.billingPage;
  return {
    viewport: els.viewport,
    track: els.track,
    curEl: curEl,
    otherEl: otherEl
  };
}

function syncNavPillVisual(activeKey, progressRatio, animated) {
  var pillBgEl = document.getElementById("fbNavActivePillBg");
  if (pillBgEl) {
    pillBgEl.classList.toggle("is-animating", Boolean(animated));
    var baseRatio = activeKey === "billing" ? 1 : 0;
    var effectiveRatio = typeof progressRatio === "number" ? progressRatio : baseRatio;
    var clamped = Math.max(0, Math.min(1, effectiveRatio));
    var moveCalc = "calc(" + (clamped * 100).toFixed(2) + "% + " + (clamped * 5).toFixed(2) + "px)";
    pillBgEl.style.transform = "translate3d(" + moveCalc + ", 0, 0)";
    pillBgEl.style.webkitTransform = "translate3d(" + moveCalc + ", 0, 0)";
  }

  var previewKey = (typeof progressRatio === "number")
    ? (progressRatio >= 0.5 ? "billing" : "active")
    : activeKey;
  syncNavPillActiveUI(previewKey);
}

function syncNavPillActiveUI(filterKey) {
  var btns = document.querySelectorAll(".fb-nav-pill");
  for (var i = 0; i < btns.length; i++) {
    var key = btns[i].getAttribute("data-filter");
    btns[i].classList.toggle("active", key === filterKey);
  }
}

function resetPagerPagesInstant(activeKey) {
  var refs = getPagerPageRefs(activeKey);
  if (!refs || !refs.curEl || !refs.otherEl) return;

  refs.curEl.classList.remove("is-standby-page", "is-peeking", "is-peeking-from-left", "is-animating");
  refs.curEl.classList.add("is-current-page");
  refs.curEl.style.transform = "translate3d(0%, 0, 0)";
  refs.curEl.style.webkitTransform = "translate3d(0%, 0, 0)";

  refs.otherEl.classList.remove("is-current-page", "is-peeking", "is-peeking-from-left", "is-animating");
  refs.otherEl.classList.add("is-standby-page");
  refs.otherEl.style.transform = "translate3d(100%, 0, 0)";
  refs.otherEl.style.webkitTransform = "translate3d(100%, 0, 0)";

  syncNavPillVisual(activeKey, activeKey === "billing" ? 1 : 0, false);
}

function animatePagerTransition(fromFilter, toFilter, swipeDirection) {
  var refs = getPagerPageRefs(fromFilter);
  if (!refs || !refs.curEl || !refs.otherEl) return;

  var dir = swipeDirection || (toFilter === "billing" ? -1 : 1);
  var incomingStartPct = dir < 0 ? 100 : -100;
  var outgoingEndPct = dir < 0 ? -100 : 100;

  refs.curEl.classList.remove("is-animating");
  refs.otherEl.classList.remove("is-animating");
  refs.otherEl.classList.add("is-peeking");
  refs.otherEl.classList.toggle("is-peeking-from-left", dir > 0);

  if (!isPagerDragging) {
    refs.curEl.style.transform = "translate3d(0%, 0, 0)";
    refs.curEl.style.webkitTransform = "translate3d(0%, 0, 0)";
    refs.otherEl.style.transform = "translate3d(" + incomingStartPct + "%, 0, 0)";
    refs.otherEl.style.webkitTransform = "translate3d(" + incomingStartPct + "%, 0, 0)";
    void refs.otherEl.offsetWidth;
  }

  refs.curEl.classList.add("is-animating");
  refs.otherEl.classList.add("is-animating");

  refs.curEl.style.transform = "translate3d(" + outgoingEndPct + "%, 0, 0)";
  refs.curEl.style.webkitTransform = "translate3d(" + outgoingEndPct + "%, 0, 0)";
  refs.otherEl.style.transform = "translate3d(0%, 0, 0)";
  refs.otherEl.style.webkitTransform = "translate3d(0%, 0, 0)";

  syncNavPillVisual(toFilter, toFilter === "billing" ? 1 : 0, true);

  setTimeout(function() {
    if (!isPagerDragging) {
      resetPagerPagesInstant(currentFilter);
    }
  }, 340);
}

function switchToFilterPage(targetFilter, shouldPlayTone, swipeDirection) {
  var prevFilter = currentFilter;
  var isChanged = (prevFilter !== targetFilter);
  if (isChanged) {
    pagerScrollByPage[prevFilter] = window.scrollY || window.pageYOffset || 0;
    currentFilter = targetFilter;
    if (shouldPlayTone) {
      playUiFeedbackTone("tab");
    }
    var targetScrollY = pagerScrollByPage[targetFilter] || 0;
    window.scrollTo(0, targetScrollY);
    animatePagerTransition(prevFilter, targetFilter, swipeDirection);
  } else {
    resetPagerPagesInstant(targetFilter);
  }
  showBottomDockNow();
}

function setupInstagramHorizontalSwipe() {
  var els = ensureIgPagerStructure();
  if (!els || !els.viewport || els.viewport.dataset.swipeBound === "1") return;
  els.viewport.dataset.swipeBound = "1";

  var swipeDragDir = 0;
  var lastMoveX = 0;
  var lastMoveTime = 0;
  var instantVelocityX = 0;

  els.viewport.addEventListener("touchstart", function(ev) {
    if (document.body.classList.contains("modal-open")) return;
    if (!ev.touches || ev.touches.length !== 1) return;
    pagerTouchStartX = ev.touches[0].clientX;
    pagerTouchStartY = ev.touches[0].clientY;
    pagerTouchStartTime = Date.now();
    lastMoveX = pagerTouchStartX;
    lastMoveTime = pagerTouchStartTime;
    instantVelocityX = 0;
    pagerAxisLock = "";
    swipeDragDir = 0;
    isPagerDragging = false;
  }, { passive: true });

  els.viewport.addEventListener("touchmove", function(ev) {
    if (document.body.classList.contains("modal-open")) return;
    if (!ev.touches || ev.touches.length !== 1) return;
    if (activeHoldTimer || activeItemRevertTimer || activeDishCompleteTimer || isPullingRefresh) return;

    var curX = ev.touches[0].clientX;
    var curY = ev.touches[0].clientY;
    var now = Date.now();
    var dx = curX - pagerTouchStartX;
    var dy = curY - pagerTouchStartY;

    if (!pagerAxisLock) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        pagerAxisLock = "x";
        isPagerDragging = true;
        cancelCompleteDishHold(false);
        cancelRevertDishHold(false);
        showBottomDockNow();
      } else {
        pagerAxisLock = "y";
        return;
      }
    }

    if (pagerAxisLock !== "x") return;

    if (ev.cancelable) {
      ev.preventDefault();
    }

    var dt = now - lastMoveTime;
    if (dt > 0) {
      instantVelocityX = (curX - lastMoveX) / dt;
      lastMoveX = curX;
      lastMoveTime = now;
    }

    var refs = getPagerPageRefs(currentFilter);
    if (!refs || !refs.curEl || !refs.otherEl) return;

    var vpWidth = refs.viewport.offsetWidth || window.innerWidth || 360;
    var clampedDx = Math.max(-vpWidth, Math.min(vpWidth, dx));
    var dragRatio = clampedDx / vpWidth;

    var newDir = clampedDx < 0 ? -1 : 1;
    if (swipeDragDir !== newDir) {
      swipeDragDir = newDir;
      refs.otherEl.classList.add("is-peeking");
      refs.otherEl.classList.toggle("is-peeking-from-left", newDir > 0);
    }

    refs.curEl.classList.remove("is-animating");
    refs.otherEl.classList.remove("is-animating");

    var curPct = dragRatio * 100;
    var otherPct = (newDir < 0 ? 100 : -100) + (dragRatio * 100);

    refs.curEl.style.transform = "translate3d(" + curPct.toFixed(2) + "%, 0, 0)";
    refs.curEl.style.webkitTransform = "translate3d(" + curPct.toFixed(2) + "%, 0, 0)";
    refs.otherEl.style.transform = "translate3d(" + otherPct.toFixed(2) + "%, 0, 0)";
    refs.otherEl.style.webkitTransform = "translate3d(" + otherPct.toFixed(2) + "%, 0, 0)";

    var absProgress = Math.min(1, Math.abs(dragRatio));
    var pillRatio = currentFilter === "active" ? absProgress : (1 - absProgress);
    syncNavPillVisual(currentFilter, pillRatio, false);
  }, { passive: false });

  function finishPagerSwipe(ev) {
    if (!isPagerDragging) {
      pagerAxisLock = "";
      return;
    }

    var endX = (ev && ev.changedTouches && ev.changedTouches[0])
      ? ev.changedTouches[0].clientX
      : lastMoveX;
    var dx = endX - pagerTouchStartX;
    var vpWidth = els.viewport.offsetWidth || window.innerWidth || 360;
    var releaseDir = dx < 0 ? -1 : 1;

    var passedHalfScreen = Math.abs(dx) >= (vpWidth * 0.5);
    var isRecentFlick = (Date.now() - lastMoveTime) < 90 && Math.abs(instantVelocityX) > 0.55 && Math.abs(dx) > 36;
    var flickMatchesDir = (instantVelocityX < 0 && releaseDir < 0) || (instantVelocityX > 0 && releaseDir > 0);

    if (passedHalfScreen || (isRecentFlick && flickMatchesDir)) {
      var nextFilter = currentFilter === "active" ? "billing" : "active";
      switchToFilterPage(nextFilter, true, releaseDir);
      isPagerDragging = false;
      pagerAxisLock = "";
    } else {
      isPagerDragging = false;
      pagerAxisLock = "";
      var refs = getPagerPageRefs(currentFilter);
      if (refs && refs.curEl && refs.otherEl) {
        var backOtherPct = releaseDir < 0 ? 100 : -100;
        refs.curEl.classList.add("is-animating");
        refs.otherEl.classList.add("is-animating");
        refs.curEl.style.transform = "translate3d(0%, 0, 0)";
        refs.curEl.style.webkitTransform = "translate3d(0%, 0, 0)";
        refs.otherEl.style.transform = "translate3d(" + backOtherPct + "%, 0, 0)";
        refs.otherEl.style.webkitTransform = "translate3d(" + backOtherPct + "%, 0, 0)";
        syncNavPillVisual(currentFilter, currentFilter === "billing" ? 1 : 0, true);
        setTimeout(function() {
          if (!isPagerDragging) {
            resetPagerPagesInstant(currentFilter);
          }
        }, 340);
      }
    }
  }

  els.viewport.addEventListener("touchend", finishPagerSwipe, { passive: true });
  els.viewport.addEventListener("touchcancel", finishPagerSwipe, { passive: true });
}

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
    if (activeDishDelayTimer || activeDishCompleteTimer) {
      cancelCompleteDishHold(false);
    }
    if (activeItemRevertDelayTimer || activeItemRevertTimer) {
      cancelRevertDishHold(false);
    }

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

// ==================== ป้าย NEW ค้างอยู่ตลอดจนกว่าจะแตะรายการ ====================
function setupUnreadIntersectionObserver() {
  if (unreadCardObserver) {
    unreadCardObserver.disconnect();
    unreadCardObserver = null;
  }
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
  if (!token) return Promise.reject(new Error("empty_token"));
  var tokenKey = token.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  var payload = {
    token: token,
    updatedAt: Date.now(),
    platform: navigator.platform || "unknown",
    standalone: isRunningAsStandaloneApp()
  };
  return fetch(FIREBASE_DB_URL + "/kitchenPushTokens/" + encodeURIComponent(tokenKey) + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }).then(function(res) {
    if (!res.ok) {
      throw new Error("save_token_http_" + res.status);
    }
    localStorage.setItem("yt_kitchen_fcm_token", token);
    return true;
  });
}

function registerKitchenServiceWorkerAndToken() {
  if (!("serviceWorker" in navigator) || !firebaseMessagingInstance) {
    setPushGuideMessage("อุปกรณ์หรือเบราว์เซอร์นี้ยังไม่รองรับการลงทะเบียนแจ้งเตือน Push ครับ");
    updatePushButtonUI();
    return;
  }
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
      if (!currentToken) {
        throw new Error("no_fcm_token");
      }
      return saveKitchenDeviceToken(currentToken);
    })
    .then(function() {
      setPushGuideMessage("");
      updatePushButtonUI();
    })
    .catch(function() {
      setPushGuideMessage("ลงทะเบียนแจ้งเตือนไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วแตะลองใหม่อีกครั้งครับ");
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
  }).catch(function() {
    setPushGuideMessage("ไม่สามารถขอสิทธิ์แจ้งเตือนได้ กรุณาลองใหม่อีกครั้งครับ");
    updatePushButtonUI();
  });
}

function handleIncomingPushBatch(batchId) {
  if (batchId) {
    if (handledPushBatchIds[batchId]) return;
    handledPushBatchIds[batchId] = true;
    var pKeys = Object.keys(handledPushBatchIds);
    if (pKeys.length > 150) {
      delete handledPushBatchIds[pKeys[0]];
    }
  }
  syncForegroundStateToServiceWorker();
  fetchOrdersFromFirebase();
}

if (firebaseMessagingInstance) {
  firebaseMessagingInstance.onMessage(function(payload) {
    var batchId = (payload && payload.data && payload.data.batchId) ? String(payload.data.batchId) : "";
    handleIncomingPushBatch(batchId);
  });
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", function(event) {
    if (event.data && event.data.type === "PLAY_KITCHEN_CHIME") {
      var batchId = event.data.batchId ? String(event.data.batchId) : "";
      handleIncomingPushBatch(batchId);
    }
  });
}

// ==================== หน้าแตะเริ่มต้นใช้งาน (สไตล์เดียวกับหน้าร้าน) ====================
function hideWelcomeTapOverlay() {
  hasDismissedWelcomeOverlay = true;
  var overlay = document.getElementById("welcomeTapOverlay");
  if (!overlay) return;
  overlay.classList.add("is-closing");
  setTimeout(function() {
    overlay.classList.add("is-hidden");
  }, 350);
}

function setupWelcomeTapOverlay() {
  var overlay = document.getElementById("welcomeTapOverlay");
  if (!overlay) return;
  if (hasDismissedWelcomeOverlay) {
    overlay.classList.add("is-hidden");
    return;
  }
  overlay.classList.remove("is-hidden", "is-closing");

  var overlayTriggered = false;
  function handleOverlayStart(ev) {
    if (ev && typeof ev.preventDefault === "function") {
      ev.preventDefault();
    }
    if (ev && typeof ev.stopPropagation === "function") {
      ev.stopPropagation();
    }
    if (overlayTriggered) return;
    overlayTriggered = true;

    hideWelcomeTapOverlay();

    if (!userManuallyMuted && !hasPlayedWelcomeChime) {
      unlockAudioCore(true, false, "welcome");
      setTimeout(function() {
        if (!userManuallyMuted && !hasPlayedWelcomeChime) {
          unlockAudioCore(true, false, "welcome");
        }
      }, 220);
    }
  }

  overlay.addEventListener("touchend", handleOverlayStart, { passive: false });
  overlay.addEventListener("click", handleOverlayStart);
}

function initSettingsUI() {
  setupWelcomeTapOverlay();
  setupUnreadIntersectionObserver();
  setupPullToRefresh();
  setupDockAutoHideOnScroll();
  ensureIgPagerStructure();
  setupInstagramHorizontalSwipe();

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
  applyKitchenFontScale(kitchenFontScale);
  updateFontScaleUI();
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
}

// ==================== เสียงเอฟเฟกต์ยืดหยุ่นตามระยะดึง + เปลี่ยนโหมด + รีเฟรช ====================
function playElasticStretchTick(stepLevel) {
  if (!soundEnabled || speechVolume <= 0) return;

  ensureAudioContextAwake(function(ctx) {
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
  });
}

function playUiFeedbackTone(toneType) {
  if (!soundEnabled || speechVolume <= 0) return;

  ensureAudioContextAwake(function(ctx) {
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
  });
}

// ==================== ระบบดึงลงเพื่อรีเฟรช (สไตล์เดียวกับหน้าร้าน) ====================
function resetPullRefreshVisualAndState() {
  if (ptrSafetyTimer) {
    clearTimeout(ptrSafetyTimer);
    ptrSafetyTimer = null;
  }
  isPtrRefreshingNow = false;
  isPullingRefresh = false;
  pullReadyToTrigger = false;
  gestureTracking = false;
  ptrTopAnchorY = null;
  lastStretchStep = 0;

  var slotEl = document.getElementById("pullRefreshSlot");
  var circleEl = document.getElementById("pullRefreshCircle");
  var svgEl = document.getElementById("pullRefreshSpinner");
  if (slotEl) {
    slotEl.classList.add("is-snapping");
    slotEl.classList.remove("is-active", "is-ready", "is-refreshing");
    slotEl.style.height = "0px";
  }
  if (circleEl) {
    circleEl.style.transform = "scale(0.55)";
  }
  if (svgEl) {
    svgEl.style.transform = "rotate(0deg)";
  }
}

function triggerKitchenPullRefreshAction() {
  try {
    playUiFeedbackTone("refresh");
    lastOrdersJsonStr = "";
    fetchOrdersFromFirebase();
  } catch (e) {}
}

function setupPullToRefresh() {
  var slotEl = document.getElementById("pullRefreshSlot");
  var circleEl = document.getElementById("pullRefreshCircle");
  var svgEl = document.getElementById("pullRefreshSpinner");

  document.addEventListener("touchstart", function(ev) {
    if (document.body.classList.contains("modal-open")) return;
    if (activeHoldTimer || activeItemRevertTimer || activeDishCompleteTimer) return;
    if (isPtrRefreshingNow) {
      resetPullRefreshVisualAndState();
    }
    if (!ev.touches || ev.touches.length !== 1) return;

    gestureStartY = ev.touches[0].clientY;
    var scrollTop = window.scrollY || window.pageYOffset || 0;
    ptrTopAnchorY = scrollTop <= 2 ? gestureStartY : null;
    gestureTracking = true;
    isPullingRefresh = false;
    pullReadyToTrigger = false;
    lastStretchStep = 0;
  }, { passive: true });

  document.addEventListener("touchmove", function(ev) {
    if (!gestureTracking || !ev.touches || ev.touches.length !== 1) return;
    if (document.body.classList.contains("modal-open")) return;
    if (isPagerDragging) return;

    var curY = ev.touches[0].clientY;
    var scrollTop = window.scrollY || window.pageYOffset || 0;

    if (Math.abs(curY - gestureStartY) > 6) {
      if (activeDishDelayTimer) cancelCompleteDishHold(false);
      if (activeItemRevertDelayTimer) cancelRevertDishHold(false);
    }

    if (activeDishCompleteTimer || activeItemRevertTimer) return;

    if (scrollTop <= 2 && ptrTopAnchorY === null) {
      ptrTopAnchorY = curY;
    } else if (scrollTop > 3 && !isPullingRefresh) {
      ptrTopAnchorY = null;
      return;
    }

    if (ptrTopAnchorY === null) return;
    var dy = curY - ptrTopAnchorY;

    if (scrollTop <= 2 && dy > 18) {
      if (ev.cancelable) {
        ev.preventDefault();
      }
      isPullingRefresh = true;
      cancelCompleteDishHold(false);
      cancelRevertDishHold(false);
      showBottomDockNow();

      var rawPull = dy - 18;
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
  }, { passive: false });

  function handlePullTouchEnd() {
    if (!gestureTracking && !isPullingRefresh) return;
    gestureTracking = false;
    ptrTopAnchorY = null;

    if (!isPullingRefresh) return;
    isPullingRefresh = false;

    if (pullReadyToTrigger && !isPtrRefreshingNow) {
      pullReadyToTrigger = false;
      isPtrRefreshingNow = true;

      if (slotEl) {
        slotEl.classList.add("is-snapping", "is-active", "is-refreshing");
        slotEl.classList.remove("is-ready");
        slotEl.style.height = "54px";
        if (circleEl) {
          circleEl.style.transform = "scale(1)";
        }
        if (svgEl) {
          svgEl.style.transform = "";
        }
      }

      triggerKitchenPullRefreshAction();
      ptrSafetyTimer = setTimeout(function() {
        resetPullRefreshVisualAndState();
      }, 520);
    } else {
      resetPullRefreshVisualAndState();
    }
  }

  document.addEventListener("touchend", handlePullTouchEnd, { passive: true });
  document.addEventListener("touchcancel", handlePullTouchEnd, { passive: true });
}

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

function applyKitchenFontScale(scaleVal) {
  var normalized = normalizeKitchenFontScale(scaleVal);
  document.documentElement.style.setProperty("--kitchen-font-scale", String(normalized));
}

function updateFontScaleUI() {
  var btns = document.querySelectorAll("#fontScaleOptions .btn-font-scale-opt");
  for (var i = 0; i < btns.length; i++) {
    var val = normalizeKitchenFontScale(btns[i].getAttribute("data-scale"));
    btns[i].classList.toggle("is-selected", val === kitchenFontScale);
  }
}

function setKitchenFontScale(scaleVal) {
  kitchenFontScale = normalizeKitchenFontScale(scaleVal);
  localStorage.setItem("yt_kitchen_font_scale", String(kitchenFontScale));
  applyKitchenFontScale(kitchenFontScale);
  updateFontScaleUI();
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
    window.location.reload();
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
    pendingMutationCount++;
    lastOrdersJsonStr = "";
    return fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(ord._key) + ".json", {
      method: "DELETE"
    })
      .then(function(res) {
        if (!res.ok) throw new Error("delete_failed");
        return true;
      })
      .catch(function() {
        delete clearKeyMap[ord._key];
        return false;
      })
      .finally(function() {
        pendingMutationCount = Math.max(0, pendingMutationCount - 1);
      });
  });

  Promise.all(deletePromises).then(function() {
    allOrders = allOrders.filter(function(ord) {
      return !clearKeyMap[ord._key];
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
    unlockAudioCore(true, false, "order");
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
        utter.pitch = 1.0;
        window.speechSynthesis.speak(utter);
      } catch (err) {}
    }, 60);
  } catch (e) {}
}
// ==================== ระบบเสียงระฆังและปลุก/คืนสภาพระบบเสียงให้พร้อมดังเสมอ ====================
function getOrCreateAudioContext() {
  var AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx || audioCtx.state === "closed") {
    audioCtx = new AudioContextClass();
  }
  return audioCtx;
}

function recreateAudioContext() {
  try {
    if (audioCtx && typeof audioCtx.close === "function") {
      audioCtx.close().catch(function() {});
    }
  } catch (e) {}
  audioCtx = null;
  return getOrCreateAudioContext();
}

function ensureAudioContextAwake(callback) {
  try {
    var ctx = getOrCreateAudioContext();
    if (!ctx) {
      if (typeof callback === "function") callback(null);
      return;
    }
    if (ctx.state === "running") {
      if (typeof callback === "function") callback(ctx);
      return;
    }
    if (typeof ctx.resume === "function") {
      var settled = false;
      var fallbackTimer = setTimeout(function() {
        if (settled) return;
        settled = true;
        if (typeof callback === "function") callback(ctx);
      }, 220);

      ctx.resume().then(function() {
        if (settled) return;
        settled = true;
        clearTimeout(fallbackTimer);
        if (typeof callback === "function") callback(ctx);
      }).catch(function() {
        if (settled) return;
        settled = true;
        clearTimeout(fallbackTimer);
        if (typeof callback === "function") callback(ctx);
      });
    } else if (typeof callback === "function") {
      callback(ctx);
    }
  } catch (e) {
    if (typeof callback === "function") callback(null);
  }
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

  ensureAudioContextAwake(runEffectWithContext);
}

function scheduleKitchenWelcomeChime(ctx, onFinishedCallback) {
  if (speechVolume <= 0 || !ctx) {
    if (typeof onFinishedCallback === "function") onFinishedCallback();
    return;
  }

  var now = ctx.currentTime + 0.025;
  var effectiveGainScale = Math.min(1.25, calculateActualChimeGain(speechVolume) * 0.85);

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
    { freq: 783.99, start: 0.00, dur: 0.36, vol: 0.44 },
    { freq: 659.25, start: 0.14, dur: 0.42, vol: 0.46 },
    { freq: 523.25, start: 0.28, dur: 0.82, vol: 0.50 }
  ];

  for (var i = 0; i < notes.length; i++) {
    var n = notes[i];

    var osc = ctx.createOscillator();
    var noteGain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(n.freq, now + n.start);

    noteGain.gain.setValueAtTime(0.0001, now + n.start);
    noteGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, n.vol), now + n.start + 0.022);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

    osc.connect(noteGain);
    noteGain.connect(masterGain);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.02);

    var shimmerOsc = ctx.createOscillator();
    var shimmerGain = ctx.createGain();
    shimmerOsc.type = "sine";
    shimmerOsc.frequency.setValueAtTime(n.freq * 2, now + n.start);

    shimmerGain.gain.setValueAtTime(0.0001, now + n.start);
    shimmerGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, n.vol * 0.15), now + n.start + 0.015);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + (n.dur * 0.55));

    shimmerOsc.connect(shimmerGain);
    shimmerGain.connect(masterGain);
    shimmerOsc.start(now + n.start);
    shimmerOsc.stop(now + n.start + (n.dur * 0.6));
  }

  if (typeof onFinishedCallback === "function") {
    setTimeout(onFinishedCallback, 1200);
  }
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

function unlockAudioCore(playChime, requireRunningState, chimeKind) {
  var playedInThisCall = false;
  var targetChimeKind = chimeKind || "welcome";

  function confirmUnlockedAndPlay(ctx) {
    soundEnabled = true;
    userManuallyMuted = false;
    updateSoundUI();
    syncForegroundStateToServiceWorker();

    if (playedInThisCall || !playChime) return;
    playedInThisCall = true;
    hasPlayedWelcomeChime = true;
    if (targetChimeKind === "order") {
      scheduleThreeToneChime(ctx, null);
    } else {
      scheduleKitchenWelcomeChime(ctx, null);
    }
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
    isUnlockInProgress = false;
    recreateAudioContext();
    unlockAudioCore(true, false, "welcome");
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
    resetPullRefreshVisualAndState();
    var sleptMs = hiddenSinceAt > 0 ? (Date.now() - hiddenSinceAt) : 0;
    hiddenSinceAt = 0;
    if (sleptMs >= HARD_RELOAD_SLEEP_MS) {
      forceReloadPageNow();
      return;
    }
    needsWakeRefresh = true;
    lastOrdersJsonStr = "";
    fetchOrdersFromFirebase();
    if (hasDismissedWelcomeOverlay && !userManuallyMuted) {
      ensureAudioContextAwake(function(ctx) {
        if (ctx && ctx.state !== "running") {
          recreateAudioContext();
          ensureAudioContextAwake(null);
        }
      });
      unlockAudioCore(!hasPlayedWelcomeChime, true, "welcome");
    }
    if (keepAwakeMinutes > 0) {
      refreshScreenWakeLockTimer();
    }
  }
});

window.addEventListener("pageshow", function(ev) {
  syncForegroundStateToServiceWorker();
  if (hasDismissedWelcomeOverlay && !userManuallyMuted) {
    unlockAudioCore(!hasPlayedWelcomeChime, true, "welcome");
  }
  if (ev && ev.persisted) {
    needsWakeRefresh = true;
    lastOrdersJsonStr = "";
    fetchOrdersFromFirebase();
  }
});

window.addEventListener("focus", function() {
  if (hasDismissedWelcomeOverlay && !soundEnabled && !userManuallyMuted) {
    unlockAudioCore(!hasPlayedWelcomeChime, true, "welcome");
  }
});

function handleScreenGesture(ev) {
  var nowMs = Date.now();
  var wasIdleLongTime = (nowMs - lastUserInteractionAt) >= IDLE_WAKE_THRESHOLD_MS;
  lastUserInteractionAt = nowMs;

  if (ev && (ev.type === "touchstart" || ev.type === "pointerdown" || ev.type === "click")) {
    showBottomDockNow();
  }

  if (keepAwakeMinutes > 0) {
    refreshScreenWakeLockTimer();
  }

  if (!hasDismissedWelcomeOverlay) {
    return;
  }

  if (needsWakeRefresh || wasIdleLongTime) {
    needsWakeRefresh = false;
    lastOrdersJsonStr = "";
    fetchOrdersFromFirebase();
    if (!userManuallyMuted && !isUnlockInProgress) {
      isUnlockInProgress = true;
      unlockAudioCore(!hasPlayedWelcomeChime, true, "welcome");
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
  unlockAudioCore(!hasPlayedWelcomeChime, true, "welcome");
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
    btn.classList.remove("is-sound-off");
    btn.classList.add("is-sound-on");
    btn.setAttribute("title", "เปิดเสียงอยู่ (แตะเพื่อปิดเสียง)");
    btn.setAttribute("aria-label", "เปิดเสียงอยู่ แตะเพื่อปิดเสียง");
  } else {
    btn.classList.remove("is-sound-on");
    btn.classList.add("is-sound-off");
    btn.setAttribute("title", "ปิดเสียงอยู่ (แตะเพื่อเปิดเสียง)");
    btn.setAttribute("aria-label", "ปิดเสียงอยู่ แตะเพื่อเปิดเสียง");
  }
}

function playSingleChimeOnce(onFinishedCallback) {
  if (!soundEnabled || speechVolume <= 0) {
    if (typeof onFinishedCallback === "function") onFinishedCallback();
    return;
  }

  ensureAudioContextAwake(function(ctx) {
    if (!ctx) {
      if (typeof onFinishedCallback === "function") onFinishedCallback();
      return;
    }
    scheduleThreeToneChime(ctx, onFinishedCallback);
  });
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

function triggerIncomingOrderChime(newlyArrivedOrders) {
  if (!soundEnabled || !Array.isArray(newlyArrivedOrders) || newlyArrivedOrders.length === 0) return;

  var nowMs = Date.now();
  var keysToRing = [];

  for (var i = 0; i < newlyArrivedOrders.length; i++) {
    var ord = newlyArrivedOrders[i];
    if (!ord || !ord._key) continue;
    var custNorm = String(ord.customer || ord._key).trim().toLowerCase();
    var lastAt = lastCustomerChimeAt[custNorm] || 0;

    if (CUSTOMER_CHIME_COOLDOWN_MS <= 0 || (nowMs - lastAt) >= CUSTOMER_CHIME_COOLDOWN_MS) {
      lastCustomerChimeAt[custNorm] = nowMs;
      keysToRing.push(ord._key);
    }
  }

  if (keysToRing.length === 0) return;

  for (var k = 0; k < keysToRing.length; k++) {
    if (incomingChimeQueue.indexOf(keysToRing[k]) === -1) {
      incomingChimeQueue.push(keysToRing[k]);
    }
  }
  scheduleNextIncomingChime();
}

// ==================== แยกหมวดตรงตาม menu-data.js ของร้านยายแต้ม ====================
var NOODLE_ZONE_MENU_IDS = {
  "noodle-kaicheek": true,
  "noodle-tomyum": true,
  "noodle-pork": true,
  "noodle-yentafo": true,
  "wonton": true,
  "noodle-dry-mookrob": true,
  "kaolao": true,
  "tom-luad-moo": true,
  "rice": true
};

var RICE_ZONE_MENU_IDS = {
  "kaprao": true,
  "prikgaeng": true,
  "prikpao": true,
  "khaopad": true,
  "garlic": true,
  "kana": true,
  "omelet": true,
  "padseeew": true,
  "radna": true,
  "padthai": true,
  "suki": true,
  "khaotom": true
};

function detectDishCategory(item) {
  if (!item) return "rice";
  var opts = item.options || {};
  var menuId = (opts.menuId || "").toLowerCase().trim();

  if (menuId) {
    if (NOODLE_ZONE_MENU_IDS[menuId] || menuId.indexOf("noodle") === 0) {
      return "noodle";
    }
    if (RICE_ZONE_MENU_IDS[menuId]) {
      return "rice";
    }
  }

  var title = (item.menuLabel || item.menu || item.baseMenu || "").toLowerCase();
  if (/ราดหน้า|ผัดซีอิ๊ว|ผัดไทย|สุกี้|ข้าวต้ม/.test(title)) {
    return "rice";
  }
  if (/ก๋วยเตี๋ยว|เกี๊ยว|เกาเหลา|ต้มเลือดหมู|บะหมี่แห้งหมูกรอบ|ข้าวเปล่า/.test(title)) {
    return "noodle";
  }

  return "rice";
}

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

  var opts = item.options || {};
  var noodleType = String(opts.noodleType || "").trim();
  if (detectDishCategory(item) === "noodle" && noodleType) {
    titleNoParens = titleNoParens.replace(/^ก๋วยเตี๋ยว\s*/, "");
    titleNoParens = titleNoParens.replace(/ต้มยำแห้ง/g, "แห้งต้มยำ");
    titleNoParens = titleNoParens.replace(/\s*\+\s*น้ำตก/g, "น้ำตก");
    var escapedNoodle = noodleType.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var noodleRegex = new RegExp("\\s*" + escapedNoodle + "\\s*");
    if (noodleRegex.test(titleNoParens)) {
      titleNoParens = (noodleType + " " + titleNoParens.replace(noodleRegex, " "))
        .replace(/\s+/g, " ")
        .trim();
    }
  }

  return {
    title: titleNoParens,
    portionTag: portionTag
  };
}

function formatCleanDishTitle(item) {
  return parseDishDisplayParts(item).title;
}

function extractDishCoreSignature(item) {
  var clean = formatCleanDishTitle(item);
  var baseOnly = clean
    .replace(/\+.*$/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\s*(พิเศษ|ธรรมดา|ไม่ผัก|เผ็ดน้อย|เผ็ดมาก|ไม่เผ็ด|แยกน้ำ|ราดข้าว|กับข้าว).*$/g, "")
    .replace(/\s+/g, "")
    .trim();

  if (/ไข่เจียว|ไข่ข้น|ไข่ดาว/.test(baseOnly)) {
    var fryType = "ไข่เจียว";
    if (baseOnly.indexOf("ไข่ข้น") !== -1) fryType = "ไข่ข้น";
    else if (baseOnly.indexOf("ไข่ดาว") !== -1) fryType = "ไข่ดาว";

    return {
      mode: "fry",
      base: fryType,
      proteins: [],
      rawRest: baseOnly
    };
  }

  var core = baseOnly
    .replace(/\s*(ไข่ดาว|ไข่เจียว|ไข่ข้น).*$/g, "")
    .trim();

  var bases = ["ผัดกะเพรา", "กะเพรา", "ผัดพริกแกง", "พริกแกง", "ผัดคะน้า", "คะน้า", "ผัดผงกะหรี่", "ผัดพริกเผา", "ผัดน้ำมันหอย", "ทอดกระเทียม", "กระเทียม", "ข้าวผัด", "ผัดซีอิ๊ว", "ราดหน้า", "ผัดไทย", "สุกี้"];
  var matchedBase = "";
  var rest = core;

  for (var b = 0; b < bases.length; b++) {
    var idx = core.indexOf(bases[b]);
    if (idx !== -1) {
      matchedBase = bases[b].replace(/^ผัด/, "");
      rest = core.slice(idx + bases[b].length);
      break;
    }
  }

  if (!matchedBase) {
    matchedBase = core;
    rest = "";
  }

  var proteinTokens = ["หมูสับ", "หมูชิ้น", "หมูกรอบ", "หมูเด้ง", "หมู", "ไก่", "กุ้ง", "หมึก", "ปลาหมึก", "ทะเล", "เนื้อสับ", "เนื้อเปื่อย", "เนื้อ", "เป็ด", "ไข่เยี่ยวม้า", "เต้าหู้", "ปลากระป๋อง", "ตับ", "ปลาดุก", "แหนม"];
  var foundProteins = [];
  for (var p = 0; p < proteinTokens.length; p++) {
    var tok = proteinTokens[p];
    if (rest.indexOf(tok) !== -1) {
      if (tok === "หมู" && (foundProteins.indexOf("หมูสับ") !== -1 || foundProteins.indexOf("หมูชิ้น") !== -1 || foundProteins.indexOf("หมูกรอบ") !== -1 || foundProteins.indexOf("หมูเด้ง") !== -1)) {
        continue;
      }
      if (tok === "หมึก" && foundProteins.indexOf("ปลาหมึก") !== -1) {
        continue;
      }
      if (tok === "เนื้อ" && (foundProteins.indexOf("เนื้อสับ") !== -1 || foundProteins.indexOf("เนื้อเปื่อย") !== -1)) {
        continue;
      }
      foundProteins.push(tok);
    }
  }

  return {
    mode: "stirfry",
    base: matchedBase,
    proteins: foundProteins,
    rawRest: rest
  };
}

function canCookDishesTogether(sigA, sigB) {
  if (!sigA || !sigB || sigA.mode !== sigB.mode) return false;
  if (!sigA.base || sigA.base !== sigB.base) return false;
  if (sigA.base === "ข้าวเปล่า" || sigA.base === "บิลกระดาษ") return false;

  if (sigA.mode === "fry") {
    return true;
  }

  if (sigA.proteins.length === 0 && sigB.proteins.length === 0) {
    return sigA.rawRest === sigB.rawRest;
  }
  if (sigA.proteins.length === 0 || sigB.proteins.length === 0) {
    return false;
  }

  var aSubsetOfB = sigA.proteins.every(function(p) { return sigB.proteins.indexOf(p) !== -1; });
  var bSubsetOfA = sigB.proteins.every(function(p) { return sigA.proteins.indexOf(p) !== -1; });
  return aSubsetOfB || bSubsetOfA;
}

var BATCH_GROUP_COLORS = [
  { color: "#dc2626", glow: "rgba(220, 38, 38, 0.22)" },
  { color: "#9333ea", glow: "rgba(147, 51, 234, 0.22)" },
  { color: "#059669", glow: "rgba(5, 150, 105, 0.22)" },
  { color: "#ea580c", glow: "rgba(234, 88, 12, 0.22)" },
  { color: "#db2777", glow: "rgba(219, 39, 119, 0.22)" },
  { color: "#ca8a04", glow: "rgba(202, 138, 4, 0.22)" }
];

var BATCH_FRY_COLORS = [
  { color: "#0284c7", glow: "rgba(2, 132, 199, 0.22)" },
  { color: "#0891b2", glow: "rgba(8, 145, 178, 0.22)" },
  { color: "#4f46e5", glow: "rgba(79, 70, 229, 0.22)" }
];

function computeTopBatchableRiceKeys(sortedRiceEntries) {
  var batchableMap = {};
  if (!Array.isArray(sortedRiceEntries) || sortedRiceEntries.length < 2) {
    return batchableMap;
  }

  var activeEntries = [];
  for (var i = 0; i < sortedRiceEntries.length; i++) {
    var ent = sortedRiceEntries[i];
    if (!ent || !ent.order || !ent.item || Boolean(ent.item.done)) continue;
    activeEntries.push({
      uid: ent.order._key + "_" + ent.itemIndex,
      custNorm: String(ent.order.customer || ent.order._key).trim().toLowerCase(),
      sig: extractDishCoreSignature(ent.item)
    });
  }

  var n = activeEntries.length;
  if (n < 2) return batchableMap;

  var parent = [];
  for (var p = 0; p < n; p++) parent[p] = p;
  function findRoot(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  function unionSet(a, b) {
    var ra = findRoot(a);
    var rb = findRoot(b);
    if (ra !== rb) parent[rb] = ra;
  }

  for (var a = 0; a < n; a++) {
    for (var b = a + 1; b < n; b++) {
      if (canCookDishesTogether(activeEntries[a].sig, activeEntries[b].sig)) {
        unionSet(a, b);
      }
    }
  }

  var groupsByRoot = {};
  for (var g = 0; g < n; g++) {
    var root = findRoot(g);
    if (!groupsByRoot[root]) groupsByRoot[root] = [];
    groupsByRoot[root].push(g);
  }

  var stirFryColorIdx = 0;
  var fryColorIdx = 0;
  var rootKeys = Object.keys(groupsByRoot);

  for (var r = 0; r < rootKeys.length; r++) {
    var members = groupsByRoot[rootKeys[r]];
    if (members.length < 2) continue;

    var uniqueCustomers = {};
    var custCount = 0;
    for (var m = 0; m < members.length; m++) {
      var cName = activeEntries[members[m]].custNorm;
      if (!uniqueCustomers[cName]) {
        uniqueCustomers[cName] = true;
        custCount++;
      }
    }
    if (custCount < 2) continue;

    var mode = activeEntries[members[0]].sig.mode;
    var colorObj;
    if (mode === "fry") {
      colorObj = BATCH_FRY_COLORS[fryColorIdx % BATCH_FRY_COLORS.length];
      fryColorIdx++;
    } else {
      colorObj = BATCH_GROUP_COLORS[stirFryColorIdx % BATCH_GROUP_COLORS.length];
      stirFryColorIdx++;
    }

    for (var k = 0; k < members.length; k++) {
      var memberEntry = activeEntries[members[k]];
      batchableMap[memberEntry.uid] = {
        type: mode === "fry" ? "fry" : "stirfry",
        color: colorObj.color,
        glow: colorObj.glow
      };
    }
  }

  return batchableMap;
}

function getCustomerPaletteMapForToday(ordersList) {
  var map = {};
  var idx = 0;
  var fifo = (ordersList || []).slice().sort(function(a, b) {
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
  for (var i = 0; i < fifo.length; i++) {
    var ord = fifo[i];
    if (!ord || ord.isPaperBill) continue;
    var key = String(ord.customer || "ไม่ระบุโต๊ะ").trim().toLowerCase();
    if (!map[key]) {
      map[key] = CUSTOMER_GROUP_PALETTES[idx % CUSTOMER_GROUP_PALETTES.length];
      idx += 1;
    }
  }
  return map;
}

function areEntriesInSameTimedRun(entryA, entryB) {
  if (!entryA || !entryB || !entryA.order || !entryB.order) return false;
  if (entryA.isPaperBill || entryB.isPaperBill) return false;
  var custA = String(entryA.order.customer || "ไม่ระบุโต๊ะ").trim().toLowerCase();
  var custB = String(entryB.order.customer || "ไม่ระบุโต๊ะ").trim().toLowerCase();
  if (custA !== custB) return false;

  if (entryA.order._key && entryA.order._key === entryB.order._key) {
    return true;
  }

  var tA = Number(entryA.order.createdAt) || 0;
  var tB = Number(entryB.order.createdAt) || 0;
  if (tA > 0 && tB > 0) {
    return Math.abs(tB - tA) <= SAME_CUSTOMER_GROUP_MAX_GAP_MS;
  }

  var lblA = String(entryA.order._timeLabel || "").trim();
  var lblB = String(entryB.order._timeLabel || "").trim();
  return lblA !== "" && lblA === lblB;
}

function groupAdjacentTimedRuns(entriesList, customerPaletteMap) {
  if (!Array.isArray(entriesList) || entriesList.length === 0) return [];
  var runs = [];
  var latestRunIndexByCust = {};

  for (var i = 0; i < entriesList.length; i++) {
    var ent = entriesList[i];
    if (!ent || !ent.order) continue;

    // บิลกระดาษแยกแสดงเดี่ยวตามคิวเดิม ไม่นำไปรวมกับโต๊ะอื่น
    if (ent.isPaperBill) {
      runs.push({
        customerName: ent.order.customer || "บิลกระดาษ",
        timeLabel: ent.order._timeLabel || "",
        palette: CUSTOMER_GROUP_PALETTES[0],
        isPaperBill: true,
        entries: [ent]
      });
      continue;
    }

    var curCustName = ent.order.customer || "ไม่ระบุโต๊ะ";
    var curCustKey = String(curCustName).trim().toLowerCase();
    var entTime = Number(ent.order.createdAt) || 0;
    var existingIdx = latestRunIndexByCust[curCustKey];
    var canMerge = false;

    if (typeof existingIdx === "number" && runs[existingIdx] && !runs[existingIdx].isPaperBill) {
      var prevRun = runs[existingIdx];
      var lastEnt = prevRun.entries[prevRun.entries.length - 1];
      canMerge = areEntriesInSameTimedRun(lastEnt, ent);
    }

    if (canMerge) {
      runs[existingIdx].entries.push(ent);
      if (entTime > (runs[existingIdx].lastCreatedAt || 0)) {
        runs[existingIdx].lastCreatedAt = entTime;
      }
    } else {
      var pal = (customerPaletteMap && customerPaletteMap[curCustKey])
        ? customerPaletteMap[curCustKey]
        : CUSTOMER_GROUP_PALETTES[0];

      runs.push({
        customerName: curCustName,
        timeLabel: ent.order._timeLabel || "",
        palette: pal,
        isPaperBill: false,
        lastCreatedAt: entTime,
        entries: [ent]
      });
      latestRunIndexByCust[curCustKey] = runs.length - 1;
    }
  }

  return runs;
}

function getDisplayUnitWord(item) {
  if (!item) return "รายการ";
  var opts = item.options || {};
  var menuId = (opts.menuId || "").toLowerCase();
  var rawTitle = item.menuLabel || item.menu || item.baseMenu || "";
  var orderType = opts.orderType || (rawTitle.indexOf("กลับบ้าน") !== -1 ? "กลับบ้าน" : "ทานที่ร้าน");

  if (orderType === "กลับบ้าน") {
    if (menuId === "radna" || rawTitle.indexOf("ราดหน้า") === 0) {
      return "ถุง";
    }
    if (menuId === "khaotom" || rawTitle.indexOf("ข้าวต้ม") === 0) {
      return "ถุง";
    }
    if (menuId === "rice" || menuId === "plainrice" || menuId === "steamedrice" || /ข้าวเปล่า/.test(rawTitle)) {
      return "ถุง";
    }
  }
  return item.unitWord || "รายการ";
}

function formatSpeechDishTitle(item) {
  var parts = parseDishDisplayParts(item);
  var portionWord = parts.portionTag ? (" " + parts.portionTag) : "";
  return (parts.title + portionWord)
    .replace(/\s*\+\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildOrderSpeechPhrases(targetOrder, isAutoIncoming) {
  if (!targetOrder || targetOrder.status === "done" || targetOrder.isPaperBill) return [];

  var itemsList = Array.isArray(targetOrder.items) ? targetOrder.items : [];
  var dishPhrases = [];

  for (var j = 0; j < itemsList.length; j++) {
    var it = itemsList[j];
    if (Boolean(it.done)) continue;

    var title = formatSpeechDishTitle(it);
    var qty = it.qty || 1;
    var unit = getDisplayUnitWord(it);
    var line = title + " " + qty + " " + unit;
    if (it.note && it.note.trim() !== "" && it.note.trim() !== "-") {
      var cleanNote = it.note.trim().replace(/\s*\+\s*/g, " ").replace(/\s+/g, " ");
      line += " หมายเหตุ " + cleanNote;
    }
    dishPhrases.push(line);
  }

  if (dishPhrases.length === 0) return [];

  var headerText = (isAutoIncoming ? "ออเดอร์ใหม่ " : "") + (targetOrder.customer || "ไม่ระบุโต๊ะ");
  var fullSentence = headerText + " ... " + dishPhrases.join(" ... ");

  return [{ text: fullSentence, pauseAfterMs: 350 }];
}

function buildZoneSpeechPhrases(zoneType) {
  var todayKey = getTodayDateKey();
  var zoneEntries = [];
  var totalZoneQty = 0;

  var fifoOrders = allOrders.slice().sort(function(a, b) {
    return (a.createdAt || 0) - (b.createdAt || 0);
  });

  for (var i = 0; i < fifoOrders.length; i++) {
    var ord = fifoOrders[i];
    if (!ord || ord.status === "done" || ord._dateKey !== todayKey) continue;

    if (ord.isPaperBill) {
      var paperZone = ord.zone === "noodle" ? "noodle" : "rice";
      if (paperZone === zoneType) {
        zoneEntries.push({ order: ord, item: null, isPaperBill: true });
        totalZoneQty += 1;
      }
      continue;
    }

    var items = Array.isArray(ord.items) ? ord.items : [];
    for (var j = 0; j < items.length; j++) {
      if (Boolean(items[j].done)) continue;
      var cat = detectDishCategory(items[j]);
      if (cat === zoneType) {
        zoneEntries.push({ order: ord, item: items[j], isPaperBill: false });
        totalZoneQty += Number(items[j].qty) || 1;
      }
    }
  }

  if (zoneEntries.length === 0) return [];

  var zoneHeader = zoneType === "noodle"
    ? ("รายการก๋วยเตี๋ยวทั้งหมด " + totalZoneQty + " รายการ")
    : ("รายการข้าวทั้งหมด " + totalZoneQty + " รายการ");

  var itemTexts = [];

  if (speakZoneCustomerName) {
    var runs = groupAdjacentTimedRuns(zoneEntries, null);
    for (var r = 0; r < runs.length; r++) {
      var run = runs[r];
      if (run.entries.length === 1 && run.entries[0].isPaperBill) {
        itemTexts.push(run.entries[0].order.customer || "บิลกระดาษ");
        continue;
      }
      var runDishTexts = [];
      for (var d = 0; d < run.entries.length; d++) {
        var subEnt = run.entries[d];
        var subTitle = formatSpeechDishTitle(subEnt.item);
        var subQty = subEnt.item.qty || 1;
        var subUnit = getDisplayUnitWord(subEnt.item);
        var subLine = subTitle + " " + subQty + " " + subUnit;

        if (subEnt.item.note && subEnt.item.note.trim() !== "" && subEnt.item.note.trim() !== "-") {
          var subCleanNote = subEnt.item.note.trim().replace(/\s*\+\s*/g, " ").replace(/\s+/g, " ");
          subLine += " หมายเหตุ " + subCleanNote;
        }
        runDishTexts.push(subLine);
      }
      itemTexts.push(runDishTexts.join(" ... ") + " ของ " + (run.customerName || "ไม่ระบุโต๊ะ"));
    }
  } else {
    for (var k = 0; k < zoneEntries.length; k++) {
      var ent = zoneEntries[k];
      if (ent.isPaperBill) {
        itemTexts.push(ent.order.customer || "บิลกระดาษ");
        continue;
      }
      var title = formatSpeechDishTitle(ent.item);
      var qty = ent.item.qty || 1;
      var unit = getDisplayUnitWord(ent.item);
      var line = title + " " + qty + " " + unit;

      if (ent.item.note && ent.item.note.trim() !== "" && ent.item.note.trim() !== "-") {
        var cleanNote = ent.item.note.trim().replace(/\s*\+\s*/g, " ").replace(/\s+/g, " ");
        line += " หมายเหตุ " + cleanNote;
      }
      itemTexts.push(line);
    }
  }

  var combinedText = zoneHeader + " ... " + itemTexts.join(" ... ");
  return [{ text: combinedText, pauseAfterMs: 350 }];
}

function speakZoneItems(zoneType, ev) {
  if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
  if (!("speechSynthesis" in window)) return;

  if (!soundEnabled) unlockAudioCore(false, false, "welcome");

  if (speakingZoneType === zoneType && isSpeakingQueueActive) {
    stopSpeakingNow();
    return;
  }

  stopSpeakingNow();
  var phrases = buildZoneSpeechPhrases(zoneType);
  if (!phrases || phrases.length === 0) return;

  isSpeakingQueueActive = true;
  speakingZoneType = zoneType;
  speechPhraseQueue = phrases;
  syncForegroundStateToServiceWorker();
  renderOrders();

  speakNextPhraseInOrder();
}

// ==================== เพิ่มบิลกระดาษ ====================
function addPaperBillFromZone(zoneType, ev) {
  if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
  if (isAddingPaperBill) return;
  isAddingPaperBill = true;

  var now = new Date();
  var nowMs = now.getTime();
  var todayKey = getTodayDateKey();
  var timeLabel = now.getHours().toString().padStart(2, "0") + ":" + now.getMinutes().toString().padStart(2, "0") + " น.";
  var orderKey = "paper_" + nowMs + "_" + Math.random().toString(36).slice(2, 6);

  var newOrder = {
    customer: "บิลกระดาษ",
    isPaperBill: true,
    zone: zoneType || "rice",
    status: "pending",
    orderDate: todayKey,
    time: timeLabel,
    createdAt: nowMs,
    items: []
  };

  var localCopy = Object.assign({}, newOrder, {
    _key: orderKey,
    _dateKey: todayKey,
    _timeLabel: timeLabel
  });

  knownBatchIds[orderKey] = true;
  allOrders.unshift(localCopy);
  playUiFeedbackTone("tab");
  renderOrders();

  pendingMutationCount++;
  lastOrdersJsonStr = "";
  fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(orderKey) + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(newOrder)
  })
    .then(function(res) {
      if (!res.ok) throw new Error("paper_bill_put_failed");
    })
    .catch(function() {})
    .finally(function() {
      pendingMutationCount = Math.max(0, pendingMutationCount - 1);
      isAddingPaperBill = false;
    });
}

function speakNextPhraseInOrder() {
  if (speechPhraseQueue.length === 0) {
    processNextSpeechQueue();
    return;
  }

  var currentPhrase = speechPhraseQueue.shift();
  var phraseText = currentPhrase.text;
  var pauseMs = currentPhrase.pauseAfterMs || 350;

  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    var utter = new SpeechSynthesisUtterance(phraseText);
    utter.lang = "th-TH";
    var thVoice = getPreferredThaiVoice();
    if (thVoice) utter.voice = thVoice;
    utter.volume = 1.0;
    utter.rate = speechRate;
    utter.pitch = 1.0;

    var advanced = false;
    function advanceAfterPause() {
      if (advanced) return;
      advanced = true;
      clearTimeout(safetyTimeout);
      if (speechPhraseQueue.length > 0) {
        speechPauseTimer = setTimeout(function() {
          speechPauseTimer = null;
          speakNextPhraseInOrder();
        }, pauseMs);
      } else {
        processNextSpeechQueue();
      }
    }

    var safetyTimeout = setTimeout(advanceAfterPause, Math.max(4000, phraseText.length * 180));

    utter.onend = advanceAfterPause;
    utter.onerror = advanceAfterPause;

    window.speechSynthesis.speak(utter);
  } catch (e) {
    processNextSpeechQueue();
  }
}

function processNextSpeechQueue() {
  if (speechPauseTimer) {
    clearTimeout(speechPauseTimer);
    speechPauseTimer = null;
  }

  if (speechQueue.length === 0) {
    isSpeakingQueueActive = false;
    speakingZoneType = null;
    syncForegroundStateToServiceWorker();
    renderOrders();
    if (incomingChimeQueue.length > 0) {
      scheduleNextIncomingChime();
    }
    return;
  }

  var job = speechQueue.shift();
  var targetOrder = null;
  for (var i = 0; i < allOrders.length; i++) {
    if (allOrders[i]._key === job.orderKey) {
      targetOrder = allOrders[i];
      break;
    }
  }

  if (!targetOrder || targetOrder.status === "done" || targetOrder.isPaperBill) {
    processNextSpeechQueue();
    return;
  }

  var phrases = buildOrderSpeechPhrases(targetOrder, Boolean(job.isAutoIncoming));
  if (!phrases || phrases.length === 0) {
    processNextSpeechQueue();
    return;
  }

  isSpeakingQueueActive = true;
  speakingZoneType = null;
  speechPhraseQueue = phrases;
  syncForegroundStateToServiceWorker();
  renderOrders();

  speakNextPhraseInOrder();
}

function enqueueOrderSpeech(orderKey, isAutoIncoming) {
  if (!("speechSynthesis" in window)) return;
  speechQueue.push({ orderKey: orderKey, isAutoIncoming: Boolean(isAutoIncoming) });
  if (!isSpeakingQueueActive) {
    processNextSpeechQueue();
  }
}

function getDateKeyOffset(daysOffset) {
  var d = new Date();
  d.setDate(d.getDate() + (daysOffset || 0));
  var y = d.getFullYear();
  var m = (d.getMonth() + 1).toString().padStart(2, "0");
  var day = d.getDate().toString().padStart(2, "0");
  return y + "-" + m + "-" + day;
}

function getTodayDateKey() {
  return getDateKeyOffset(0);
}

function getOrderDateKey(ord) {
  if (ord && typeof ord.orderDate === "string" && ord.orderDate.trim() !== "") {
    return ord.orderDate.trim();
  }
  if (ord && ord.createdAt) {
    var d = new Date(Number(ord.createdAt));
    if (!isNaN(d.getTime())) {
      var y = d.getFullYear();
      var m = (d.getMonth() + 1).toString().padStart(2, "0");
      var day = d.getDate().toString().padStart(2, "0");
      return y + "-" + m + "-" + day;
    }
  }
  return getTodayDateKey();
}

function formatThaiDateHeading(dateKey) {
  var todayKey = getTodayDateKey();
  var yesterdayKey = getDateKeyOffset(-1);

  if (dateKey === todayKey) return "วันนี้";
  if (dateKey === yesterdayKey) return "เมื่อวาน";

  var parts = (dateKey || "").split("-");
  if (parts.length === 3) {
    var months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
    var day = parseInt(parts[2], 10);
    var mIdx = parseInt(parts[1], 10) - 1;
    var thaiYear = parseInt(parts[0], 10) + 543;
    return day + " " + (months[mIdx] || parts[1]) + " " + thaiYear;
  }
  return dateKey;
}

function togglePastDateGroup(dateKey) {
  expandedPastDates[dateKey] = !expandedPastDates[dateKey];
  renderOrders();
}

function formatOrderTimeFallback(ord) {
  if (ord && typeof ord.time === "string" && ord.time.trim() !== "") {
    return ord.time.trim();
  }
  if (ord && ord.createdAt) {
    var d = new Date(Number(ord.createdAt));
    if (!isNaN(d.getTime())) {
      return d.getHours().toString().padStart(2, "0") + ":" + d.getMinutes().toString().padStart(2, "0") + " น.";
    }
  }
  return "";
}

function fetchOrdersFromFirebase() {
  if (
    isFetchingOrders ||
    pendingMutationCount > 0 ||
    isPagerDragging ||
    activeHoldTimer ||
    activeItemRevertTimer ||
    activeItemRevertDelayTimer ||
    activeDishCompleteTimer ||
    activeDishDelayTimer ||
    isClearingDoneOrders
  ) return;

  isFetchingOrders = true;
  var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  var timeoutId = controller ? setTimeout(function() { controller.abort(); }, 12000) : null;

  fetch(FIREBASE_DB_URL + "/orders.json?t=" + Date.now(), {
    cache: "no-store",
    signal: controller ? controller.signal : undefined
  })
    .then(function(res) {
      if (timeoutId) clearTimeout(timeoutId);
      if (!res.ok) throw new Error("orders_http_" + res.status);
      return res.text();
    })
    .then(function(rawText) {
      if (rawText === lastOrdersJsonStr) return;

      var data = null;
      try {
        data = JSON.parse(rawText);
      } catch (e) {
        return;
      }

      if (pendingMutationCount > 0 || isClearingDoneOrders || activeItemRevertTimer || activeItemRevertDelayTimer || activeDishCompleteTimer || activeDishDelayTimer) return;
      lastOrdersJsonStr = rawText;
      var today = getTodayDateKey();
      var list = [];
      var newlyArrivedOrders = [];

      if (data && typeof data === "object") {
        var keys = Object.keys(data);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          var ord = data[k];
          if (!ord || typeof ord !== "object") continue;
          ord._key = k;
          ord._dateKey = getOrderDateKey(ord);
          ord._timeLabel = formatOrderTimeFallback(ord);

          list.push(ord);

          if (!knownBatchIds[k]) {
            knownBatchIds[k] = true;
            if (!isFirstLoad && ord._dateKey === today && ord.status !== "done" && !ord.isPaperBill) {
              unreadOrderKeys[k] = true;
              newlyArrivedOrders.push(ord);
            }
          }
        }
      }

      list.sort(function(a, b) {
        return (b.createdAt || 0) - (a.createdAt || 0);
      });

      allOrders = list;
      isFirstLoad = false;

      renderOrders();

      if (newlyArrivedOrders.length > 0 && soundEnabled) {
        newlyArrivedOrders.sort(function(a, b) {
          return (a.createdAt || 0) - (b.createdAt || 0);
        });
        triggerIncomingOrderChime(newlyArrivedOrders);
      }
    })
    .catch(function() {})
    .finally(function() {
      if (timeoutId) clearTimeout(timeoutId);
      isFetchingOrders = false;
    });
}

function setFilter(filterKey, btnEl, shouldPlayTone) {
  switchToFilterPage(filterKey, shouldPlayTone);
}

function startHoldAction(btnEl, orderKey, nextStatus, defaultLabelText) {
  cancelHoldAction(false);
  activeHoldBtn = btnEl;
  activeHoldDefaultText = defaultLabelText;

  var labelEl = btnEl.querySelector(".hold-btn-label");
  if (labelEl) {
    labelEl.innerText = "กดค้าง...";
  }

  void btnEl.offsetWidth;
  btnEl.classList.add("is-holding");

  activeHoldTimer = setTimeout(function() {
    cancelHoldAction(true);
    markOrderStatus(orderKey, nextStatus);
  }, 500);
}

function cancelHoldAction(isCompleted) {
  if (activeHoldTimer) {
    clearTimeout(activeHoldTimer);
    activeHoldTimer = null;
  }
  if (activeHoldBtn) {
    activeHoldBtn.classList.remove("is-holding");
    if (!isCompleted) {
      var labelEl = activeHoldBtn.querySelector(".hold-btn-label");
      if (labelEl) {
        labelEl.innerText = activeHoldDefaultText;
      }
    }
    activeHoldBtn = null;
  }
}

function startRevertDishHold(rowEl, orderKey, itemIndex, ev) {
  if (!rowEl) return;
  cancelRevertDishHold(false);

  activeItemRevertRow = rowEl;
  if (ev && ev.pointerId !== undefined) {
    activeItemRevertPointerId = ev.pointerId;
  }

  activeItemRevertDelayTimer = setTimeout(function() {
    activeItemRevertDelayTimer = null;
    if (!activeItemRevertRow) return;

    void activeItemRevertRow.offsetWidth;
    activeItemRevertRow.classList.add("is-holding-revert");

    activeItemRevertTimer = setTimeout(function() {
      cancelRevertDishHold(true);
      revertSingleDishToActive(orderKey, itemIndex);
    }, REVERT_HOLD_FILL_MS);
  }, REVERT_HOLD_START_DELAY_MS);
}

function checkRevertDishMove(rowEl, ev) {
  if ((!activeItemRevertDelayTimer && !activeItemRevertTimer) || !rowEl || !ev) return;
  var rect = rowEl.getBoundingClientRect();
  var margin = 12;
  var isOutside =
    ev.clientX < rect.left - margin ||
    ev.clientX > rect.right + margin ||
    ev.clientY < rect.top - margin ||
    ev.clientY > rect.bottom + margin;

  if (isOutside) {
    cancelRevertDishHold(false, ev);
  }
}

function cancelRevertDishHold(isCompleted, ev) {
  if (activeItemRevertDelayTimer) {
    clearTimeout(activeItemRevertDelayTimer);
    activeItemRevertDelayTimer = null;
  }
  if (activeItemRevertTimer) {
    clearTimeout(activeItemRevertTimer);
    activeItemRevertTimer = null;
  }
  if (activeItemRevertRow) {
    activeItemRevertRow.classList.remove("is-holding-revert");
    activeItemRevertRow = null;
  }
  activeItemRevertPointerId = null;
}

function revertSingleDishToActive(orderKey, itemIndex) {
  var targetOrder = null;
  for (var i = 0; i < allOrders.length; i++) {
    if (allOrders[i]._key === orderKey) {
      targetOrder = allOrders[i];
      break;
    }
  }
  if (!targetOrder || !Array.isArray(targetOrder.items) || !targetOrder.items[itemIndex]) return;

  targetOrder.status = "pending";
  targetOrder.items[itemIndex].done = false;
  targetOrder.items[itemIndex].crossed = false;

  playActionChimeEffect("reopen");
  renderOrders();

  pendingMutationCount++;
  lastOrdersJsonStr = "";
  fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(orderKey) + "/status.json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify("pending")
  })
    .then(function(res) {
      if (!res.ok) throw new Error("status_update_failed");
    })
    .catch(function() {})
    .finally(function() {
      pendingMutationCount = Math.max(0, pendingMutationCount - 1);
    });

  pendingMutationCount++;
  lastOrdersJsonStr = "";
  fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(orderKey) + "/items/" + itemIndex + ".json", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ done: false, crossed: false })
  })
    .then(function(res) {
      if (!res.ok) throw new Error("item_update_failed");
    })
    .catch(function() {})
    .finally(function() {
      pendingMutationCount = Math.max(0, pendingMutationCount - 1);
    });
}

function startCompleteDishHold(rowEl, orderKey, itemIndex, ev) {
  if (!rowEl) return;
  cancelCompleteDishHold(false);
  didJustCompleteDishHold = false;
  dishTapMoved = false;
  if (ev) {
    dishTapStartX = ev.clientX || 0;
    dishTapStartY = ev.clientY || 0;
  }

  if (unreadOrderKeys[orderKey]) {
    return;
  }

  activeDishCompleteRow = rowEl;
  if (ev && ev.pointerId !== undefined) {
    activeDishCompletePointerId = ev.pointerId;
  }

  activeDishDelayTimer = setTimeout(function() {
    activeDishDelayTimer = null;
    if (!activeDishCompleteRow) return;

    void activeDishCompleteRow.offsetWidth;
    activeDishCompleteRow.classList.add("is-holding-complete");

    activeDishCompleteTimer = setTimeout(function() {
      didJustCompleteDishHold = true;
      cancelCompleteDishHold(true);
      finishSingleDishToBilling(orderKey, itemIndex);
    }, DISH_HOLD_FILL_MS);
  }, DISH_HOLD_START_DELAY_MS);
}

function startCompletePaperBillHold(rowEl, orderKey, ev) {
  if (!rowEl) return;
  cancelCompleteDishHold(false);
  didJustCompleteDishHold = false;
  dishTapMoved = false;
  if (ev) {
    dishTapStartX = ev.clientX || 0;
    dishTapStartY = ev.clientY || 0;
  }

  activeDishCompleteRow = rowEl;
  if (ev && ev.pointerId !== undefined) {
    activeDishCompletePointerId = ev.pointerId;
  }

  activeDishDelayTimer = setTimeout(function() {
    activeDishDelayTimer = null;
    if (!activeDishCompleteRow) return;

    void activeDishCompleteRow.offsetWidth;
    activeDishCompleteRow.classList.add("is-holding-complete");

    activeDishCompleteTimer = setTimeout(function() {
      didJustCompleteDishHold = true;
      cancelCompleteDishHold(true);
      markOrderStatus(orderKey, "done");
    }, DISH_HOLD_FILL_MS);
  }, DISH_HOLD_START_DELAY_MS);
}

function checkCompleteDishMove(rowEl, ev) {
  if (ev && (Math.abs(ev.clientX - dishTapStartX) > 10 || Math.abs(ev.clientY - dishTapStartY) > 10)) {
    dishTapMoved = true;
  }
  if ((!activeDishDelayTimer && !activeDishCompleteTimer) || !rowEl || !ev) return;
  var rect = rowEl.getBoundingClientRect();
  var margin = 12;
  var isOutside =
    ev.clientX < rect.left - margin ||
    ev.clientX > rect.right + margin ||
    ev.clientY < rect.top - margin ||
    ev.clientY > rect.bottom + margin;

  if (isOutside) {
    cancelCompleteDishHold(false);
  }
}

function cancelCompleteDishHold(isCompleted) {
  if (activeDishDelayTimer) {
    clearTimeout(activeDishDelayTimer);
    activeDishDelayTimer = null;
  }
  if (activeDishCompleteTimer) {
    clearTimeout(activeDishCompleteTimer);
    activeDishCompleteTimer = null;
  }
  if (activeDishCompleteRow) {
    activeDishCompleteRow.classList.remove("is-holding-complete");
    activeDishCompleteRow = null;
  }
  activeDishCompletePointerId = null;
}

function finishSingleDishToBilling(orderKey, itemIndex) {
  var targetOrder = null;
  for (var i = 0; i < allOrders.length; i++) {
    if (allOrders[i]._key === orderKey) {
      targetOrder = allOrders[i];
      break;
    }
  }
  if (!targetOrder || targetOrder.status === "done" || targetOrder.isPaperBill) return;
  if (!Array.isArray(targetOrder.items) || !targetOrder.items[itemIndex]) return;

  targetOrder.items[itemIndex].done = true;
  targetOrder.items[itemIndex].crossed = false;
  markOrderAsRead(orderKey);

  var allItemsFinished = targetOrder.items.every(function(it) {
    return Boolean(it && it.done);
  });

  if (allItemsFinished) {
    markOrderStatus(orderKey, "done");
    return;
  }

  playActionChimeEffect("complete");
  renderOrders();

  pendingMutationCount++;
  lastOrdersJsonStr = "";
  fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(orderKey) + "/items/" + itemIndex + ".json", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ done: true, crossed: false })
  })
    .then(function(res) {
      if (!res.ok) throw new Error("item_finish_failed");
    })
    .catch(function() {})
    .finally(function() {
      pendingMutationCount = Math.max(0, pendingMutationCount - 1);
    });
}

function onKdsDishRowTap(orderKey, ev) {
  if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();

  if (didJustCompleteDishHold) {
    didJustCompleteDishHold = false;
    return;
  }

  if (dishTapMoved || isPagerDragging || isPullingRefresh) {
    dishTapMoved = false;
    return;
  }

  if (unreadOrderKeys[orderKey]) {
    markOrderAsRead(orderKey);
  }
}

function markOrderStatus(orderKey, nextStatus) {
  var targetOrder = null;
  for (var i = 0; i < allOrders.length; i++) {
    if (allOrders[i]._key === orderKey) {
      targetOrder = allOrders[i];
      break;
    }
  }
  if (!targetOrder) return;

  targetOrder.status = nextStatus;
  markOrderAsRead(orderKey);

  if (nextStatus === "done") {
    targetOrder.doneAt = Date.now();
    playActionChimeEffect("complete");
  } else {
    playActionChimeEffect("reopen");
  }

  if (Array.isArray(targetOrder.items)) {
    for (var j = 0; j < targetOrder.items.length; j++) {
      targetOrder.items[j].done = (nextStatus === "done");
      targetOrder.items[j].crossed = false;
    }
  }

  renderOrders();

  pendingMutationCount++;
  lastOrdersJsonStr = "";
  fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(orderKey) + "/status.json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(nextStatus)
  })
    .then(function(res) {
      if (!res.ok) throw new Error("status_put_failed");
    })
    .catch(function() {})
    .finally(function() {
      pendingMutationCount = Math.max(0, pendingMutationCount - 1);
    });

  if (Array.isArray(targetOrder.items)) {
    pendingMutationCount++;
    lastOrdersJsonStr = "";
    fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(orderKey) + "/items.json", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(targetOrder.items)
    })
      .then(function(res) {
        if (!res.ok) throw new Error("items_put_failed");
      })
      .catch(function() {})
      .finally(function() {
        pendingMutationCount = Math.max(0, pendingMutationCount - 1);
      });
  }
}

function createKdsZoneDishRow(entry, batchableMap, isFirstActiveQueue, isInsideGroupBundle) {
  var ord = entry.order;
  var it = entry.item;
  var itemIndex = entry.itemIndex;
  var itemUid = ord._key + "_" + itemIndex;

  var isUnread = Boolean(unreadOrderKeys[ord._key]);
  var dishParts = parseDishDisplayParts(it);
  var qty = it.qty || 1;
  var unit = getDisplayUnitWord(it);
  var qtyNumUnitHTML = '<span class="thai-qty-chunk">' + escapeHtml(qty + " " + unit) + '</span>';
  var qtyLineHTML = (dishParts.portionTag ? (escapeHtml(dishParts.portionTag) + " ") : "") + qtyNumUnitHTML;
  var hasNote = it.note && it.note.trim() !== "" && it.note.trim() !== "-";
  var batchMatchObj = batchableMap ? batchableMap[itemUid] : null;

  var row = document.createElement("div");
  row.setAttribute("data-order-key", ord._key);

  row.className = "kds-dish-row" +
    (isFirstActiveQueue ? " is-current-focus" : "") +
    (isUnread ? " is-unread" : "");

  row.onpointerdown = function(ev) {
    startCompleteDishHold(row, ord._key, itemIndex, ev);
  };
  row.onpointermove = function(ev) {
    checkCompleteDishMove(row, ev);
  };
  row.onpointerup = function() {
    cancelCompleteDishHold(false);
  };
  row.onpointercancel = function() {
    cancelCompleteDishHold(false);
  };
  row.onclick = function(ev) {
    onKdsDishRowTap(ord._key, ev);
  };

  var focusTagHTML = isFirstActiveQueue ? '<span class="current-focus-tag">ปัจจุบัน</span>' : '';
  var unreadTagHTML = isUnread ? '<span class="row-unread-tag">NEW</span>' : '';
  var batchDotHTML = batchMatchObj
    ? '<span class="batch-match-dot' + (batchMatchObj.type === "fry" ? " is-continuous-fry" : "") + '" style="background:' + batchMatchObj.color + ';box-shadow:0 0 0 3px ' + batchMatchObj.glow + ';" title="เมนูทำร่วมกันได้"></span>'
    : '';

  var originMetaHTML = "";
  if (!isInsideGroupBundle) {
    var timeHTML = ord._timeLabel ? '<span class="kds-time-sub">' + escapeHtml(ord._timeLabel) + '</span>' : '';
    originMetaHTML =
      '<div class="kds-origin-meta">' +
        '<div class="kds-origin-top">' +
          '<span class="kds-table-name">' + escapeHtml(ord.customer || "ไม่ระบุโต๊ะ") + '</span>' +
          timeHTML +
        '</div>' +
        focusTagHTML +
      '</div>';
  } else if (focusTagHTML) {
    originMetaHTML =
      '<div class="kds-origin-meta is-only-focus-slot">' +
        focusTagHTML +
      '</div>';
  }

  row.innerHTML =
    '<span class="dish-complete-fill"></span>' +
    originMetaHTML +
    '<div class="kds-dish-info">' +
      '<div class="kds-dish-title-block">' +
        '<div class="kds-dish-title-line">' +
          '<span class="kds-dish-title">' + batchDotHTML + formatThaiDishTitle(dishParts.title) + '</span>' +
        '</div>' +
        (hasNote ? '<div class="kds-dish-note">หมายเหตุ: ' + formatThaiDishTitle(it.note) + '</div>' : '') +
      '</div>' +
      '<div class="kds-dish-qty-line">' +
        unreadTagHTML +
        '<span class="kds-dish-qty-unit">' + qtyLineHTML + '</span>' +
      '</div>' +
    '</div>';

  if (isUnread && unreadCardObserver) {
    unreadCardObserver.observe(row);
  }

  return row;
}

function createKdsZonePaperBillRow(entry, isFirstActiveQueue) {
  var ord = entry.order;
  var row = document.createElement("div");
  row.setAttribute("data-order-key", ord._key);
  row.className = "kds-dish-row" + (isFirstActiveQueue ? " is-current-focus" : "");

  row.onpointerdown = function(ev) {
    startCompletePaperBillHold(row, ord._key, ev);
  };
  row.onpointermove = function(ev) {
    checkCompleteDishMove(row, ev);
  };
  row.onpointerup = function() {
    cancelCompleteDishHold(false);
  };
  row.onpointercancel = function() {
    cancelCompleteDishHold(false);
  };

  var focusTagHTML = isFirstActiveQueue ? '<span class="current-focus-tag">ปัจจุบัน</span>' : '';
  var timeHTML = ord._timeLabel ? '<span class="kds-time-sub">' + escapeHtml(ord._timeLabel) + '</span>' : '';

  row.innerHTML =
    '<span class="dish-complete-fill"></span>' +
    '<div class="kds-origin-meta">' +
      '<div class="kds-origin-top">' +
        timeHTML +
      '</div>' +
      focusTagHTML +
    '</div>' +
    '<div class="kds-dish-info">' +
      '<div class="kds-dish-title-block">' +
        '<div class="kds-dish-title-line">' +
          '<span class="kds-dish-title">' + escapeHtml(ord.customer || "บิลกระดาษ") + '</span>' +
        '</div>' +
      '</div>' +
    '</div>';

  return row;
}

function createKdsZonePanel(zoneType, zoneTitle, entriesList, batchableMap, customerPaletteMap) {
  var panel = document.createElement("div");
  panel.className = "kds-zone-panel " + (zoneType === "noodle" ? "zone-noodle" : "zone-rice");

  var remainingQtyTotal = 0;
  for (var c = 0; c < entriesList.length; c++) {
    if (entriesList[c].isPaperBill) {
      if (entriesList[c].order.status !== "done") {
        remainingQtyTotal += 1;
      }
    } else if (!Boolean(entriesList[c].item.done)) {
      remainingQtyTotal += Number(entriesList[c].item.qty) || 1;
    }
  }

  var isSpeakingZone = (speakingZoneType === zoneType && isSpeakingQueueActive);

  var speakerWaveSVG =
    '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
      '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>' +
      '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>' +
    '</svg>';

  var plusSVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<line x1="12" y1="5" x2="12" y2="19"></line>' +
      '<line x1="5" y1="12" x2="19" y2="12"></line>' +
    '</svg>';

  var addPaperBtnHTML =
    '<button type="button" class="btn-zone-add-paper" onclick="addPaperBillFromZone(\'' + zoneType + '\', event)" title="เพิ่มบิลกระดาษ" aria-label="เพิ่มบิลกระดาษ">' +
      plusSVG +
    '</button>';

  var countSpeakBtnHTML = remainingQtyTotal > 0
    ? '<button type="button" class="btn-zone-count-speak' + (isSpeakingZone ? ' is-speaking' : '') + '" onclick="speakZoneItems(\'' + zoneType + '\', event)" title="แตะเพื่อฟังรายการ' + zoneTitle + 'ทั้งหมด" aria-label="แตะเพื่อฟังรายการ' + zoneTitle + 'ทั้งหมด">' +
        speakerWaveSVG +
        '<span>' + remainingQtyTotal + ' รายการ</span>' +
      '</button>'
    : '<button type="button" class="btn-zone-count-speak" disabled><span>0 รายการ</span></button>';

  panel.innerHTML =
    '<div class="kds-zone-header">' +
      '<span class="kds-zone-title">' + escapeHtml(zoneTitle) + '</span>' +
      '<div class="kds-zone-header-actions">' +
        addPaperBtnHTML +
        countSpeakBtnHTML +
      '</div>' +
    '</div>' +
    '<div class="kds-zone-body"></div>';

  var bodyEl = panel.querySelector(".kds-zone-body");

  if (entriesList.length === 0) {
    bodyEl.innerHTML = '<div class="kds-zone-empty">ไม่มีรายการค้าง</div>';
  } else {
    var runs = groupAdjacentTimedRuns(entriesList, customerPaletteMap);
    var highlightedFirst = false;

    for (var r = 0; r < runs.length; r++) {
      var run = runs[r];
      if (run.entries.length === 1) {
        var singleEnt = run.entries[0];
        if (singleEnt.isPaperBill) {
          var isFirstPaper = !highlightedFirst && singleEnt.order.status !== "done";
          if (isFirstPaper) highlightedFirst = true;
          bodyEl.appendChild(createKdsZonePaperBillRow(singleEnt, isFirstPaper));
        } else {
          var isFirstSingle = !highlightedFirst && !Boolean(singleEnt.item.done);
          if (isFirstSingle) highlightedFirst = true;
          bodyEl.appendChild(createKdsZoneDishRow(singleEnt, batchableMap, isFirstSingle, false));
        }
      } else {
        var bundleEl = document.createElement("div");
        bundleEl.className = "kds-grouped-bundle";

        var leftCol = document.createElement("div");
        leftCol.className = "kds-grouped-bundle-left";
        leftCol.innerHTML =
          '<span class="kds-table-name">' + escapeHtml(run.customerName) + '</span>' +
          (run.timeLabel ? '<span class="kds-time-sub">' + escapeHtml(run.timeLabel) + '</span>' : '');

        var itemsCol = document.createElement("div");
        itemsCol.className = "kds-grouped-bundle-items";

        for (var idx = 0; idx < run.entries.length; idx++) {
          var subEnt = run.entries[idx];
          var isFirstInSub = !highlightedFirst && !Boolean(subEnt.item.done);
          if (isFirstInSub) highlightedFirst = true;
          itemsCol.appendChild(createKdsZoneDishRow(subEnt, batchableMap, isFirstInSub, true));
        }

        bundleEl.appendChild(leftCol);
        bundleEl.appendChild(itemsCol);
        bodyEl.appendChild(bundleEl);
      }
    }
  }

  return panel;
}

function createPaperBillCardElement(ord) {
  var isDoneCard = ord.status === "done";
  var card = document.createElement("div");
  card.setAttribute("data-order-key", ord._key);
  card.className = "order-card is-paper-bill" + (isDoneCard ? " is-done" : "");

  var paperBtnText = isDoneCard ? "↩ ย้อนกลับ" : "✓ เสร็จ";
  var paperBtnHTML = isDoneCard
    ? '<button type="button" class="btn-hold-action btn-hold-reopen" ' +
        'onpointerdown="startHoldAction(this, \'' + ord._key + '\', \'pending\', \'' + paperBtnText + '\')" ' +
        'onpointerup="cancelHoldAction(false)" ' +
        'onpointerleave="cancelHoldAction(false)" ' +
        'onpointercancel="cancelHoldAction(false)" ' +
        'oncontextmenu="return false;">' +
        '<span class="hold-progress-fill"></span>' +
        '<span class="hold-btn-label">' + paperBtnText + '</span>' +
      '</button>'
    : '<button type="button" class="btn-hold-action btn-hold-complete" ' +
        'onpointerdown="startHoldAction(this, \'' + ord._key + '\', \'done\', \'' + paperBtnText + '\')" ' +
        'onpointerup="cancelHoldAction(false)" ' +
        'onpointerleave="cancelHoldAction(false)" ' +
        'onpointercancel="cancelHoldAction(false)" ' +
        'oncontextmenu="return false;">' +
        '<span class="hold-progress-fill"></span>' +
        '<span class="hold-btn-label">' + paperBtnText + '</span>' +
      '</button>';

  card.innerHTML =
    '<div class="header-left-group">' +
      '<span class="customer-tag">' + escapeHtml(ord.customer || "บิลกระดาษ") + '</span>' +
      '<span class="time-tag">' + escapeHtml(ord._timeLabel || "") + '</span>' +
    '</div>' +
    paperBtnHTML;

  return card;
}

function createCustomerSummaryBillCard(customerGroup, paletteObj) {
  if (customerGroup.isPaperBill && customerGroup.orders.length === 1) {
    return createPaperBillCardElement(customerGroup.orders[0]);
  }

  var hasPending = customerGroup.pendingCount > 0;
  var card = document.createElement("div");
  card.className = "order-card" + (hasPending ? " has-pending-items" : " is-all-completed");

  if (paletteObj && paletteObj.accent) {
    card.style.setProperty("--card-header-bg", paletteObj.accent);
  }

  var statusPillHTML = hasPending
    ? '<span class="bill-status-pill is-partial">กำลังทำอยู่ ' + customerGroup.pendingCount + ' รายการ</span>'
    : '<span class="bill-status-pill">ครบแล้ว ' + customerGroup.totalCount + ' รายการ</span>';

  var dishesHTML = "";
  for (var j = 0; j < customerGroup.allItems.length; j++) {
    var entry = customerGroup.allItems[j];
    var it = entry.item;
    var isItemFinished = Boolean(it.done) || entry.orderStatus === "done";
    var dishParts = parseDishDisplayParts(it);
    var qty = it.qty || 1;
    var unit = getDisplayUnitWord(it);
    var subQtyNumUnitHTML = '<span class="thai-qty-chunk">' + escapeHtml(qty + " " + unit) + '</span>';
    var subQtyHTML = (dishParts.portionTag ? (escapeHtml(dishParts.portionTag) + " ") : "") + subQtyNumUnitHTML;

    var holdAttrs = isItemFinished
      ? ' onpointerdown="startRevertDishHold(this, \'' + entry.orderKey + '\', ' + entry.itemIndex + ', event)"' +
        ' onpointermove="checkRevertDishMove(this, event)"' +
        ' onpointerup="cancelRevertDishHold(false, event)"' +
        ' onpointercancel="cancelRevertDishHold(false, event)"' +
        ' oncontextmenu="return false;"'
      : '';

    dishesHTML +=
      '<div class="done-dish-row ' + (isItemFinished ? 'is-finished' : 'is-still-cooking') + '"' + holdAttrs + '>' +
        (isItemFinished ? '<span class="dish-revert-fill"></span>' : '') +
        '<div class="done-dish-info-col">' +
          '<span class="done-dish-text">' + formatThaiDishTitle(dishParts.title) + '</span>' +
          '<span class="done-dish-sub">' + subQtyHTML + '</span>' +
        '</div>' +
        (isItemFinished
          ? '<span class="done-status-badge">เสร็จ</span>'
          : '<span class="cooking-status-badge">กำลังทำอยู่</span>') +
      '</div>';
  }

  card.innerHTML =
    '<div class="order-card-header">' +
      '<div class="header-left-group">' +
        '<div class="customer-tag">' + escapeHtml(customerGroup.customerName) + '</div>' +
        statusPillHTML +
      '</div>' +
      '<div class="header-right-group">' +
        '<div class="time-tag">' + escapeHtml(customerGroup.latestTimeLabel) + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="done-dish-list">' + dishesHTML + '</div>';

  return card;
}

function buildCustomerBillingGroups(ordersForDate) {
  var groupMap = {};
  var orderedGroups = [];

  for (var i = 0; i < ordersForDate.length; i++) {
    var ord = ordersForDate[i];
    if (!ord) continue;

    var rawName = (ord.customer || "ไม่ระบุโต๊ะ").trim();
    var groupKey = ord.isPaperBill ? ("paper_" + ord._key) : rawName.toLowerCase();

    if (!groupMap[groupKey]) {
      groupMap[groupKey] = {
        custKey: groupKey,
        customerName: rawName,
        isPaperBill: Boolean(ord.isPaperBill),
        latestTimeLabel: ord._timeLabel || "",
        orders: [],
        doneOrderKeys: [],
        allItems: [],
        doneCount: 0,
        pendingCount: 0,
        totalCount: 0,
        totalDishesQty: 0
      };
      orderedGroups.push(groupMap[groupKey]);
    }

    var grp = groupMap[groupKey];
    grp.orders.push(ord);
    if (ord.status === "done") {
      grp.doneOrderKeys.push(ord._key);
    }

    var items = Array.isArray(ord.items) ? ord.items : [];
    for (var j = 0; j < items.length; j++) {
      var isDoneItem = Boolean(items[j].done) || ord.status === "done";
      var itemQty = Number(items[j].qty) || 1;
      grp.allItems.push({
        orderKey: ord._key,
        itemIndex: j,
        item: items[j],
        orderStatus: ord.status
      });
      grp.totalCount += 1;
      grp.totalDishesQty += itemQty;
      if (isDoneItem) {
        grp.doneCount += 1;
      } else {
        grp.pendingCount += 1;
      }
    }
  }

  return orderedGroups;
}

function renderOrders() {
  var savedScrollY = window.scrollY || window.pageYOffset || 0;

  var todayKey = getTodayDateKey();
  var activeTodayList = [];
  var ordersByDateMap = {};
  var allDateKeys = [];

  for (var i = 0; i < allOrders.length; i++) {
    var ord = allOrders[i];
    var dk = ord._dateKey || todayKey;
    if (!ordersByDateMap[dk]) {
      ordersByDateMap[dk] = [];
      allDateKeys.push(dk);
    }
    ordersByDateMap[dk].push(ord);

    if (dk === todayKey && ord.status !== "done") {
      activeTodayList.push(ord);
    }
  }

  var totalActiveUnits = 0;
  for (var aIdx = 0; aIdx < activeTodayList.length; aIdx++) {
    var aOrd = activeTodayList[aIdx];
    if (aOrd.isPaperBill) {
      totalActiveUnits += 1;
      continue;
    }
    var aItems = Array.isArray(aOrd.items) ? aOrd.items : [];
    var hasPendingDish = false;
    for (var dIdx = 0; dIdx < aItems.length; dIdx++) {
      if (!Boolean(aItems[dIdx].done)) {
        totalActiveUnits += Number(aItems[dIdx].qty) || 1;
        hasPendingDish = true;
      }
    }
    if (!hasPendingDish && aItems.length === 0) {
      totalActiveUnits += 1;
    }
  }

  var countActiveEl = document.getElementById("countActive");
  if (countActiveEl) {
    countActiveEl.innerText = totalActiveUnits;
    countActiveEl.classList.toggle("is-hidden", totalActiveUnits <= 0);
  }
  updateClearDoneButtonState();

  var customerPaletteMap = getCustomerPaletteMapForToday(ordersByDateMap[todayKey] || []);

  var pagerEls = ensureIgPagerStructure();
  if (!pagerEls || !pagerEls.activePage || !pagerEls.billingPage) return;

  var activePageEl = pagerEls.activePage;
  var billingPageEl = pagerEls.billingPage;

  if (unreadCardObserver) unreadCardObserver.disconnect();
  activePageEl.innerHTML = "";
  activePageEl.classList.remove("is-active-split-grid", "is-single-zone-grid");

  var enabledZoneCount = (showNoodleZone ? 1 : 0) + (showRiceZone ? 1 : 0);
  activePageEl.classList.add("is-active-split-grid");
  if (enabledZoneCount <= 1) {
    activePageEl.classList.add("is-single-zone-grid");
  }

  var fifoActiveList = activeTodayList.slice().sort(function(a, b) {
    return (a.createdAt || 0) - (b.createdAt || 0);
  });

  var rawRiceEntries = [];
  var rawNoodleEntries = [];

  for (var k = 0; k < fifoActiveList.length; k++) {
    var actOrd = fifoActiveList[k];
    if (actOrd.isPaperBill) {
      var paperZone = actOrd.zone === "noodle" ? "noodle" : "rice";
      var paperEntryObj = {
        order: actOrd,
        item: null,
        itemIndex: -1,
        isPaperBill: true
      };
      if (paperZone === "noodle") {
        rawNoodleEntries.push(paperEntryObj);
      } else {
        rawRiceEntries.push(paperEntryObj);
      }
      continue;
    }
    var items = Array.isArray(actOrd.items) ? actOrd.items : [];
    for (var m = 0; m < items.length; m++) {
      if (Boolean(items[m].done)) continue;

      var cat = detectDishCategory(items[m]);
      var entryObj = {
        order: actOrd,
        item: items[m],
        itemIndex: m,
        isPaperBill: false
      };
      if (cat === "noodle") {
        rawNoodleEntries.push(entryObj);
      } else {
        rawRiceEntries.push(entryObj);
      }
    }
  }

  if (showNoodleZone) {
    activePageEl.appendChild(createKdsZonePanel("noodle", "ก๋วยเตี๋ยว", rawNoodleEntries, null, customerPaletteMap));
  }

  if (showRiceZone) {
    var riceBatchMap = computeTopBatchableRiceKeys(rawRiceEntries);
    activePageEl.appendChild(createKdsZonePanel("rice", "ข้าว", rawRiceEntries, riceBatchMap, customerPaletteMap));
  }

  billingPageEl.innerHTML = "";
  allDateKeys.sort(function(a, b) {
    return b.localeCompare(a);
  });

  var hasAnyGroups = false;
  for (var g = 0; g < allDateKeys.length; g++) {
    var groupDateKey = allDateKeys[g];
    var dayOrders = ordersByDateMap[groupDateKey] || [];
    var dayPaletteMap = getCustomerPaletteMapForToday(dayOrders);
    var customerGroupsForDay = buildCustomerBillingGroups(dayOrders);
    if (customerGroupsForDay.length === 0) continue;

    hasAnyGroups = true;
    var isTodayGroup = groupDateKey === todayKey;
    var isExpanded = isTodayGroup ? true : Boolean(expandedPastDates[groupDateKey]);

    var totalDishesForDay = 0;
    for (var cIdx = 0; cIdx < customerGroupsForDay.length; cIdx++) {
      totalDishesForDay += customerGroupsForDay[cIdx].totalDishesQty;
    }

    var headerEl = document.createElement("div");
    headerEl.className = "date-group-header" + (isTodayGroup ? " is-today-group" : "");
    if (!isTodayGroup) {
      headerEl.onclick = (function(targetDate) {
        return function() { togglePastDateGroup(targetDate); };
      })(groupDateKey);
    }

    var arrowText = isTodayGroup ? "" : (isExpanded ? "▲ ซ่อน" : "▼ แตะดูรายการ");
    headerEl.innerHTML =
      '<div class="date-group-center-wrap">' +
        '<span>' + escapeHtml(formatThaiDateHeading(groupDateKey)) + '</span>' +
        '<span class="date-group-count">' + customerGroupsForDay.length + ' คน · รวม ' + totalDishesForDay + ' จาน</span>' +
      '</div>' +
      (arrowText ? '<div class="date-group-toggle-hint">' + arrowText + '</div>' : '');

    billingPageEl.appendChild(headerEl);

    if (isExpanded) {
      for (var n = 0; n < customerGroupsForDay.length; n++) {
        var grpObj = customerGroupsForDay[n];
        var pal = dayPaletteMap[grpObj.custKey] || CUSTOMER_GROUP_PALETTES[n % CUSTOMER_GROUP_PALETTES.length];
        billingPageEl.appendChild(createCustomerSummaryBillCard(grpObj, pal));
      }
    }
  }

  if (!hasAnyGroups) {
    billingPageEl.innerHTML =
      '<div class="empty-state">' +
        '<div class="empty-icon">✨</div>' +
        '<div>ยังไม่มีรายการสั่งอาหารจ้า</div>' +
      '</div>';
  }

  if (!isPagerDragging) {
    resetPagerPagesInstant(currentFilter);
  }

  if (savedScrollY > 0) {
    window.scrollTo(0, savedScrollY);
  }
}

initSettingsUI();
fetchOrdersFromFirebase();
setInterval(function() {
  syncForegroundStateToServiceWorker();
  if (!document.hidden) {
    fetchOrdersFromFirebase();
  }
}, 3000);

document.addEventListener("contextmenu", function(ev) {
  if (ev && ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) {
    return;
  }
  ev.preventDefault();
}, { passive: false });