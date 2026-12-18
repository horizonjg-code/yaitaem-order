function buildVersionCodeFromDate(d) {
  var dateObj = d instanceof Date ? d : new Date();
  var m = (dateObj.getMonth() + 1).toString().padStart(2, "0");
  var day = dateObj.getDate().toString().padStart(2, "0");
  var hh = dateObj.getHours().toString().padStart(2, "0");
  var mm = dateObj.getMinutes().toString().padStart(2, "0");
  var checkChar = String.fromCharCode(65 + ((dateObj.getHours() + dateObj.getMinutes()) % 26));
  return "YT-" + m + day + "-" + hh + mm + "-" + checkChar;
}

var APP_VERSION = buildVersionCodeFromDate(new Date(2026, 11, 17, 17, 24, 0));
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
var SAME_CUSTOMER_GROUP_MAX_GAP_MS = 2 * 60 * 1000;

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
  // ก๋วยเตี๋ยวและน้ำซุป
  "ก๋วยเตี๋ยวต้มยำน้ำข้น",
  "ก๋วยเตี๋ยวต้มยำน้ำใส",
  "บะหมี่แห้งหมูกรอบ",
  "ต้มยำน้ำข้น",
  "ต้มยำน้ำใส",
  "บะหมี่เหลือง",
  "เส้นหมี่ขาว",
  "บะหมี่หยก",
  "เส้นบะหมี่",
  "ต้มเลือดหมู",
  "เส้นใหญ่",
  "เส้นเล็ก",
  "เส้นหมี่",
  "วุ้นเส้น",
  "เกาเหลา",
  "เย็นตาโฟ",
  "น้ำข้น",
  "น้ำใส",
  "น้ำตก",
  "ต้มยำ",
  "มาม่า",
  "เกี๊ยว",
  "แยกน้ำ",
  "ก๋วยเตี๋ยว",
  // ชื่ออาหารหลัก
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
  "ผัดไทย",
  "ราดหน้า",
  "กะเพรา",
  "พริกแกง",
  "พริกเผา",
  "กระเทียม",
  "สุกี้",
  "คะน้า",
  // เนื้อสัตว์และวัตถุดิบ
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
  // รสชาติและรายละเอียดเพิ่มเติม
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
  "ราดข้าว"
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

  var parts = text.split(/(\s+)/);
  var htmlPieces = [];

  for (var i = 0; i < parts.length; i++) {
    var token = parts[i];
    if (!token) continue;

    if (/^\s+$/.test(token)) {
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
    htmlPieces.push(builtToken.join("<wbr>"));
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

    if (scrollTop <= 2 && dy > 6) {
      if (ev.cancelable) {
        ev.preventDefault();
      }
      isPullingRefresh = true;
      cancelCompleteDishHold(false);
      cancelRevertDishHold(false);
      showBottomDockNow();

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
document