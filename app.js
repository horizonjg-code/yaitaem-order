// ค่าที่บันทึกใช้งานจริงบนหน้าหลัก
var adminConfig = {
  shopClosed: false,
  closedReason: DEFAULT_CLOSED_REASON,
  autoScheduleEnabled: false,
  openTime: "08:00",
  closeTime: "16:00",
  hideCustomerInput: true,
  telegramEnabled: true,
  appTheme: "green",
  showMenuImages: true,
  password: "admin",
  patternCode: "123568",
  disabledMenus: {},
  disabledDishVariants: {},
  disabledIngredients: {},
  kaicheekOverride: null,
  updatedAt: 0
};

var draftAdminState = {
  shopClosed: false,
  autoScheduleEnabled: false,
  hideCustomerInput: true,
  telegramEnabled: true,
  appTheme: "green",
  showMenuImages: true,
  kaicheekOverride: null
};

var selectedTable = "";
var customCustomerName = "";
var qrLockedTable = ""; // เก็บชื่อโต๊ะจาก QR เช่น "โต๊ะ 1"
var qrScanMode = ""; // "table" | ""
var isCartFocusMode = false;
var currentCategory = "all";
var selectedMenuObj = null;
var lastClosedMenuName = "";
var editingCartIndex = -1;
var returnToCartAfterEdit = false;
var currentQty = 1;
var cartItems = [];
var orderedItems = [];
var modalCallback = null;
var isFlushingQueue = false;
var queueRetryTimer = null;
var isSubmittingOrder = false;
var currentPreviewImgUrl = "";
var adminSyncTimer = null;
var isSendingTestOrders = false;

var QUEUE_LOCK_KEY = "yaitaem_queue_flush_lock_v1";
var QUEUE_LOCK_TTL_MS = 35000;
var TAB_INSTANCE_ID = "tab_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 7);

var storeSoundEnabled = true;
var userMutedStoreSound = false;
var hasPlayedWelcomeSound = false;
var hasDismissedWelcomeOverlay = false;
var isUnlockInProgress = false;
var sharedAudioCtx = null;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ==================== ระบบเสียงต้อนรับและปลุก/คืนสภาพระบบเสียง ====================
function getOrCreateStoreAudioCtx() {
  if (!sharedAudioCtx) {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
  }
  return sharedAudioCtx;
}

function recreateStoreAudioCtx() {
  try {
    if (sharedAudioCtx && typeof sharedAudioCtx.close === 'function') {
      sharedAudioCtx.close().catch(function() {});
    }
  } catch (e) {}
  sharedAudioCtx = null;
  return getOrCreateStoreAudioCtx();
}

function ensureStoreAudioContextAwake(callback) {
  try {
    var ctx = getOrCreateStoreAudioCtx();
    if (!ctx) {
      if (typeof callback === 'function') callback(null);
      return;
    }
    if (ctx.state === 'running') {
      if (typeof callback === 'function') callback(ctx);
      return;
    }
    if (typeof ctx.resume === 'function') {
      var settled = false;
      var fallbackTimer = setTimeout(function() {
        if (settled) return;
        settled = true;
        if (typeof callback === 'function') callback(ctx);
      }, 220);

      ctx.resume().then(function() {
        if (settled) return;
        settled = true;
        clearTimeout(fallbackTimer);
        if (typeof callback === 'function') callback(ctx);
      }).catch(function() {
        if (settled) return;
        settled = true;
        clearTimeout(fallbackTimer);
        if (typeof callback === 'function') callback(ctx);
      });
    } else if (typeof callback === 'function') {
      callback(ctx);
    }
  } catch (e) {
    if (typeof callback === 'function') callback(null);
  }
}

function scheduleStoreWelcomeChime(ctx) {
  if (!ctx || !storeSoundEnabled || userMutedStoreSound) return;
  var now = ctx.currentTime + 0.025;

  var masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(1.05, now);

  if (typeof ctx.createDynamicsCompressor === 'function') {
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
    { freq: 698.46, time: 0.00, dur: 0.40, vol: 0.42 },
    { freq: 880.00, time: 0.14, dur: 0.46, vol: 0.46 },
    { freq: 1046.50, time: 0.28, dur: 0.85, vol: 0.50 }
  ];

  for (var i = 0; i < notes.length; i++) {
    var n = notes[i];

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(n.freq, now + n.time);

    gain.gain.setValueAtTime(0.0001, now + n.time);
    gain.gain.exponentialRampToValueAtTime(n.vol, now + n.time + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.time + n.dur);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now + n.time);
    osc.stop(now + n.time + n.dur + 0.02);

    var shimmerOsc = ctx.createOscillator();
    var shimmerGain = ctx.createGain();
    shimmerOsc.type = 'sine';
    shimmerOsc.frequency.setValueAtTime(n.freq * 2, now + n.time);

    shimmerGain.gain.setValueAtTime(0.0001, now + n.time);
    shimmerGain.gain.exponentialRampToValueAtTime(n.vol * 0.16, now + n.time + 0.015);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + n.time + (n.dur * 0.55));

    shimmerOsc.connect(shimmerGain);
    shimmerGain.connect(masterGain);
    shimmerOsc.start(now + n.time);
    shimmerOsc.stop(now + n.time + (n.dur * 0.6));
  }
}

function updateStoreSoundUI() {
  var btn = document.getElementById('soundToggleBtn');
  if (!btn) return;
  btn.classList.toggle('is-sound-on', Boolean(storeSoundEnabled));
  btn.classList.toggle('is-sound-off', !storeSoundEnabled);
  btn.setAttribute('title', storeSoundEnabled ? 'เปิดเสียงอยู่ (แตะเพื่อปิดเสียง)' : 'ปิดเสียงอยู่ (แตะเพื่อเปิดเสียง)');
  btn.setAttribute('aria-label', storeSoundEnabled ? 'เปิดเสียงอยู่ แตะเพื่อปิดเสียง' : 'ปิดเสียงอยู่ แตะเพื่อเปิดเสียง');
}

function unlockStoreAudioCore(playWelcome, requireRunningState) {
  var playedInThisCall = false;

  function confirmUnlockedAndPlay(ctx) {
    storeSoundEnabled = true;
    userMutedStoreSound = false;
    updateStoreSoundUI();

    if (playedInThisCall || !playWelcome) return;
    playedInThisCall = true;
    hasPlayedWelcomeSound = true;
    scheduleStoreWelcomeChime(ctx);
  }

  try {
    var ctx = getOrCreateStoreAudioCtx();
    if (!ctx) {
      if (!requireRunningState) {
        storeSoundEnabled = true;
        userMutedStoreSound = false;
        updateStoreSoundUI();
      }
      return;
    }

    if (ctx.state === 'running') {
      confirmUnlockedAndPlay(ctx);
    } else if (typeof ctx.resume === 'function') {
      ctx.resume().then(function() {
        if (ctx.state === 'running' || !requireRunningState) {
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
}

function playYayTaemWelcomeChime(forcePlay) {
  if (!storeSoundEnabled || userMutedStoreSound) return;
  if (hasPlayedWelcomeSound && !forcePlay) return;
  ensureStoreAudioContextAwake(function(ctx) {
    if (!ctx) return;
    if (ctx.state === 'running') {
      hasPlayedWelcomeSound = true;
      scheduleStoreWelcomeChime(ctx);
    }
  });
}

function playOrderSentChime() {
  if (!storeSoundEnabled) return;
  ensureStoreAudioContextAwake(function(ctx) {
    if (!ctx) return;
    var now = ctx.currentTime + 0.01;
    var tones = [
      { freq: 587.33, start: 0.00, dur: 0.14, vol: 0.18 },
      { freq: 880.00, start: 0.11, dur: 0.32, vol: 0.20 }
    ];
    for (var d = 0; d < tones.length; d++) {
      var dt = tones[d];
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(dt.freq, now + dt.start);
      gain.gain.setValueAtTime(0.0001, now + dt.start);
      gain.gain.exponentialRampToValueAtTime(dt.vol, now + dt.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dt.start + dt.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + dt.start);
      osc.stop(now + dt.start + dt.dur + 0.02);
    }
  });
}

function toggleStoreSound() {
  if (!storeSoundEnabled) {
    storeSoundEnabled = true;
    userMutedStoreSound = false;
    isUnlockInProgress = false;
    recreateStoreAudioCtx();
    updateStoreSoundUI();

    ensureStoreAudioContextAwake(function(ctx) {
      if (!ctx) return;
      var now = ctx.currentTime + 0.02;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880.00, now + 0.12);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  } else {
    storeSoundEnabled = false;
    userMutedStoreSound = true;
    isUnlockInProgress = false;
    updateStoreSoundUI();
  }
}

function hideWelcomeTapOverlay() {
  hasDismissedWelcomeOverlay = true;
  var overlay = document.getElementById('welcomeTapOverlay');
  if (!overlay) return;
  overlay.classList.add('is-closing');
  setTimeout(function() {
    overlay.classList.add('is-hidden');
  }, 350);
}

function setupWelcomeTapOverlay() {
  var overlay = document.getElementById('welcomeTapOverlay');
  if (!overlay) return;
  if (hasDismissedWelcomeOverlay) {
    overlay.classList.add('is-hidden');
    return;
  }
  overlay.classList.remove('is-hidden', 'is-closing');

  var overlayTriggered = false;
  function handleOverlayStart(ev) {
    if (ev && typeof ev.preventDefault === 'function') {
      ev.preventDefault();
    }
    if (ev && typeof ev.stopPropagation === 'function') {
      ev.stopPropagation();
    }
    if (overlayTriggered) return;
    overlayTriggered = true;

    hideWelcomeTapOverlay();

    if (!userMutedStoreSound && !hasPlayedWelcomeSound) {
      unlockStoreAudioCore(true, false);
      setTimeout(function() {
        if (!userMutedStoreSound && !hasPlayedWelcomeSound) {
          unlockStoreAudioCore(true, false);
        }
      }, 220);
    }
  }

  overlay.addEventListener('touchend', handleOverlayStart, { passive: false });
  overlay.addEventListener('click', handleOverlayStart);
}

function removeStoreGestureListeners() {
  document.removeEventListener('touchstart', handleStoreScreenGesture);
  document.removeEventListener('touchmove', handleStoreScreenGesture);
  document.removeEventListener('touchend', handleStoreScreenGesture);
  document.removeEventListener('pointerdown', handleStoreScreenGesture);
  document.removeEventListener('pointerup', handleStoreScreenGesture);
  document.removeEventListener('wheel', handleStoreScreenGesture);
  document.removeEventListener('click', handleStoreScreenGesture);
}

function handleStoreScreenGesture(ev) {
  if (!hasDismissedWelcomeOverlay) return;
  if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
    removeStoreGestureListeners();
    return;
  }
  if (userMutedStoreSound || isUnlockInProgress) return;
  if (ev && ev.target && ev.target.closest && ev.target.closest('#soundToggleBtn')) {
    return;
  }
  isUnlockInProgress = true;
  unlockStoreAudioCore(false, true);
  setTimeout(function() {
    isUnlockInProgress = false;
    if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
      removeStoreGestureListeners();
    }
  }, 250);
}

document.addEventListener('touchstart', handleStoreScreenGesture, { passive: true });
document.addEventListener('touchmove', handleStoreScreenGesture, { passive: true });
document.addEventListener('touchend', handleStoreScreenGesture, { passive: true });
document.addEventListener('pointerdown', handleStoreScreenGesture, { passive: true });
document.addEventListener('pointerup', handleStoreScreenGesture, { passive: true });
document.addEventListener('wheel', handleStoreScreenGesture, { passive: true });
document.addEventListener('click', handleStoreScreenGesture);

// ==================== จัดการสถานะปุ่มบันทึกการตั้งค่า ====================
function setAdminSaveButtonDirty(isDirty) {
  var saveBtn = document.getElementById('btnSaveAdminSettings');
  if (!saveBtn) return;
  saveBtn.disabled = !isDirty;
  saveBtn.innerText = isDirty ? "บันทึกการตั้งค่า" : "บันทึกแล้ว";
}

function markAdminSettingsDirty() {
  setAdminSaveButtonDirty(true);
}

// ==================== Pull-to-Refresh ดึงจากขอบบนหน้าจอ ====================
var gestureStartY = 0;
var gestureTracking = false;
var ptrTopAnchorY = null;
var isPullingRefresh = false;
var pullReadyToTrigger = false;
var isPtrRefreshingNow = false;
var ptrSafetyTimer = null;
var lastStretchStep = 0;
var PTR_TRIGGER_PULL_PX = 66;

var hasScrolledDownOnce = false;
var allowUnlockDockOnScroll = false;
var lastDockScrollY = 0;
var dockScrollAccum = 0;
var isDockHiddenState = true;
var dockIdleHideTimer = null;
var cachedDockEl = null;
var DOCK_IDLE_HIDE_DELAY_MS = 2750;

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

function playElasticStretchTick(stepLevel) {
  if (!storeSoundEnabled) return;
  ensureStoreAudioContextAwake(function(ctx) {
    if (!ctx) return;
    var now = ctx.currentTime + 0.002;
    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.12, now);
    masterGain.connect(ctx.destination);

    var baseFreq = 280 + (stepLevel * 85);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + 0.048);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.32, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  });
}

function playRefreshChimeTone() {
  if (!storeSoundEnabled) return;
  ensureStoreAudioContextAwake(function(ctx) {
    if (!ctx) return;
    var now = ctx.currentTime + 0.005;
    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.18, now);
    masterGain.connect(ctx.destination);

    var notes = [
      { freq: 523.25, start: 0.00, dur: 0.10, vol: 0.36 },
      { freq: 783.99, start: 0.07, dur: 0.18, vol: 0.42 }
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
  });
}

function triggerPullRefreshAction() {
  try {
    persistCart();
    saveCustomerState();
    persistAllHistory();
    saveAdminConfigToStorage();

    playRefreshChimeTone();
    syncAdminConfigFromServer();
    flushPendingOrders();
    applyShopClosedUI();
    renderMenuGrid();
    renderCart();
  } catch (e) {}
}

function setupPullToRefresh() {
  var slotEl = document.getElementById("pullRefreshSlot");
  var circleEl = document.getElementById("pullRefreshCircle");
  var svgEl = document.getElementById("pullRefreshSpinner");

  document.addEventListener("touchstart", function(ev) {
    if (document.body.classList.contains("modal-open")) return;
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

    var curY = ev.touches[0].clientY;
    var scrollTop = window.scrollY || window.pageYOffset || 0;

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
      if (!hasScrolledDownOnce) {
        applyDockVisibility(true);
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

      triggerPullRefreshAction();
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

// ==================== แถบลอยด้านล่าง ====================
function applyDockVisibility(shouldHide) {
  if (!cachedDockEl) {
    cachedDockEl = document.getElementById("floatingCartDock");
  }
  if (!cachedDockEl) return;

  if (!hasScrolledDownOnce) {
    shouldHide = true;
  }

  if (isDockHiddenState !== shouldHide) {
    isDockHiddenState = shouldHide;
    cachedDockEl.classList.toggle("is-dock-hidden", shouldHide);
  }
}

function scheduleDockIdleAutoHide() {
  if (dockIdleHideTimer) {
    clearTimeout(dockIdleHideTimer);
  }
  if (!hasScrolledDownOnce) return;
  dockIdleHideTimer = setTimeout(function() {
    dockIdleHideTimer = null;
    if (document.body.classList.contains("modal-open")) return;
    applyDockVisibility(true);
  }, DOCK_IDLE_HIDE_DELAY_MS);
}

function showBottomDockNow() {
  if (!hasScrolledDownOnce) {
    applyDockVisibility(true);
    return;
  }
  dockScrollAccum = 0;
  applyDockVisibility(false);
  scheduleDockIdleAutoHide();
}

function setupDockAutoHideOnScroll() {
  cachedDockEl = document.getElementById("floatingCartDock");
  hasScrolledDownOnce = false;
  allowUnlockDockOnScroll = false;
  dockScrollAccum = 0;
  lastDockScrollY = Math.max(0, window.scrollY || window.pageYOffset || 0);
  applyDockVisibility(true);

  var touchStartYForDock = null;

  document.addEventListener("touchstart", function(ev) {
    if (ev && ev.touches && ev.touches.length === 1) {
      touchStartYForDock = ev.touches[0].clientY;
    }
  }, { passive: true });

  document.addEventListener("touchmove", function(ev) {
    if (!hasScrolledDownOnce && !isPullingRefresh && touchStartYForDock !== null && ev && ev.touches && ev.touches.length === 1) {
      var movedUpToScrollDown = touchStartYForDock - ev.touches[0].clientY;
      if (movedUpToScrollDown > 12) {
        allowUnlockDockOnScroll = true;
      }
    }
  }, { passive: true });

  window.addEventListener("wheel", function(ev) {
    if (!hasScrolledDownOnce && ev && ev.deltaY > 6) {
      allowUnlockDockOnScroll = true;
    }
  }, { passive: true });

  window.addEventListener("scroll", function() {
    var curY = Math.max(0, window.scrollY || window.pageYOffset || 0);
    var deltaY = curY - lastDockScrollY;
    lastDockScrollY = curY;

    if (!hasScrolledDownOnce) {
      if (allowUnlockDockOnScroll && !isPullingRefresh && (curY > 8 || deltaY > 4)) {
        hasScrolledDownOnce = true;
        allowUnlockDockOnScroll = false;
        dockScrollAccum = 0;
        applyDockVisibility(false);
        scheduleDockIdleAutoHide();
      } else {
        applyDockVisibility(true);
      }
      return;
    }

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

// ==================== โหมดโฟกัสเฉพาะหน้าตะกร้า ====================
function openCartFocusView() {
  if (selectedMenuObj) {
    deselectMenuToInitial(false, false);
  }
  isCartFocusMode = true;
  document.body.classList.remove("customizing-menu");
  document.body.classList.add("cart-focus-mode");
  var focusBar = document.getElementById("cartFocusBar");
  if (focusBar) focusBar.style.display = "flex";
  updateCustomerSectionVisibility();
  renderCart();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function exitCartFocusView() {
  isCartFocusMode = false;
  document.body.classList.remove("cart-focus-mode");
  var focusBar = document.getElementById("cartFocusBar");
  if (focusBar) focusBar.style.display = "none";
  var cartBox = document.getElementById("cartBox");
  if (cartBox) cartBox.style.display = "none";
  updateCustomerSectionVisibility();
  renderMenuGrid();
  renderCart();
  showBottomDockNow();
  window.scrollTo({ top: 0, behavior: "auto" });
}

// ==================== ฟังก์ชันคำนวณหน่วยภาชนะ ====================
function getItemUnitWord(item) {
  if (!item) return "รายการ";
  var opts = item.options || {};
  var menuId = opts.menuId || "";
  var cat = item.cat || "";
  var orderType = opts.orderType || ((item.menuLabel || item.menu || "").indexOf("กลับบ้าน") !== -1 ? "กลับบ้าน" : "ทานที่ร้าน");
  var packType = opts.packType || "";

  if (orderType === "กลับบ้าน") {
    if (packType === "สั่งเป็นกับข้าว") return "ถุง";
    if (menuId === "radna" || menuId === "rice" || menuId === "khaotom") return "ถุง";
    if (cat === "noodle") return "ถุง";
    return "กล่อง";
  }

  if (item.unitWord) return item.unitWord;

  if ((cat === "noodle" && menuId !== "rice") || menuId === "khaotom") {
    return "ชาม";
  }
  return "จาน";
}

function getMenuFormUnitWord(menuObj) {
  if (!menuObj) return "รายการ";
  var orderTypeEl = document.querySelector('input[name="orderType"]:checked');
  var orderType = orderTypeEl ? orderTypeEl.value : "";
  var packEl = document.querySelector('input[name="takeawayPack"]:checked');
  var packType = packEl ? packEl.value : "";

  if (orderType === "กลับบ้าน") {
    if (packType === "สั่งเป็นกับข้าว") return "ถุง";
    if (menuObj.id === "radna" || menuObj.id === "rice" || menuObj.id === "khaotom") return "ถุง";
    if (menuObj.cat === "noodle") return "ถุง";
    return "กล่อง";
  }
  if (orderType === "ทานที่ร้าน") {
    if ((menuObj.cat === "noodle" && menuObj.id !== "rice") || menuObj.id === "khaotom") return "ชาม";
    return "จาน";
  }
  return ((menuObj.cat === "noodle" && menuObj.id !== "rice") || menuObj.id === "khaotom") ? "ชาม" : "จาน";
}

function updateFormQtyUnitLabel() {
  var labelEl = document.getElementById('formQtyUnitLabel');
  if (!labelEl) return;
  labelEl.innerText = "จำนวน";
}

// ==================== แจ้งเตือนภายในหน้า ====================
function showInlineNotice(elementId, message, scrollTargetId) {
  hideAllInlineNotices();
  var el = document.getElementById(elementId);
  if (el) {
    el.innerText = message;
    el.style.display = "block";
  }
  if (scrollTargetId) {
    scrollElementToCenter(scrollTargetId);
  }
}

function hideInlineNotice(elementId) {
  var el = document.getElementById(elementId);
  if (el) {
    el.style.display = "none";
    el.innerText = "";
  }
}

function hideAllInlineNotices() {
  var ids = [
    "customerInlineNotice",
    "menuBrowserNotice",
    "ingredientInlineNotice",
    "noodleInlineNotice",
    "orderTypeInlineNotice",
    "takeawayPackInlineNotice",
    "sizeInlineNotice",
    "noteInlineNotice",
    "cartInlineNotice"
  ];
  for (var i = 0; i < ids.length; i++) {
    hideInlineNotice(ids[i]);
  }
}

function scrollElementToCenter(targetId) {
  var target = document.getElementById(targetId);
  if (!target) return;
  setTimeout(function() {
    var rect = target.getBoundingClientRect();
    var viewportH = window.innerHeight || document.documentElement.clientHeight;
    var targetTop = rect.top + window.pageYOffset - Math.max(24, (viewportH - rect.height) / 2);
    window.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth'
    });
  }, 45);
}

// ==================== เวลาไทย (Asia/Bangkok) ====================
function getBangkokDateInfo() {
  try {
    var now = new Date();
    var parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short"
    }).formatToParts(now);

    var y = "", m = "", d = "", wd = "";
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === "year") y = parts[i].value;
      if (parts[i].type === "month") m = parts[i].value;
      if (parts[i].type === "day") d = parts[i].value;
      if (parts[i].type === "weekday") wd = parts[i].value;
    }
    var dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    if (y && m && d && typeof dowMap[wd] === "number") {
      return { dateKey: y + "-" + m + "-" + d, dow: dowMap[wd] };
    }
  } catch (e) {}

  var fallback = new Date();
  return {
    dateKey: fallback.getFullYear() + "-" +
      (fallback.getMonth() + 1).toString().padStart(2, "0") + "-" +
      fallback.getDate().toString().padStart(2, "0"),
    dow: fallback.getDay()
  };
}

function getTodayDateKey() {
  return getBangkokDateInfo().dateKey;
}

function isKaicheekActiveToday() {
  var kaicheekMenu = null;
  for (var i = 0; i < MENU_LIST.length; i++) {
    if (MENU_LIST[i].id === "noodle-kaicheek") {
      kaicheekMenu = MENU_LIST[i];
      break;
    }
  }
  if (!kaicheekMenu) return false;

  if (adminConfig.kaicheekOverride === true) return true;
  if (adminConfig.kaicheekOverride === false) return false;

  if (Array.isArray(kaicheekMenu.allowedDays) && kaicheekMenu.allowedDays.length > 0) {
    var todayDow = getBangkokDateInfo().dow;
    return kaicheekMenu.allowedDays.indexOf(todayDow) !== -1;
  }
  return true;
}

function isDishVariantDisabled(menuId, ingId) {
  var map = adminConfig.disabledDishVariants || {};
  return Boolean(map[menuId + ":" + ingId]);
}

function isIngredientBlockedByKaicheek(ing) {
  if (!ing) return false;
  return Boolean(ing.hideWhenKaicheekActive && isKaicheekActiveToday());
}

function isIngredientOutOfStockForMenu(menuId, ing) {
  if (!ing) return false;
  if (isIngredientBlockedByKaicheek(ing)) {
    return true;
  }

  var disabledIngs = adminConfig.disabledIngredients || {};

  if (isDishVariantDisabled(menuId, ing.id)) {
    return true;
  }

  if (disabledIngs[ing.id]) {
    return true;
  }
  if (Array.isArray(ing.includes) && ing.includes.length > 0) {
    for (var i = 0; i < ing.includes.length; i++) {
      var incId = ing.includes[i];
      if (ing.id === "ruammit" && incId === "tab") continue;
      if (disabledIngs[incId] || isDishVariantDisabled(menuId, incId)) {
        return true;
      }
    }
  }
  if (ing.requires && (disabledIngs[ing.requires] || isDishVariantDisabled(menuId, ing.requires))) {
    return true;
  }
  return false;
}

function hasAnyAvailableIngredientForMenu(menuObj, disabledIngMap, disabledVariantMap) {
  if (!menuObj) return false;
  var map = disabledIngMap || adminConfig.disabledIngredients || {};
  var vMap = disabledVariantMap || adminConfig.disabledDishVariants || {};

  for (var m = 0; m < MASTER_INGREDIENTS.length; m++) {
    var master = MASTER_INGREDIENTS[m];
    if (Array.isArray(master.menuIds) && master.menuIds.indexOf(menuObj.id) !== -1 && Array.isArray(master.ingIds)) {
      for (var idIdx = 0; idIdx < master.ingIds.length; idIdx++) {
        if (map[master.ingIds[idIdx]]) return false;
      }
    }
  }

  var visibleIngs = getVisibleIngredients(menuObj);
  if (visibleIngs.length === 0 || menuObj.maxMix === 0 || menuObj.optionalIngredient) {
    return true;
  }

  for (var i = 0; i < visibleIngs.length; i++) {
    var ing = visibleIngs[i];
    if (ing.isExtraSide) continue;
    if (isIngredientBlockedByKaicheek(ing)) continue;
    var isOut = false;
    if (map[ing.id] || vMap[menuObj.id + ":" + ing.id]) isOut = true;
    if (Array.isArray(ing.includes)) {
      for (var k = 0; k < ing.includes.length; k++) {
        var incId = ing.includes[k];
        if (ing.id === "ruammit" && incId === "tab") continue;
        if (map[incId] || vMap[menuObj.id + ":" + incId]) isOut = true;
      }
    }
    if (ing.requires && (map[ing.requires] || vMap[menuObj.id + ":" + ing.requires])) isOut = true;
    if (!isOut) return true;
  }
  return false;
}

function getVisibleIngredients(menuObj) {
  if (!menuObj || !Array.isArray(menuObj.ingredients)) return [];
  return menuObj.ingredients.slice();
}

function buildAllConcreteAdminDishes() {
  var groups = [
    { title: "หมวดข้าว / ตามสั่ง", items: [] },
    { title: "หมวดก๋วยเตี๋ยว / เกาเหลา", items: [] }
  ];

  for (var i = 0; i < MENU_LIST.length; i++) {
    var m = MENU_LIST[i];
    var targetGroup = (m.cat === "rice") ? groups[0] : groups[1];
    var ings = Array.isArray(m.ingredients) ? m.ingredients : [];
    var mainIngs = ings.filter(function(x) { return !x.isExtraSide; });

    if (mainIngs.length > 0 && m.maxMix !== 0) {
      for (var j = 0; j < mainIngs.length; j++) {
        var ing = mainIngs[j];
        if (ing.singleSelect) continue;
        var label = "";
        if (ing.fullLabel) {
          label = ing.fullLabel;
        } else if (m.namePattern === "khao_garlic") {
          label = "ข้าว" + ing.label + "กระเทียม";
        } else if (m.namePattern === "suki") {
          label = "สุกี้" + ing.label;
        } else if (m.namePattern === "noodle_soup") {
          label = "ก๋วยเตี๋ยว" + ing.label + (m.soupSuffix || "");
        } else {
          label = m.name.replace(/\n/g, "") + ing.label;
        }
        targetGroup.items.push({
          key: m.id + ":" + ing.id,
          menuId: m.id,
          ingId: ing.id,
          label: label,
          isVariant: true
        });
      }
    } else {
      targetGroup.items.push({
        key: m.id,
        menuId: m.id,
        ingId: "",
        label: m.name.replace(/\n/g, ""),
        isVariant: false
      });
    }
  }
  return groups;
}

// ==================== จัดการธีมสีของหน้าหลัก ====================
var STORE_THEME_META = {
  green: { label: "เขียวยายแต้ม", bg: "#f3f7f4" },
  gray: { label: "โทนเทา", bg: "#f3f4f6" },
  pink: { label: "ชมพูพาสเทล", bg: "#fdf6f9" }
};

function applyStoreTheme(themeKey) {
  var cleanTheme = STORE_THEME_META[themeKey] ? themeKey : "green";
  document.documentElement.setAttribute("data-theme", cleanTheme);

  var metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", STORE_THEME_META[cleanTheme].bg);
  }
}

function updateAdminThemeSelectorUI(activeTheme) {
  var cleanTheme = STORE_THEME_META[activeTheme] ? activeTheme : "green";
  var btns = document.querySelectorAll("#adminThemeSelector .admin-theme-swatch");
  for (var i = 0; i < btns.length; i++) {
    var val = btns[i].getAttribute("data-theme-val");
    btns[i].classList.toggle("is-active", val === cleanTheme);
  }
  var hintEl = document.getElementById("adminThemeLabelHint");
  if (hintEl) {
    hintEl.innerText = STORE_THEME_META[cleanTheme].label;
  }
}

function selectAdminAppTheme(themeKey) {
  var cleanTheme = STORE_THEME_META[themeKey] ? themeKey : "green";
  draftAdminState.appTheme = cleanTheme;
  applyStoreTheme(cleanTheme);
  updateAdminThemeSelectorUI(cleanTheme);
  markAdminSettingsDirty();
}

// ==================== สวิตช์เปิด/ปิด แสดงรูปภาพเมนูอาหาร ====================
function applyShowMenuImagesUI(isShown) {
  document.body.classList.toggle("hide-menu-images", !Boolean(isShown));
}

function updateAdminShowImagesSwitchUI() {
  var sw = document.getElementById('adminShowImagesSwitch');
  var hint = document.getElementById('adminShowImagesHint');
  var isShown = draftAdminState.showMenuImages !== false;
  if (sw) sw.checked = isShown;
  if (hint) {
    hint.innerText = isShown
      ? "เปิดอยู่ (แสดงรูปเมนูหน้าร้านและตะกร้า)"
      : "ปิดอยู่ (ซ่อนรูปเมนูอาหาร แสดงเฉพาะชื่อเมนู)";
  }
}

function onAdminShowImagesSwitchChange(isChecked) {
  draftAdminState.showMenuImages = Boolean(isChecked);
  applyShowMenuImagesUI(draftAdminState.showMenuImages);
  updateAdminShowImagesSwitchUI();
  markAdminSettingsDirty();
}

// ==================== ตรวจสอบพารามิเตอร์ QR Code (?table=1..6) ====================
function parseQrParamsFromUrl() {
  try {
    var params = new URLSearchParams(window.location.search);
    var rawTable = (params.get("table") || params.get("t") || "").trim();

    if (rawTable) {
      qrScanMode = "table";
      if (/^\d+$/.test(rawTable)) {
        qrLockedTable = "โต๊ะ " + rawTable;
      } else {
        qrLockedTable = rawTable.slice(0, 15);
      }
      return;
    }
  } catch (e) {}
  qrScanMode = "";
  qrLockedTable = "";
}

function getBangkokNowMinutes() {
  try {
    var parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Bangkok",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date());
    var hour = 0;
    var minute = 0;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === "hour") hour = parseInt(parts[i].value, 10);
      if (parts[i].type === "minute") minute = parseInt(parts[i].value, 10);
    }
    if (!isNaN(hour) && !isNaN(minute)) {
      if (hour === 24) hour = 0;
      return (hour * 60) + minute;
    }
  } catch (e) {}
  var now = new Date();
  return (now.getHours() * 60) + now.getMinutes();
}

function isOutsideBusinessHours() {
  if (!adminConfig.autoScheduleEnabled) return false;
  var openStr = adminConfig.openTime || "08:00";
  var closeStr = adminConfig.closeTime || "16:00";

  var openParts = openStr.split(":");
  var closeParts = closeStr.split(":");
  if (openParts.length < 2 || closeParts.length < 2) return false;

  var openMins = (parseInt(openParts[0], 10) * 60) + parseInt(openParts[1], 10);
  var closeMins = (parseInt(closeParts[0], 10) * 60) + parseInt(closeParts[1], 10);
  if (isNaN(openMins) || isNaN(closeMins) || openMins === closeMins) return false;

  var nowMins = getBangkokNowMinutes();

  if (openMins < closeMins) {
    return nowMins < openMins || nowMins >= closeMins;
  } else {
    return nowMins < openMins && nowMins >= closeMins;
  }
}

function getEffectiveShopClosed() {
  if (adminConfig.shopClosed) return true;
  if (adminConfig.autoScheduleEnabled && isOutsideBusinessHours()) return true;
  return false;
}

function updateCustomerSectionVisibility() {
  var customerSec = document.getElementById('customerSection');
  var customerTitleEl = document.getElementById('customerSectionTitle');
  var tableWrap = document.getElementById('tableSelectWrap');
  var nameWrap = document.getElementById('customerNameInputWrap');
  var nameInput = document.getElementById('customerNameInput');
  var qrBadgeWrap = document.getElementById('qrTableBadgeWrap');
  var qrBadgeText = document.getElementById('qrTableBadgeText');

  if (getEffectiveShopClosed() || selectedMenuObj || isCartFocusMode) {
    if (customerSec) customerSec.style.display = 'none';
    if (qrBadgeWrap) qrBadgeWrap.style.display = 'none';
    return;
  }

  // ถ้าเข้าจากลิงก์ ?table=1..6 -> ฟิกโต๊ะตายตัวเสมอ
  if (qrScanMode === "table" && qrLockedTable) {
    if (customerSec) customerSec.style.display = 'none';
    if (qrBadgeWrap) {
      if (qrBadgeText) qrBadgeText.innerText = qrLockedTable;
      qrBadgeWrap.style.display = 'block';
    }
    return;
  }

  // ถ้าเข้าจากลิงก์หลัก -> ดูตามสวิตช์เปิด/ปิดปุ่มเลือกโต๊ะ 1-6
  if (qrBadgeWrap) qrBadgeWrap.style.display = 'none';
  if (customerSec) customerSec.style.display = 'block';

  if (adminConfig.hideCustomerInput) {
    // ปิดปุ่มเลือกโต๊ะ -> เหลือแต่ช่องพิมพ์ชื่อ (โหมดซื้อกลับบ้าน)
    if (tableWrap) tableWrap.style.display = 'none';
    if (nameWrap) nameWrap.style.display = 'flex';
    if (customerTitleEl) customerTitleEl.innerText = "ชื่อ";
    if (nameInput) nameInput.placeholder = "พิมพ์ชื่อผู้สั่ง";
  } else {
    // เปิดปุ่มเลือกโต๊ะ -> แสดงครบทั้งโต๊ะ 1-6 และช่องพิมพ์ชื่อ
    if (tableWrap) tableWrap.style.display = 'block';
    if (nameWrap) nameWrap.style.display = 'flex';
    if (customerTitleEl) customerTitleEl.innerText = "โต๊ะ / ชื่อผู้สั่ง";
    if (nameInput) nameInput.placeholder = "พิมพ์ชื่อผู้สั่ง (หรือเลือกโต๊ะด้านบน)";
  }
}

// ==================== ระบบหลังบ้าน Admin + ซิงก์เรียลไทม์ ====================
function applyAdminConfigObject(parsed, shouldRefreshUI) {
  if (!parsed || typeof parsed !== "object") return;
  var incomingUpdatedAt = Number(parsed.updatedAt) || 0;
  var currentUpdatedAt = Number(adminConfig.updatedAt) || 0;
  if (shouldRefreshUI && incomingUpdatedAt > 0 && currentUpdatedAt > 0 && incomingUpdatedAt < currentUpdatedAt) {
    return;
  }

  var prevSerialized = JSON.stringify({
    shopClosed: adminConfig.shopClosed,
    closedReason: adminConfig.closedReason,
    autoScheduleEnabled: adminConfig.autoScheduleEnabled,
    openTime: adminConfig.openTime,
    closeTime: adminConfig.closeTime,
    hideCustomerInput: adminConfig.hideCustomerInput,
    telegramEnabled: adminConfig.telegramEnabled,
    appTheme: adminConfig.appTheme,
    showMenuImages: adminConfig.showMenuImages,
    disabledMenus: adminConfig.disabledMenus,
    disabledDishVariants: adminConfig.disabledDishVariants,
    disabledIngredients: adminConfig.disabledIngredients,
    kaicheekOverride: adminConfig.kaicheekOverride
  });

  adminConfig.shopClosed = Boolean(parsed.shopClosed);
  adminConfig.closedReason = (parsed.closedReason && String(parsed.closedReason).trim()) ? String(parsed.closedReason).trim() : DEFAULT_CLOSED_REASON;
  adminConfig.autoScheduleEnabled = Boolean(parsed.autoScheduleEnabled);
  adminConfig.openTime = parsed.openTime || "08:00";
  adminConfig.closeTime = parsed.closeTime || "16:00";
  adminConfig.hideCustomerInput = (typeof parsed.hideCustomerInput === "boolean") ? parsed.hideCustomerInput : true;
  adminConfig.telegramEnabled = (typeof parsed.telegramEnabled === "boolean") ? parsed.telegramEnabled : true;
  adminConfig.appTheme = STORE_THEME_META[parsed.appTheme] ? parsed.appTheme : (adminConfig.appTheme || "green");
  adminConfig.showMenuImages = (typeof parsed.showMenuImages === "boolean") ? parsed.showMenuImages : true;
  if (parsed.password) adminConfig.password = String(parsed.password);
  if (parsed.patternCode) adminConfig.patternCode = String(parsed.patternCode);
  adminConfig.disabledMenus = parsed.disabledMenus || {};
  adminConfig.disabledDishVariants = parsed.disabledDishVariants || {};
  adminConfig.disabledIngredients = parsed.disabledIngredients || {};
  adminConfig.kaicheekOverride = (typeof parsed.kaicheekOverride === "boolean") ? parsed.kaicheekOverride : null;
  if (incomingUpdatedAt > 0) adminConfig.updatedAt = incomingUpdatedAt;

  saveAdminConfigToStorage();

  var nextSerialized = JSON.stringify({
    shopClosed: adminConfig.shopClosed,
    closedReason: adminConfig.closedReason,
    autoScheduleEnabled: adminConfig.autoScheduleEnabled,
    openTime: adminConfig.openTime,
    closeTime: adminConfig.closeTime,
    hideCustomerInput: adminConfig.hideCustomerInput,
    telegramEnabled: adminConfig.telegramEnabled,
    appTheme: adminConfig.appTheme,
    showMenuImages: adminConfig.showMenuImages,
    disabledMenus: adminConfig.disabledMenus,
    disabledDishVariants: adminConfig.disabledDishVariants,
    disabledIngredients: adminConfig.disabledIngredients,
    kaicheekOverride: adminConfig.kaicheekOverride
  });

  if (shouldRefreshUI && prevSerialized !== nextSerialized) {
    applyStoreTheme(adminConfig.appTheme);
    applyShowMenuImagesUI(adminConfig.showMenuImages !== false);
    renderMenuGrid();
    if (selectedMenuObj) {
      if (!isMenuAvailableToday(selectedMenuObj)) {
        deselectMenuToInitial(false, true);
      } else {
        renderIngredientOptions(selectedMenuObj);
        updateDynamicMenuPreview();
      }
    }
    applyShopClosedUI();
  }
}

function loadAdminConfig() {
  try {
    var raw = localStorage.getItem(ADMIN_CONFIG_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      applyAdminConfigObject(parsed, false);
    }
  } catch (e) {}
}

function saveAdminConfigToStorage() {
  try {
    localStorage.setItem(ADMIN_CONFIG_KEY, JSON.stringify(adminConfig));
  } catch (e) {}
}

function syncAdminConfigToFirebase() {
  if (typeof FIREBASE_DB_URL === "undefined" || FIREBASE_DB_URL.indexOf("http") !== 0) {
    return Promise.resolve(false);
  }
  return fetch(FIREBASE_DB_URL + "/settings.json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      shopClosed: Boolean(adminConfig.shopClosed),
      closedReason: adminConfig.closedReason || DEFAULT_CLOSED_REASON,
      autoScheduleEnabled: Boolean(adminConfig.autoScheduleEnabled),
      openTime: adminConfig.openTime || "08:00",
      closeTime: adminConfig.closeTime || "16:00",
      hideCustomerInput: Boolean(adminConfig.hideCustomerInput),
      telegramEnabled: Boolean(adminConfig.telegramEnabled),
      appTheme: adminConfig.appTheme || "green",
      showMenuImages: adminConfig.showMenuImages !== false,
      disabledMenus: adminConfig.disabledMenus || {},
      disabledDishVariants: adminConfig.disabledDishVariants || {},
      disabledIngredients: adminConfig.disabledIngredients || {},
      kaicheekOverride: adminConfig.kaicheekOverride,
      updatedAt: adminConfig.updatedAt || Date.now()
    })
  })
  .then(function(res) {
    if (!res.ok) {
      throw new Error("firebase_settings_save_failed_" + res.status);
    }
    updateStoreLiveDotUI(true);
    return true;
  })
  .catch(function(err) {
    updateStoreLiveDotUI(false);
    throw err;
  });
}

function updateStoreLiveDotUI(isConnected) {
  var dot = document.getElementById("storeLiveDot");
  if (dot) {
    dot.classList.toggle("is-offline", !isConnected);
    dot.setAttribute("title", isConnected ? "เชื่อมต่อจอครัวเรียลไทม์แล้ว" : "ขาดการเชื่อมต่อจอครัว");
  }
  var adminConnHint = document.getElementById("adminKitchenConnHint");
  if (adminConnHint) {
    adminConnHint.innerHTML =
      '<span class="kitchen-status-dot' + (!isConnected ? ' is-offline' : '') + '" id="kitchenStatusDot"></span>' +
      (isConnected ? 'เชื่อมต่อจอครัวเรียลไทม์แล้ว' : 'ขาดการเชื่อมต่อจอครัว');
  }
}

function syncAdminConfigFromFirebase() {
  if (typeof FIREBASE_DB_URL === "undefined" || FIREBASE_DB_URL.indexOf("http") !== 0) {
    updateStoreLiveDotUI(false);
    return;
  }
  fetch(FIREBASE_DB_URL + "/settings.json?t=" + Date.now(), { cache: "no-store" })
    .then(function(res) {
      if (!res.ok) throw new Error("offline");
      updateStoreLiveDotUI(true);
      return res.json();
    })
    .then(function(remoteCfg) {
      if (remoteCfg && typeof remoteCfg === "object") {
        applyAdminConfigObject(remoteCfg, true);
      }
      applyShopClosedUI();
    })
    .catch(function() {
      updateStoreLiveDotUI(false);
    });
}

function openKitchenScreen() {
  window.open(KITCHEN_SCREEN_URL, '_blank', 'noopener');
}

// ==================== ระบบสุ่มออเดอร์ทดสอบ ====================
function sendRandomTestOrdersToKitchen() {
  if (isSendingTestOrders) return;
  if (typeof FIREBASE_DB_URL === "undefined" || FIREBASE_DB_URL.indexOf("http") !== 0) return;

  isSendingTestOrders = true;
  var btn = document.getElementById('btnSendTestOrders');
  var fbEl = document.getElementById('adminTestOrderFeedback');
  if (btn) btn.disabled = true;
  if (fbEl) {
    fbEl.style.display = "block";
    fbEl.innerText = "กำลังสุ่มสร้างออเดอร์ทดสอบส่งเข้าจอครัว...";
  }

  var sampleCustomers = [
    "คุณสมชาย", "คุณนิด", "พี่แอน", "น้องมิ้นท์", "ลุงศักดิ์",
    "ป้าพร", "คุณบอส", "คุณกิ๊ฟ", "พี่เอก", "น้องพลอย",
    "คุณตั้ม", "พี่เมย์", "คุณโอ๊ต", "น้องเจมส์", "คุณนุ่น"
  ];
  for (var s = sampleCustomers.length - 1; s > 0; s--) {
    var rIdx = Math.floor(Math.random() * (s + 1));
    var tmp = sampleCustomers[s];
    sampleCustomers[s] = sampleCustomers[rIdx];
    sampleCustomers[rIdx] = tmp;
  }

  var riceMenus = MENU_LIST.filter(function(m) {
    return m.cat === "rice" && m.id !== "rice";
  });
  var noodleMenus = MENU_LIST.filter(function(m) {
    return m.cat === "noodle" && m.id !== "rice";
  });
  var allDishMenus = riceMenus.concat(noodleMenus);

  var spicyList = ["เผ็ดปกติ", "เผ็ดมาก", "เผ็ดน้อย", "ไม่เผ็ด"];
  var sizeList = ["ธรรมดา", "พิเศษ"];
  var orderTypes = ["ทานที่ร้าน", "กลับบ้าน"];
  var eggToppings = ["ไข่ดาวสุก", "ไข่ดาวไม่สุก", "ไข่เจียว"];

  function buildRandomTestDish(menuObj) {
    var ings = Array.isArray(menuObj.ingredients)
      ? menuObj.ingredients.filter(function(x) { return !x.isExtraSide; })
      : [];
    var chosenIngs = [];
    if (ings.length > 0 && menuObj.maxMix !== 0 && !menuObj.optionalIngredient) {
      chosenIngs.push(ings[Math.floor(Math.random() * ings.length)]);
    }

    var composedName = computeComposedDishName(menuObj, chosenIngs);
    var noodleType = "";
    if (menuObj.hasNoodle) {
      var nOpts = menuObj.noodleOptions || DEFAULT_NOODLES;
      noodleType = nOpts[Math.floor(Math.random() * nOpts.length)];
    }

    var addons = [];
    if (menuObj.toppingType === "rice_egg" && Math.random() < 0.65) {
      addons.push(eggToppings[Math.floor(Math.random() * eggToppings.length)]);
    }

    var orderType = orderTypes[Math.floor(Math.random() * orderTypes.length)];
    var portionSize = sizeList[Math.floor(Math.random() * sizeList.length)];
    var spicy = spicyList[Math.floor(Math.random() * spicyList.length)];
    var qty = Math.floor(Math.random() * 3) + 1;

    var params = {
      menuId: menuObj.id,
      composedMenuName: composedName,
      ingredientIds: chosenIngs.map(function(x) { return x.id; }),
      ingredientLabels: chosenIngs.map(function(x) { return x.label; }),
      noodleType: noodleType,
      kapraoVegs: [],
      hasSpicy: Boolean(menuObj.spicy),
      spicy: spicy,
      addons: addons,
      packType: "",
      hasSize: menuObj.hasSize !== false,
      portionSize: portionSize,
      orderType: orderType,
      takeawayExtras: []
    };

    var dishCoreLabel = buildDishCoreLabel(params);
    var orderTypeSuffix = buildOrderTypeSuffix(params);
    var menuLabel = buildMenuBaseLabel(params);

    var itemObj = {
      baseMenu: composedName,
      dishCoreLabel: dishCoreLabel,
      orderTypeSuffix: orderTypeSuffix,
      cat: menuObj.cat,
      cook: menuObj.cook || (menuObj.cat === "noodle" ? "cook1" : "cook2"),
      qty: qty,
      menuLabel: menuLabel,
      menu: menuLabel,
      note: "-",
      done: false,
      options: params
    };
    itemObj.unitWord = getItemUnitWord(itemObj);
    return itemObj;
  }

  var personCount = Math.floor(Math.random() * 5) + 1;
  var todayKey = getTodayDateKey();
  var nowMs = Date.now();
  var maxWindowMs = 30 * 60 * 1000;

  var offsets = [];
  for (var p = 0; p < personCount; p++) {
    offsets.push(Math.floor(Math.random() * (maxWindowMs + 1)));
  }
  offsets.sort(function(a, b) { return b - a; });
  for (var u = 1; u < offsets.length; u++) {
    if (offsets[u] >= offsets[u - 1]) {
      offsets[u] = Math.max(0, offsets[u - 1] - (60 * 1000 + Math.floor(Math.random() * 120000)));
    }
  }

  var totalDishEntries = 0;
  var sendPromises = [];

  for (var o = 0; o < personCount; o++) {
    var createdAtMs = Math.min(nowMs, nowMs - offsets[o]);
    var d = new Date(createdAtMs);
    var timeStr = d.getHours().toString().padStart(2, '0') + ":" + d.getMinutes().toString().padStart(2, '0') + " น.";
    var customerName = sampleCustomers[o % sampleCustomers.length];
    var batchId = "test_" + nowMs + "_" + o + "_" + Math.floor(Math.random() * 10000);

    var itemsForPerson = Math.floor(Math.random() * 3) + 1;
    var mixMode = Math.floor(Math.random() * 3);
    var billItems = [];

    for (var k = 0; k < itemsForPerson; k++) {
      var chosenMenu = null;
      if (mixMode === 0 && riceMenus.length > 0) {
        chosenMenu = riceMenus[Math.floor(Math.random() * riceMenus.length)];
      } else if (mixMode === 1 && noodleMenus.length > 0) {
        chosenMenu = noodleMenus[Math.floor(Math.random() * noodleMenus.length)];
      } else if (mixMode === 2 && riceMenus.length > 0 && noodleMenus.length > 0) {
        if (k === 0) {
          chosenMenu = riceMenus[Math.floor(Math.random() * riceMenus.length)];
        } else if (k === 1) {
          chosenMenu = noodleMenus[Math.floor(Math.random() * noodleMenus.length)];
        } else {
          chosenMenu = allDishMenus[Math.floor(Math.random() * allDishMenus.length)];
        }
      } else if (allDishMenus.length > 0) {
        chosenMenu = allDishMenus[Math.floor(Math.random() * allDishMenus.length)];
      }

      if (chosenMenu) {
        billItems.push(buildRandomTestDish(chosenMenu));
        totalDishEntries += 1;
      }
    }

    var payload = {
      batchId: batchId,
      deviceId: getOrCreateDeviceId(),
      orderDate: todayKey,
      createdAt: createdAtMs,
      time: timeStr,
      customer: customerName,
      isTestOrder: true,
      telegramEnabled: false,
      items: billItems
    };

    sendPromises.push(
      fetch(FIREBASE_DB_URL + "/orders/" + batchId + ".json", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function(res) {
        if (!res.ok) throw new Error("test_order_failed");
        return true;
      })
    );
  }

  Promise.all(sendPromises)
    .then(function() {
      if (fbEl) {
        fbEl.innerText = "✓ สุ่มส่ง " + personCount + " คน (" + totalDishEntries + " รายการ) ภายใน 30 นาทีล่าสุดเรียบร้อยแล้ว!";
      }
    })
    .catch(function() {
      if (fbEl) {
        fbEl.innerText = "ส่งทดสอบออเดอร์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
      }
    })
    .finally(function() {
      isSendingTestOrders = false;
      if (btn) btn.disabled = false;
    });
}

function syncAdminConfigFromServer() {
  syncAdminConfigFromFirebase();
}

function startAdminConfigPolling() {
  if (adminSyncTimer) clearInterval(adminSyncTimer);
  adminSyncTimer = setInterval(function() {
    if (!document.hidden) {
      syncAdminConfigFromFirebase();
      applyShopClosedUI();
    }
  }, 10000);
}

window.addEventListener("storage", function(e) {
  if (e.key === ADMIN_CONFIG_KEY && e.newValue) {
    try {
      applyAdminConfigObject(JSON.parse(e.newValue), true);
    } catch (err) {}
  }
});

function applyShopClosedUI() {
  var titleEl = document.getElementById('shopTitle');
  if (titleEl) titleEl.innerText = "ร้านยายแต้ม";

  var closedBanner = document.getElementById('shopClosedBanner');
  var closedMsg = document.getElementById('shopClosedMsgText');
  var customerSec = document.getElementById('customerSection');
  var qrBadgeWrap = document.getElementById('qrTableBadgeWrap');
  var browserSec = document.getElementById('menuBrowserSection');
  var subOptSec = document.getElementById('menuSubOptions');
  var promoSec = document.getElementById('promoCarousel');

  if (getEffectiveShopClosed()) {
    var reasonText = (adminConfig.closedReason || "").trim() || DEFAULT_CLOSED_REASON;
    if (!adminConfig.shopClosed && adminConfig.autoScheduleEnabled && isOutsideBusinessHours()) {
      reasonText += "\n(เปิดรับออเดอร์เวลา " + (adminConfig.openTime || "08:00") + " - " + (adminConfig.closeTime || "16:00") + " น.)";
    }
    if (closedMsg) {
      closedMsg.innerText = reasonText;
      closedMsg.style.display = 'block';
    }
    if (closedBanner) closedBanner.style.display = 'block';
    if (customerSec) customerSec.style.display = 'none';
    if (qrBadgeWrap) qrBadgeWrap.style.display = 'none';
    if (browserSec) browserSec.style.display = 'none';
    if (subOptSec) subOptSec.style.display = 'none';
    if (promoSec) promoSec.style.display = 'none';
    stopPromoAutoPlay();
  } else {
    if (closedBanner) closedBanner.style.display = 'none';
    if (!selectedMenuObj && !isCartFocusMode) {
      setTopSectionsHidden(false);
    }
    updateCustomerSectionVisibility();
  }
  renderCart();
}

// ==================== ระบบลากนิ้วผ่านตัวเลขปลดล็อกตั้งค่า ====================
var patternSequence = [];
var isDrawingPattern = false;
var activePatternPointerId = null;
var patternErrorResetTimer = null;
var patternSuccessTimer = null;

function getPatternNodeCenterInPad(numStr) {
  var padEl = document.getElementById('patternPadArea');
  var btnEl = document.querySelector('#patternGrid .pattern-node-btn[data-num="' + numStr + '"]');
  if (!padEl || !btnEl) return null;
  var padRect = padEl.getBoundingClientRect();
  var btnRect = btnEl.getBoundingClientRect();
  var scaleX = 312 / Math.max(1, padRect.width);
  var scaleY = 312 / Math.max(1, padRect.height);
  return {
    x: (btnRect.left - padRect.left + btnRect.width / 2) * scaleX,
    y: (btnRect.top - padRect.top + btnRect.height / 2) * scaleY
  };
}

function updatePatternBoltLine(currentPointerSvgPt) {
  var polyEl = document.getElementById('patternBoltPolyline');
  if (!polyEl) return;
  var pts = [];
  for (var i = 0; i < patternSequence.length; i++) {
    var c = getPatternNodeCenterInPad(patternSequence[i]);
    if (c) {
      pts.push(c.x.toFixed(1) + "," + c.y.toFixed(1));
    }
  }
  if (currentPointerSvgPt && patternSequence.length > 0 && patternSequence.join("") !== (adminConfig.patternCode || "123568")) {
    pts.push(currentPointerSvgPt.x.toFixed(1) + "," + currentPointerSvgPt.y.toFixed(1));
  }
  polyEl.setAttribute("points", pts.join(" "));
}

function resetPatternLockState() {
  if (patternErrorResetTimer) {
    clearTimeout(patternErrorResetTimer);
    patternErrorResetTimer = null;
  }
  if (patternSuccessTimer) {
    clearTimeout(patternSuccessTimer);
    patternSuccessTimer = null;
  }
  isDrawingPattern = false;
  activePatternPointerId = null;
  patternSequence = [];

  var padEl = document.getElementById('patternPadArea');
  var errEl = document.getElementById('adminPassErrorMsg');
  var polyEl = document.getElementById('patternBoltPolyline');
  if (padEl) padEl.classList.remove('is-error');
  if (errEl) errEl.style.display = 'none';
  if (polyEl) polyEl.setAttribute("points", "");

  var nodes = document.querySelectorAll('#patternGrid .pattern-node-btn');
  for (var i = 0; i < nodes.length; i++) {
    nodes[i].classList.remove('is-active');
  }
}

function findPatternNodeAtClientPoint(clientX, clientY) {
  var nodes = document.querySelectorAll('#patternGrid .pattern-node-btn');
  for (var i = 0; i < nodes.length; i++) {
    var rect = nodes[i].getBoundingClientRect();
    var hitPad = 2;
    if (
      clientX >= rect.left - hitPad &&
      clientX <= rect.right + hitPad &&
      clientY >= rect.top - hitPad &&
      clientY <= rect.bottom + hitPad
    ) {
      return nodes[i];
    }
  }
  return null;
}

function addPatternNodeByEl(nodeEl, pointerSvgPt) {
  if (!nodeEl) return;
  var num = nodeEl.getAttribute('data-num');
  if (!num) return;

  if (patternSequence.length === 0 || patternSequence[patternSequence.length - 1] !== num) {
    patternSequence.push(num);
    nodeEl.classList.add('is-active');
    updatePatternBoltLine(pointerSvgPt);

    var expectedCode = String(adminConfig.patternCode || "123568").trim();
    if (patternSequence.join("") === expectedCode) {
      isDrawingPattern = false;
      updatePatternBoltLine(null);
      patternSuccessTimer = setTimeout(function() {
        closeAdminLoginModal();
        openAdminPanelModal();
      }, 120);
    }
  }
}

function clientToPatternSvgPoint(clientX, clientY) {
  var padEl = document.getElementById('patternPadArea');
  if (!padEl) return null;
  var rect = padEl.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / Math.max(1, rect.width)) * 312,
    y: ((clientY - rect.top) / Math.max(1, rect.height)) * 312
  };
}

function onPatternPointerDown(ev) {
  if (patternSuccessTimer) return;
  if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
  resetPatternLockState();

  var padEl = document.getElementById('patternPadArea');
  isDrawingPattern = true;
  if (ev && ev.pointerId !== undefined) {
    activePatternPointerId = ev.pointerId;
    if (padEl && typeof padEl.setPointerCapture === 'function') {
      try { padEl.setPointerCapture(ev.pointerId); } catch (e) {}
    }
  }

  var pt = clientToPatternSvgPoint(ev.clientX, ev.clientY);
  var hitNode = findPatternNodeAtClientPoint(ev.clientX, ev.clientY);
  if (hitNode) {
    addPatternNodeByEl(hitNode, pt);
  }
}

function onPatternPointerMove(ev) {
  if (!isDrawingPattern) return;
  if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();

  var pt = clientToPatternSvgPoint(ev.clientX, ev.clientY);
  var hitNode = findPatternNodeAtClientPoint(ev.clientX, ev.clientY);
  if (hitNode) {
    addPatternNodeByEl(hitNode, pt);
  } else {
    updatePatternBoltLine(pt);
  }
}

function onPatternPointerUp(ev) {
  if (!isDrawingPattern) return;
  isDrawingPattern = false;

  var padEl = document.getElementById('patternPadArea');
  if (activePatternPointerId !== null && padEl && typeof padEl.releasePointerCapture === 'function') {
    try { padEl.releasePointerCapture(activePatternPointerId); } catch (e) {}
    activePatternPointerId = null;
  }

  var expectedCode = String(adminConfig.patternCode || "123568").trim();
  var currentCode = patternSequence.join("");
  if (currentCode.length > 0 && currentCode !== expectedCode) {
    updatePatternBoltLine(null);
    if (padEl) padEl.classList.add('is-error');
    var errEl = document.getElementById('adminPassErrorMsg');
    if (errEl) errEl.style.display = 'block';
    patternErrorResetTimer = setTimeout(function() {
      resetPatternLockState();
    }, 500);
  } else {
    resetPatternLockState();
  }
}

function setupPatternLockEvents() {
  var padEl = document.getElementById('patternPadArea');
  if (!padEl || padEl.dataset.bound === "1") return;
  padEl.dataset.bound = "1";
  padEl.addEventListener('pointerdown', onPatternPointerDown);
  padEl.addEventListener('pointermove', onPatternPointerMove);
  padEl.addEventListener('pointerup', onPatternPointerUp);
  padEl.addEventListener('pointercancel', onPatternPointerUp);
}

function openAdminLoginModal() {
  setupPatternLockEvents();
  resetPatternLockState();
  var modal = document.getElementById('adminLoginModal');
  if (modal) modal.style.display = 'flex';
}

function closeAdminLoginModal() {
  resetPatternLockState();
  var modal = document.getElementById('adminLoginModal');
  if (modal) modal.style.display = 'none';
}

// ==================== ควบคุมแถบสไลด์ Toggle Switch ในตั้งค่าร้าน ====================
function updateAdminShopSwitchUI() {
  var sw = document.getElementById('adminShopOpenSwitch');
  var hint = document.getElementById('adminShopStatusHint');
  var isOpen = !draftAdminState.shopClosed;
  if (sw) sw.checked = isOpen;
  if (hint) {
    hint.innerText = isOpen
      ? "เปิดรับออเดอร์ตามปกติ"
      : "ปิดร้านชั่วคราว (ลูกค้าจะสั่งอาหารไม่ได้)";
  }
}

function onAdminShopSwitchChange(isOpenChecked) {
  draftAdminState.shopClosed = !Boolean(isOpenChecked);
  updateAdminShopSwitchUI();

  var reasonEl = document.getElementById('adminClosedReasonInput');
  var reasonVal = reasonEl ? reasonEl.value.trim() : "";
  adminConfig.closedReason = reasonVal || DEFAULT_CLOSED_REASON;
  adminConfig.shopClosed = Boolean(draftAdminState.shopClosed);
  adminConfig.updatedAt = Date.now();

  saveAdminConfigToStorage();
  applyShopClosedUI();

  Promise.allSettled([
    syncAdminConfigToFirebase(),
    sendPayloadWithTimeout({
      action: "save_admin_config",
      adminConfig: adminConfig
    }, 15000)
  ]).then(function(results) {
    var fbFailed = results[0].status === "rejected";
    var gsFailed = results[1].status === "rejected";
    if (fbFailed && gsFailed) {
      showThaiAlert("บันทึกสถานะเปิด-ปิดร้านไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่ครับ");
    } else if (fbFailed) {
      showThaiAlert("บันทึกเข้าจอครัวเรียลไทม์ไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อครับ");
    }
  });
}

function updateAdminScheduleSwitchUI() {
  var sw = document.getElementById('adminScheduleSwitch');
  var hint = document.getElementById('adminScheduleHint');
  var timeRow = document.getElementById('adminScheduleTimeRow');
  var isEnabled = Boolean(draftAdminState.autoScheduleEnabled);

  if (sw) sw.checked = isEnabled;
  if (hint) {
    hint.innerText = isEnabled
      ? "เปิดอยู่ (เปิด-ปิดร้านอัตโนมัติตามช่วงเวลา)"
      : "ปิดอยู่ (ควบคุมเปิด-ปิดด้วยตนเอง)";
  }
  if (timeRow) {
    timeRow.style.display = isEnabled ? "flex" : "none";
  }
}

function onAdminScheduleSwitchChange(isChecked) {
  draftAdminState.autoScheduleEnabled = Boolean(isChecked);
  updateAdminScheduleSwitchUI();
  markAdminSettingsDirty();
}

function updateAdminQrLockSwitchUI() {
  var sw = document.getElementById('adminQrLockSwitch');
  var hint = document.getElementById('adminCustomerInputHint');
  var isTableButtonsShown = !Boolean(draftAdminState.hideCustomerInput);

  if (sw) sw.checked = isTableButtonsShown;
  if (hint) {
    hint.innerText = isTableButtonsShown
      ? "เปิดอยู่ (ลิงก์หลักเลือกโต๊ะ 1-6 หรือพิมพ์ชื่อได้)"
      : "ปิดอยู่ (ลิงก์หลักซ่อนปุ่มโต๊ะ เหลือเฉพาะช่องพิมพ์ชื่อ)";
  }
}

function onAdminQrLockSwitchChange(isTableButtonsShown) {
  draftAdminState.hideCustomerInput = !Boolean(isTableButtonsShown);
  updateAdminQrLockSwitchUI();
  markAdminSettingsDirty();
}

function copyQrLinkForTarget(targetVal) {
  var baseUrl = window.location.origin + window.location.pathname;
  var fullUrl = targetVal === "main"
    ? baseUrl
    : (baseUrl + "?table=" + encodeURIComponent(targetVal));
  var labelText = targetVal === "main" ? "ลิงก์หลัก" : ("ลิงก์โต๊ะ " + targetVal);

  var toastEl = document.getElementById('adminQrCopyToast');
  function showCopiedMsg() {
    if (!toastEl) return;
    toastEl.style.display = "block";
    toastEl.innerText = "✓ คัดลอก" + labelText + "แล้ว: " + fullUrl;
  }

  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(fullUrl).then(showCopiedMsg).catch(function() {
      fallbackCopyText(fullUrl, showCopiedMsg);
    });
  } else {
    fallbackCopyText(fullUrl, showCopiedMsg);
  }
}

function fallbackCopyText(text, onSuccess) {
  try {
    var temp = document.createElement("textarea");
    temp.value = text;
    temp.style.position = "fixed";
    temp.style.opacity = "0";
    document.body.appendChild(temp);
    temp.select();
    document.execCommand("copy");
    document.body.removeChild(temp);
    if (typeof onSuccess === "function") onSuccess();
  } catch (e) {}
}

function updateAdminTelegramSwitchUI() {
  var sw = document.getElementById('adminTelegramSwitch');
  var hint = document.getElementById('adminTelegramStatusHint');
  var isEnabled = Boolean(draftAdminState.telegramEnabled);
  if (sw) sw.checked = isEnabled;
  if (hint) {
    hint.innerText = isEnabled
      ? "ส่งแจ้งเตือนออเดอร์เข้า Telegram ตามปกติ"
      : "งดส่งข้อความแจ้งเตือนเข้า Telegram ชั่วคราว";
  }
}

function onAdminTelegramSwitchChange(isChecked) {
  draftAdminState.telegramEnabled = Boolean(isChecked);
  updateAdminTelegramSwitchUI();

  adminConfig.telegramEnabled = Boolean(draftAdminState.telegramEnabled);
  adminConfig.updatedAt = Date.now();

  saveAdminConfigToStorage();

  Promise.allSettled([
    syncAdminConfigToFirebase(),
    sendPayloadWithTimeout({
      action: "save_admin_config",
      adminConfig: adminConfig
    }, 15000)
  ]).then(function(results) {
    if (results[0].status === "rejected" && results[1].status === "rejected") {
      showThaiAlert("บันทึกสถานะ Telegram ไม่สำเร็จ กรุณาลองใหม่อีกครั้งครับ");
    }
  });
}

function updateAdminIngredientGroupCountLabel() {
  var titleEl = document.getElementById('adminIngredientGroupTitle');
  if (!titleEl) return;
  var ingChecks = document.querySelectorAll('#adminIngredientGroupContainer input[type="checkbox"]');
  var totalCount = ingChecks.length;
  var enabledCount = 0;
  for (var i = 0; i < ingChecks.length; i++) {
    if (!ingChecks[i].disabled && ingChecks[i].checked) {
      enabledCount++;
    }
  }
  titleEl.innerText = "กลุ่มวัตถุดิบ (" + enabledCount + "/" + totalCount + ")";
}

function updateAdminKaicheekVisibilityInModal(kaicheekActive) {
  var ingChips = document.querySelectorAll('#adminIngredientGroupContainer .admin-ing-chip');
  for (var i = 0; i < ingChips.length; i++) {
    var inp = ingChips[i].querySelector('input');
    var ids = inp ? (inp.getAttribute('data-ing-ids') || '') : '';
    if (ids === 'neuapuey' || ids === 'neuasod') {
      ingChips[i].style.display = 'inline-flex';
      ingChips[i].classList.toggle('is-kaicheek-dimmed', Boolean(kaicheekActive));
      if (inp) inp.disabled = Boolean(kaicheekActive);
    }
  }

  var menuChips = document.querySelectorAll('#adminMenuListContainer .admin-menu-chip');
  for (var j = 0; j < menuChips.length; j++) {
    var mInp = menuChips[j].querySelector('input');
    var ingId = mInp ? (mInp.getAttribute('data-ing-id') || '') : '';
    if (ingId === 'neuapuey' || ingId === 'neuasod') {
      menuChips[j].style.display = 'inline-flex';
      menuChips[j].classList.toggle('is-kaicheek-dimmed', Boolean(kaicheekActive));
      if (mInp) mInp.disabled = Boolean(kaicheekActive);

      var oldTag = menuChips[j].querySelector('.admin-kaicheek-tag');
      if (kaicheekActive) {
        if (!oldTag) {
          var tag = document.createElement('span');
          tag.className = 'admin-kaicheek-tag';
          tag.innerText = 'งด';
          menuChips[j].appendChild(tag);
        }
      } else if (oldTag) {
        oldTag.remove();
      }
    }
  }
  updateAdminIngredientGroupCountLabel();
}

function syncAdminIngredientsFromMenus() {
  var menuChecks = document.querySelectorAll('#adminMenuListContainer input[type="checkbox"]');
  var ingChecks = document.querySelectorAll('#adminIngredientGroupContainer input[type="checkbox"]');

  for (var i = 0; i < ingChecks.length; i++) {
    var ingChk = ingChecks[i];
    if (ingChk.getAttribute('data-is-kaicheek') === '1') continue;
    if (ingChk.disabled) continue;

    var idsStr = ingChk.getAttribute('data-ing-ids') || "";
    var ids = idsStr.split(',').filter(Boolean);
    if (ids.length === 0) continue;

    var relatedMenuChecks = [];
    for (var m = 0; m < menuChecks.length; m++) {
      var mChk = menuChecks[m];
      var mId = mChk.getAttribute('data-menu-id') || "";
      var mIngId = mChk.getAttribute('data-ing-id') || "";

      var isRelated = false;
      if (mIngId && ids.indexOf(mIngId) !== -1) {
        isRelated = true;
      } else if (!mIngId && mId === "noodle-dry-mookrob" && ids.indexOf("mookrob") !== -1) {
        isRelated = true;
      } else if (!mIngId && mId === "rice" && ids.indexOf("rice") !== -1) {
        isRelated = true;
      }

      if (isRelated) {
        relatedMenuChecks.push(mChk);
      }
    }

    if (relatedMenuChecks.length > 0) {
      var anyMenuChecked = relatedMenuChecks.some(function(c) { return c.checked; });
      ingChk.checked = anyMenuChecked;
    }
  }
  updateAdminIngredientGroupCountLabel();
}

function syncAdminDraftMenusFromIngredients() {
  var tempDisabledIngs = {};
  var ingChecks = document.querySelectorAll('#adminIngredientGroupContainer input[type="checkbox"]');
  for (var i = 0; i < ingChecks.length; i++) {
    if (ingChecks[i].getAttribute('data-is-kaicheek') === '1') {
      continue;
    }
    if (!ingChecks[i].checked) {
      var idsStr = ingChecks[i].getAttribute('data-ing-ids') || "";
      var ids = idsStr.split(',');
      for (var j = 0; j < ids.length; j++) {
        if (ids[j]) tempDisabledIngs[ids[j]] = true;
      }
    }
  }

  var menuChecks = document.querySelectorAll('#adminMenuListContainer input[type="checkbox"]');
  for (var c = 0; c < menuChecks.length; c++) {
    var chk = menuChecks[c];
    var menuId = chk.getAttribute('data-menu-id');
    var ingId = chk.getAttribute('data-ing-id') || "";
    if (menuId === "noodle-kaicheek") continue;

    var isBlockedByIng = false;
    if (ingId) {
      if (tempDisabledIngs[ingId]) {
        isBlockedByIng = true;
      }
    } else if (menuId === "noodle-dry-mookrob" && tempDisabledIngs["mookrob"]) {
      isBlockedByIng = true;
    } else if (menuId === "rice" && tempDisabledIngs["rice"]) {
      isBlockedByIng = true;
    }

    if (isBlockedByIng) {
      chk.checked = false;
      chk.setAttribute('data-auto-closed', '1');
    } else if (chk.getAttribute('data-auto-closed') === '1') {
      chk.checked = true;
      chk.removeAttribute('data-auto-closed');
    }
  }
  updateAdminIngredientGroupCountLabel();
}

function buildAdminImageGuideText() {
  var lines = [];
  for (var i = 0; i < MENU_LIST.length; i++) {
    var m = MENU_LIST[i];
    lines.push("• " + m.name + ": " + m.defaultImg);
    if (Array.isArray(m.ingredients)) {
      for (var j = 0; j < m.ingredients.length; j++) {
        lines.push("   - " + m.ingredients[j].label + " -> " + m.ingredients[j].img);
      }
    }
    if (Array.isArray(m.specialCombos)) {
      for (var c = 0; c < m.specialCombos.length; c++) {
        lines.push("   - [มิกซ์] " + m.specialCombos[c].label + " -> " + m.specialCombos[c].img);
      }
    }
  }
  return lines.join("\n");
}

function openAdminPanelModal() {
  draftAdminState.shopClosed = Boolean(adminConfig.shopClosed);
  draftAdminState.autoScheduleEnabled = Boolean(adminConfig.autoScheduleEnabled);
  draftAdminState.hideCustomerInput = Boolean(adminConfig.hideCustomerInput);
  draftAdminState.telegramEnabled = (typeof adminConfig.telegramEnabled === "boolean") ? adminConfig.telegramEnabled : true;
  draftAdminState.appTheme = STORE_THEME_META[adminConfig.appTheme] ? adminConfig.appTheme : "green";
  draftAdminState.showMenuImages = adminConfig.showMenuImages !== false;
  draftAdminState.kaicheekOverride = adminConfig.kaicheekOverride;

  updateAdminShopSwitchUI();
  updateAdminScheduleSwitchUI();
  updateAdminQrLockSwitchUI();
  updateAdminTelegramSwitchUI();
  updateAdminThemeSelectorUI(draftAdminState.appTheme);
  updateAdminShowImagesSwitchUI();
  if (typeof checkKitchenFirebaseStatus === "function") {
    checkKitchenFirebaseStatus();
  } else {
    syncAdminConfigFromFirebase();
  }

  var fbEl = document.getElementById('adminTestOrderFeedback');
  if (fbEl) {
    fbEl.style.display = "none";
    fbEl.innerText = "";
  }

  var toastEl = document.getElementById('adminQrCopyToast');
  if (toastEl) {
    toastEl.style.display = "none";
  }

  var verBadge = document.getElementById('customerAppVersionBadge');
  if (verBadge) {
    verBadge.innerText = typeof APP_VERSION !== "undefined" ? APP_VERSION : "YT-1221-1443-F";
  }

  var currentReason = (adminConfig.closedReason || "").trim();
  document.getElementById('adminClosedReasonInput').value = currentReason || DEFAULT_CLOSED_REASON;
  document.getElementById('adminOpenTimeInput').value = adminConfig.openTime || "08:00";
  document.getElementById('adminCloseTimeInput').value = adminConfig.closeTime || "16:00";

  var passInputEl = document.getElementById('adminNewPassInput');
  if (passInputEl) {
    passInputEl.value = adminConfig.password || "admin";
  }

  var ingContainer = document.getElementById('adminIngredientGroupContainer');
  ingContainer.innerHTML = "";
  var disabledIngs = adminConfig.disabledIngredients || {};

  for (var g = 0; g < MASTER_INGREDIENTS.length; g++) {
    var mIng = MASTER_INGREDIENTS[g];
    var isAvailable = true;

    if (mIng.isKaicheekToggle) {
      isAvailable = isKaicheekActiveToday();
    } else if (Array.isArray(mIng.ingIds)) {
      for (var k = 0; k < mIng.ingIds.length; k++) {
        if (disabledIngs[mIng.ingIds[k]]) {
          isAvailable = false;
          break;
        }
      }
    }

    var chipLabel = document.createElement('label');
    chipLabel.className = 'admin-ing-chip';

    var chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = isAvailable;

    if (mIng.isKaicheekToggle) {
      chk.setAttribute('data-is-kaicheek', '1');
      chk.onchange = function() {
        var nextActive = this.checked;
        draftAdminState.kaicheekOverride = nextActive;
        var menuChecks = document.querySelectorAll('#adminMenuListContainer input[type="checkbox"]');
        for (var m = 0; m < menuChecks.length; m++) {
          if (menuChecks[m].getAttribute('data-menu-id') === "noodle-kaicheek") {
            menuChecks[m].checked = nextActive;
          }
        }
        updateAdminKaicheekVisibilityInModal(nextActive);
        markAdminSettingsDirty();
      };
    } else {
      chk.setAttribute('data-ing-ids', mIng.ingIds.join(','));
      chk.onchange = function() {
        syncAdminDraftMenusFromIngredients();
        markAdminSettingsDirty();
      };
    }

    chipLabel.appendChild(chk);
    chipLabel.appendChild(document.createTextNode(" " + mIng.label));
    ingContainer.appendChild(chipLabel);
  }

  var container = document.getElementById('adminMenuListContainer');
  container.innerHTML = "";
  var dishGroups = buildAllConcreteAdminDishes();

  for (var grpIdx = 0; grpIdx < dishGroups.length; grpIdx++) {
    var grp = dishGroups[grpIdx];
    var grpCatKey = (grpIdx === 0) ? "rice" : "noodle";

    var grpHeader = document.createElement('div');
    grpHeader.className = 'admin-sub-group-header';

    var grpTitle = document.createElement('div');
    grpTitle.className = 'admin-sub-group-title';
    grpTitle.innerText = grp.title + " (" + grp.items.length + ")";

    var grpBtnPair = document.createElement('div');
    grpBtnPair.className = 'admin-btn-pair';
    grpBtnPair.innerHTML =
      '<button type="button" class="btn-mini-pill" onclick="selectAdminMenuGroup(\'' + grpCatKey + '\')">เลือกทั้งหมด</button>' +
      '<button type="button" class="btn-mini-pill danger" onclick="clearAdminMenuGroup(\'' + grpCatKey + '\')">ล้าง</button>';

    grpHeader.appendChild(grpTitle);
    grpHeader.appendChild(grpBtnPair);
    container.appendChild(grpHeader);

    var gridWrap = document.createElement('div');
    gridWrap.className = 'admin-menu-grid-wrap';
    gridWrap.setAttribute('data-group-cat', grpCatKey);

    for (var i = 0; i < grp.items.length; i++) {
      var dItem = grp.items[i];
      var isOpen = true;
      if (dItem.menuId === "noodle-kaicheek") {
        isOpen = isKaicheekActiveToday();
      } else if (dItem.isVariant) {
        isOpen = !adminConfig.disabledDishVariants[dItem.key] && !adminConfig.disabledIngredients[dItem.ingId];
      } else {
        isOpen = !adminConfig.disabledMenus[dItem.menuId];
      }

      var menuLabel = document.createElement('label');
      menuLabel.className = 'admin-menu-chip';
      menuLabel.title = dItem.label;

      var mChk = document.createElement('input');
      mChk.type = 'checkbox';
      mChk.checked = isOpen;
      mChk.setAttribute('data-menu-id', dItem.menuId);
      mChk.setAttribute('data-group-cat', grpCatKey);
      if (dItem.ingId) {
        mChk.setAttribute('data-ing-id', dItem.ingId);
      }

      mChk.onchange = function() {
        var menuId = this.getAttribute('data-menu-id');
        this.removeAttribute('data-auto-closed');
        if (menuId === "noodle-kaicheek") {
          var nextActive = this.checked;
          draftAdminState.kaicheekOverride = nextActive;
          var kaicheekIngChk = document.querySelector('#adminIngredientGroupContainer input[data-is-kaicheek="1"]');
          if (kaicheekIngChk) {
            kaicheekIngChk.checked = nextActive;
          }
          updateAdminKaicheekVisibilityInModal(nextActive);
        } else {
          syncAdminIngredientsFromMenus();
        }
        markAdminSettingsDirty();
      };

      var spanText = document.createElement('span');
      spanText.innerText = dItem.label;

      menuLabel.appendChild(mChk);
      menuLabel.appendChild(spanText);
      gridWrap.appendChild(menuLabel);
    }

    container.appendChild(gridWrap);
  }

  syncAdminDraftMenusFromIngredients();
  syncAdminIngredientsFromMenus();
  updateAdminKaicheekVisibilityInModal(isKaicheekActiveToday());
  updateAdminIngredientGroupCountLabel();
  document.getElementById('adminImgGuideList').innerText = buildAdminImageGuideText();
  setAdminSaveButtonDirty(false);
  document.getElementById('adminPanelModal').style.display = 'flex';
}

function closeAdminPanelModal() {
  applyStoreTheme(adminConfig.appTheme || "green");
  applyShowMenuImagesUI(adminConfig.showMenuImages !== false);
  document.getElementById('adminPanelModal').style.display = 'none';
}

function saveAdminSettings() {
  var reasonVal = document.getElementById('adminClosedReasonInput').value.trim();
  adminConfig.closedReason = reasonVal || DEFAULT_CLOSED_REASON;
  var passInputEl = document.getElementById('adminNewPassInput');
  if (passInputEl) {
    var newPass = passInputEl.value.trim();
    if (newPass) adminConfig.password = newPass;
  }

  adminConfig.shopClosed = Boolean(draftAdminState.shopClosed);
  adminConfig.autoScheduleEnabled = Boolean(draftAdminState.autoScheduleEnabled);
  adminConfig.openTime = document.getElementById('adminOpenTimeInput').value || "08:00";
  adminConfig.closeTime = document.getElementById('adminCloseTimeInput').value || "16:00";
  adminConfig.hideCustomerInput = Boolean(draftAdminState.hideCustomerInput);
  adminConfig.telegramEnabled = Boolean(draftAdminState.telegramEnabled);
  adminConfig.appTheme = STORE_THEME_META[draftAdminState.appTheme] ? draftAdminState.appTheme : "green";
  adminConfig.showMenuImages = Boolean(draftAdminState.showMenuImages);
  adminConfig.kaicheekOverride = draftAdminState.kaicheekOverride;
  adminConfig.updatedAt = Date.now();

  var menuChecks = document.querySelectorAll('#adminMenuListContainer input[type="checkbox"]');
  var ingChecks = document.querySelectorAll('#adminIngredientGroupContainer input[type="checkbox"]');

  adminConfig.disabledMenus = {};
  adminConfig.disabledDishVariants = {};
  adminConfig.disabledIngredients = {};

  for (var c = 0; c < ingChecks.length; c++) {
    if (ingChecks[c].getAttribute('data-is-kaicheek') === '1') {
      continue;
    }
    if (ingChecks[c].disabled) {
      continue;
    }
    if (!ingChecks[c].checked) {
      var idsStr = ingChecks[c].getAttribute('data-ing-ids') || "";
      var ids = idsStr.split(',');
      for (var g = 0; g < ids.length; g++) {
        if (ids[g]) {
          adminConfig.disabledIngredients[ids[g]] = true;
        }
      }
    }
  }

  for (var j = 0; j < menuChecks.length; j++) {
    var chk = menuChecks[j];
    if (chk.disabled) {
      continue;
    }
    var mId = chk.getAttribute('data-menu-id');
    if (mId === "noodle-kaicheek") {
      continue;
    }
    var ingId = chk.getAttribute('data-ing-id') || "";
    if (!chk.checked) {
      if (ingId) {
        adminConfig.disabledDishVariants[mId + ":" + ingId] = true;
      } else {
        adminConfig.disabledMenus[mId] = true;
      }
    }
  }

  applyStoreTheme(adminConfig.appTheme);
  applyShowMenuImagesUI(adminConfig.showMenuImages);
  saveAdminConfigToStorage();

  var saveBtn = document.getElementById('btnSaveAdminSettings');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerText = "กำลังบันทึก...";
  }

  renderMenuGrid();
  if (selectedMenuObj) {
    if (!isMenuAvailableToday(selectedMenuObj)) {
      deselectMenuToInitial(false, true);
    } else {
      renderIngredientOptions(selectedMenuObj);
      updateDynamicMenuPreview();
    }
  }
  applyShopClosedUI();

  Promise.allSettled([
    syncAdminConfigToFirebase(),
    sendPayloadWithTimeout({
      action: "save_admin_config",
      adminConfig: adminConfig
    }, 15000)
  ]).then(function(results) {
    var fbFailed = results[0].status === "rejected";
    var gsFailed = results[1].status === "rejected";
    if (fbFailed && gsFailed) {
      setAdminSaveButtonDirty(true);
      showThaiAlert("บันทึกการตั้งค่าขึ้นเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วกดบันทึกใหม่อีกครั้งครับ");
    } else if (fbFailed) {
      setAdminSaveButtonDirty(true);
      showThaiAlert("บันทึกขึ้น Firebase ไม่สำเร็จ ข้อมูลอาจยังไม่ซิงก์ไปหน้าลูกค้าครับ");
    } else if (gsFailed) {
      setAdminSaveButtonDirty(false);
      showThaiAlert("ซิงก์จอครัวเรียบร้อย แต่บันทึกสำรองลง Google Sheets ไม่สำเร็จครับ");
    } else {
      setAdminSaveButtonDirty(false);
    }
  });
}

function getDefaultKaicheekTodayFlag() {
  var kaicheekMenu = null;
  for (var i = 0; i < MENU_LIST.length; i++) {
    if (MENU_LIST[i].id === "noodle-kaicheek") {
      kaicheekMenu = MENU_LIST[i];
      break;
    }
  }
  if (kaicheekMenu && Array.isArray(kaicheekMenu.allowedDays) && kaicheekMenu.allowedDays.length > 0) {
    return kaicheekMenu.allowedDays.indexOf(getBangkokDateInfo().dow) !== -1;
  }
  return true;
}

function selectAllAdminIngredients() {
  var defaultKaicheekToday = getDefaultKaicheekTodayFlag();
  draftAdminState.kaicheekOverride = null;

  var ingChecks = document.querySelectorAll('#adminIngredientGroupContainer input[type="checkbox"]');
  for (var c = 0; c < ingChecks.length; c++) {
    if (ingChecks[c].getAttribute('data-is-kaicheek') === '1') {
      ingChecks[c].checked = defaultKaicheekToday;
    } else {
      ingChecks[c].checked = true;
    }
  }

  var menuChecks = document.querySelectorAll('#adminMenuListContainer input[type="checkbox"]');
  for (var m = 0; m < menuChecks.length; m++) {
    if (menuChecks[m].getAttribute('data-menu-id') === "noodle-kaicheek") {
      menuChecks[m].checked = defaultKaicheekToday;
    }
  }

  syncAdminDraftMenusFromIngredients();
  updateAdminKaicheekVisibilityInModal(defaultKaicheekToday);
  markAdminSettingsDirty();
}

function clearAllAdminIngredients() {
  var ingChecks = document.querySelectorAll('#adminIngredientGroupContainer input[type="checkbox"]');
  for (var i = 0; i < ingChecks.length; i++) {
    ingChecks[i].checked = false;
  }

  var menuChecks = document.querySelectorAll('#adminMenuListContainer input[type="checkbox"]');
  for (var m = 0; m < menuChecks.length; m++) {
    if (menuChecks[m].getAttribute('data-menu-id') === "noodle-kaicheek") {
      menuChecks[m].checked = false;
    }
  }

  draftAdminState.kaicheekOverride = false;
  syncAdminDraftMenusFromIngredients();
  updateAdminKaicheekVisibilityInModal(false);
  markAdminSettingsDirty();
}

function selectAdminMenuGroup(catKey) {
  var defaultKaicheekToday = getDefaultKaicheekTodayFlag();
  var menuChecks = document.querySelectorAll('#adminMenuListContainer input[type="checkbox"][data-group-cat="' + catKey + '"]');

  for (var m = 0; m < menuChecks.length; m++) {
    menuChecks[m].removeAttribute('data-auto-closed');
    if (menuChecks[m].getAttribute('data-menu-id') === "noodle-kaicheek") {
      menuChecks[m].checked = defaultKaicheekToday;
      draftAdminState.kaicheekOverride = null;
      var kaicheekIngChk = document.querySelector('#adminIngredientGroupContainer input[data-is-kaicheek="1"]');
      if (kaicheekIngChk) kaicheekIngChk.checked = defaultKaicheekToday;
      updateAdminKaicheekVisibilityInModal(defaultKaicheekToday);
    } else {
      menuChecks[m].checked = true;
    }
  }

  syncAdminIngredientsFromMenus();
  markAdminSettingsDirty();
}

function clearAdminMenuGroup(catKey) {
  var menuChecks = document.querySelectorAll('#adminMenuListContainer input[type="checkbox"][data-group-cat="' + catKey + '"]');
  for (var j = 0; j < menuChecks.length; j++) {
    menuChecks[j].checked = false;
    if (menuChecks[j].getAttribute('data-menu-id') === "noodle-kaicheek") {
      draftAdminState.kaicheekOverride = false;
      var kaicheekIngChk = document.querySelector('#adminIngredientGroupContainer input[data-is-kaicheek="1"]');
      if (kaicheekIngChk) kaicheekIngChk.checked = false;
      updateAdminKaicheekVisibilityInModal(false);
    }
  }

  syncAdminIngredientsFromMenus();
  markAdminSettingsDirty();
}

function selectAllAdminMenus() {
  selectAdminMenuGroup("rice");
  selectAdminMenuGroup("noodle");
}

function clearAllAdminMenus() {
  clearAdminMenuGroup("rice");
  clearAdminMenuGroup("noodle");
}

// ==================== ระบบเลือกโต๊ะ 1-6 หรือ พิมพ์ชื่อ ====================
function saveCustomerState() {
  try {
    localStorage.setItem(CUSTOMER_STATE_KEY, JSON.stringify({
      table: selectedTable,
      name: customCustomerName
    }));
  } catch (e) {}
}

function loadCustomerState() {
  parseQrParamsFromUrl();

  if (qrScanMode === "table" && qrLockedTable) {
    selectedTable = qrLockedTable;
    customCustomerName = "";
    saveCustomerState();
    updateCustomerUI();
    updateCustomerSectionVisibility();
    return;
  }

  try {
    var raw = localStorage.getItem(CUSTOMER_STATE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      selectedTable = parsed.table || "";
      customCustomerName = parsed.name || "";
      if (customCustomerName.trim().length > 0) {
        selectedTable = "";
      }
    }
  } catch (e) {}
  updateCustomerUI();
  updateCustomerSectionVisibility();
}

function updateCustomerUI() {
  var hasName = customCustomerName.trim().length > 0;
  var hasTable = !hasName && selectedTable.trim().length > 0;

  var btns = document.querySelectorAll('#tableGrid .table-btn');
  for (var i = 0; i < btns.length; i++) {
    var tVal = btns[i].getAttribute('data-table');
    var isThisSelected = hasTable && (tVal === selectedTable);

    btns[i].classList.toggle('active', isThisSelected);
    btns[i].classList.remove('is-other-disabled');
    btns[i].disabled = false;
  }

  var inputEl = document.getElementById('customerNameInput');
  var clearBtn = document.getElementById('clearCustomerBtn');
  if (inputEl && inputEl.value !== customCustomerName) {
    inputEl.value = customCustomerName;
  }
  if (clearBtn) {
    clearBtn.style.display = 'inline-block';
  }
  if (getFinalCustomerLabel()) {
    hideInlineNotice('customerInlineNotice');
  }
}

function toggleTableSelect(tableName) {
  if (qrScanMode === "table" || adminConfig.hideCustomerInput) return;
  selectedTable = tableName;
  customCustomerName = "";
  var inputEl = document.getElementById('customerNameInput');
  if (inputEl) inputEl.value = "";
  saveCustomerState();
  updateCustomerUI();
}

function onCustomerNameFocus() {
  if (selectedTable) {
    selectedTable = "";
    saveCustomerState();
    updateCustomerUI();
  }
}

function normalizeProfanityText(text) {
  if (!text) return "";
  return String(text)
    .toLowerCase()
    .replace(/[\s\u200b\u200c\u200d._\-~`!@#$%^&*()+=|\\/<>,?;:'"\[\]{}]+/g, "")
    .replace(/(.)\1{2,}/g, "$1$1");
}

function containsProfanity(text) {
  var rawLower = String(text || "").toLowerCase();
  var norm = normalizeProfanityText(text);

  for (var i = 0; i < PROFANITY_WORDS.length; i++) {
    var word = PROFANITY_WORDS[i].toLowerCase();
    if (!word) continue;
    var normWord = normalizeProfanityText(word);
    if (rawLower.indexOf(word) !== -1 || (normWord && norm.indexOf(normWord) !== -1)) {
      return true;
    }
  }
  return false;
}

function sanitizeProfanityInput(inputEl, noticeId, scrollTargetId, labelText) {
  if (!inputEl) return false;
  var val = inputEl.value || "";
  if (containsProfanity(val)) {
    var keepScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
    inputEl.value = "";
    if (inputEl.id === "customerNameInput") {
      customCustomerName = "";
      saveCustomerState();
      updateCustomerUI();
    }
    hideAllInlineNotices();
    var el = document.getElementById(noticeId);
    if (el) {
      el.innerText = "ไม่อนุญาตให้พิมพ์คำไม่สุภาพหรือคำหยาบใน" + labelText + "จ้า";
      el.style.display = "block";
    }
    window.scrollTo({ top: keepScrollY, behavior: "auto" });
    requestAnimationFrame(function() {
      window.scrollTo({ top: keepScrollY, behavior: "auto" });
    });
    return true;
  }
  return false;
}

function onCustomerNameInput() {
  var inputEl = document.getElementById('customerNameInput');
  if (sanitizeProfanityInput(inputEl, 'customerInlineNotice', 'customerSection', 'ชื่อผู้สั่ง')) {
    return;
  }
  var keepScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
  var rawVal = inputEl ? inputEl.value : "";
  if (rawVal.length > 15) {
    rawVal = rawVal.slice(0, 15);
    if (inputEl) inputEl.value = rawVal;
  }
  customCustomerName = rawVal;
  if (customCustomerName.trim().length > 0 && selectedTable) {
    selectedTable = "";
  }
  saveCustomerState();
  updateCustomerUI();
  window.scrollTo({ top: keepScrollY, behavior: "auto" });
}

function clearCustomerName() {
  if (qrScanMode === "table") return;
  selectedTable = "";
  customCustomerName = "";
  var inputEl = document.getElementById('customerNameInput');
  if (inputEl) {
    inputEl.value = "";
    inputEl.blur();
  }
  hideInlineNotice('customerInlineNotice');
  saveCustomerState();
  updateCustomerUI();
}

function getFinalCustomerLabel() {
  if (qrScanMode === "table" && qrLockedTable) {
    return qrLockedTable;
  }
  var n = (customCustomerName || "").trim();
  if (n) return n;
  if (!adminConfig.hideCustomerInput) {
    var t = (selectedTable || "").trim();
    if (t) return t;
  }
  return "";
}

function isMenuEnabledByAdmin(menuObj) {
  if (!menuObj) return false;
  if (!hasAnyAvailableIngredientForMenu(menuObj)) return false;

  if (menuObj.id === "noodle-kaicheek") {
    if (adminConfig.kaicheekOverride === false) return false;
    if (adminConfig.kaicheekOverride === true) return true;
  }
  return !adminConfig.disabledMenus[menuObj.id];
}

function isMenuAvailableToday(menuObj) {
  if (!menuObj) return false;
  if (!isMenuEnabledByAdmin(menuObj)) return false;

  if (menuObj.id === "noodle-kaicheek") {
    return isKaicheekActiveToday();
  }

  if (menuObj.hideWhenKaicheekActive && isKaicheekActiveToday()) {
    return false;
  }

  if (!Array.isArray(menuObj.allowedDays) || menuObj.allowedDays.length === 0) {
    return true;
  }
  var todayDow = getBangkokDateInfo().dow;
  return menuObj.allowedDays.indexOf(todayDow) !== -1;
}

function pickRandomMenu(isReroll) {
  if (getEffectiveShopClosed()) return;
  hideAllInlineNotices();

  var currentId = selectedMenuObj ? selectedMenuObj.id : "";
  var candidates = [];

  for (var i = 0; i < MENU_LIST.length; i++) {
    var m = MENU_LIST[i];
    if (m.id === "rice") continue;
    if (!isMenuAvailableToday(m)) continue;

    var visibleIngs = getVisibleIngredients(m);
    if (visibleIngs.length > 0 && m.maxMix !== 0 && !m.optionalIngredient) {
      var availableIngs = visibleIngs.filter(function(ing) {
        return !ing.isExtraSide && !isIngredientOutOfStockForMenu(m.id, ing);
      });
      if (availableIngs.length === 0) continue;
      candidates.push({ menu: m, availableIngs: availableIngs });
    } else {
      candidates.push({ menu: m, availableIngs: [] });
    }
  }

  if (candidates.length === 0) {
    showInlineNotice('menuBrowserNotice', 'ตอนนี้ไม่มีเมนูที่เปิดขายจ้า', 'menuSectionAnchor');
    return;
  }

  var pool = candidates;
  if (isReroll && currentId && candidates.length > 1) {
    var filteredPool = candidates.filter(function(c) { return c.menu.id !== currentId; });
    if (filteredPool.length > 0) pool = filteredPool;
  }

  var chosen = pool[Math.floor(Math.random() * pool.length)];
  openMenuCustomization(chosen.menu, false);

  if (chosen.availableIngs.length > 0) {
    var randIng = chosen.availableIngs[Math.floor(Math.random() * chosen.availableIngs.length)];
    var chk = document.querySelector('input[name="ingredientChoice"][value="' + randIng.id + '"]');
    if (chk && !chk.disabled) {
      chk.checked = true;
      onIngredientToggle(chk);
    }
  }

  if (chosen.menu.hasNoodle) {
    var noodleRadios = document.querySelectorAll('input[name="noodleType"]');
    if (noodleRadios.length > 0) {
      var randNoodle = noodleRadios[Math.floor(Math.random() * noodleRadios.length)];
      randNoodle.checked = true;
      hideInlineNotice('noodleInlineNotice');
      updateDynamicMenuPreview();
    }
  }

  if (chosen.menu.toppingType === "rice_egg") {
    var toppingChks = document.querySelectorAll('#toppingOptions input[name="addon"]');
    if (toppingChks.length > 0 && Math.random() < 0.7) {
      var randTop = toppingChks[Math.floor(Math.random() * toppingChks.length)];
      randTop.checked = true;
      selectOnlyOneEgg(randTop);
    }
  }

  if (chosen.menu.hasSize !== false) {
    var sizeRadios = document.querySelectorAll('input[name="portionSize"]');
    if (sizeRadios.length > 0) {
      var randSize = sizeRadios[Math.floor(Math.random() * sizeRadios.length)];
      randSize.checked = true;
      hideInlineNotice('sizeInlineNotice');
    }
  }

  window.scrollTo({ top: 0, behavior: 'auto' });
}

function findMenuByName(name) {
  if (!name) return null;
  var target = name.replace(/\n/g, "").trim();
  for (var i = 0; i < MENU_LIST.length; i++) {
    var clean = MENU_LIST[i].name.replace(/\n/g, "").trim();
    if (MENU_LIST[i].name === name || clean === target) {
      return MENU_LIST[i];
    }
  }
  for (var j = 0; j < MENU_LIST.length; j++) {
    var base = MENU_LIST[j].name.replace(/\n/g, "").trim();
    if (target.indexOf(base) === 0) {
      return MENU_LIST[j];
    }
  }
  return null;
}
// ==================== สไลด์แบนเนอร์ ====================
var validBanners = [];
var promoSlideIndex = 0;
var promoAutoTimer = null;
var promoSwipeReady = false;
var promoIsDragging = false;
var promoHasMoved = false;
var promoStartX = 0;
var promoDeltaX = 0;
var promoResetTimer = null;

function setTopSectionsHidden(hidden) {
  var headerWrap = document.querySelector('.shop-header-wrap');
  var promoEl = document.getElementById('promoCarousel');
  var customerEl = document.getElementById('customerSection');
  var qrBadgeWrap = document.getElementById('qrTableBadgeWrap');
  var browserEl = document.getElementById('menuBrowserSection');

  if (getEffectiveShopClosed()) return;

  if (hidden) {
    if (headerWrap) headerWrap.style.display = 'none';
    if (promoEl) promoEl.style.display = 'none';
    if (customerEl) customerEl.style.display = 'none';
    if (qrBadgeWrap) qrBadgeWrap.style.display = 'none';
    if (browserEl) browserEl.style.display = 'none';
    stopPromoAutoPlay();
  } else {
    if (headerWrap) headerWrap.style.display = 'flex';
    if (promoEl && validBanners.length > 0) {
      promoEl.style.display = 'block';
      startPromoAutoPlay();
    }
    updateCustomerSectionVisibility();
    if (browserEl) browserEl.style.display = 'block';
  }
}

function initPromoCarousel() {
  var carousel = document.getElementById('promoCarousel');
  var track = document.getElementById('promoTrack');
  var dotsWrap = document.getElementById('promoDots');
  if (!carousel || !track || !dotsWrap) return;

  if (!Array.isArray(PROMO_BANNERS) || PROMO_BANNERS.length === 0) {
    carousel.style.display = 'none';
    return;
  }

  var normalizedList = [];
  for (var n = 0; n < PROMO_BANNERS.length; n++) {
    var entry = PROMO_BANNERS[n];
    if (typeof entry === 'string') {
      normalizedList.push({ src: entry, targetMenu: "" });
    } else if (entry && entry.src) {
      normalizedList.push({ src: entry.src, targetMenu: entry.targetMenu || "" });
    }
  }

  if (normalizedList.length === 0) {
    carousel.style.display = 'none';
    return;
  }

  var checkedCount = 0;
  var loadedMap = {};

  function finalizeBanners() {
    validBanners = [];
    for (var k = 0; k < normalizedList.length; k++) {
      if (loadedMap[k]) {
        validBanners.push(loadedMap[k]);
      }
    }
    buildPromoDOM();
  }

  for (var i = 0; i < normalizedList.length; i++) {
    (function(bannerObj, idx) {
      var probe = new Image();
      probe.onload = function() {
        loadedMap[idx] = bannerObj;
        checkedCount++;
        if (checkedCount === normalizedList.length) finalizeBanners();
      };
      probe.onerror = function() {
        checkedCount++;
        if (checkedCount === normalizedList.length) finalizeBanners();
      };
      probe.src = bannerObj.src;
    })(normalizedList[i], i);
  }
}

function onBannerClick(bannerObj) {
  if (!bannerObj || !bannerObj.targetMenu || getEffectiveShopClosed()) return;
  filterCategory('all', document.querySelector('.cat-btn'));
  selectMenu(bannerObj.targetMenu);
}

function createPromoSlideNode(bannerObj, altText) {
  var slide = document.createElement('div');
  slide.className = 'promo-slide' + (bannerObj.targetMenu ? ' has-link' : '');
  var img = document.createElement('img');
  img.src = bannerObj.src;
  img.alt = altText;
  img.draggable = false;
  slide.appendChild(img);

  slide.addEventListener('click', function() {
    if (promoHasMoved) return;
    onBannerClick(bannerObj);
  });

  return slide;
}

function buildPromoDOM() {
  var carousel = document.getElementById('promoCarousel');
  var track = document.getElementById('promoTrack');
  var dotsWrap = document.getElementById('promoDots');
  if (!carousel || !track || !dotsWrap) return;

  var total = validBanners.length;
  if (total === 0) {
    carousel.style.display = 'none';
    stopPromoAutoPlay();
    return;
  }

  carousel.style.display = (selectedMenuObj || getEffectiveShopClosed() || isCartFocusMode) ? 'none' : 'block';
  track.innerHTML = "";
  dotsWrap.innerHTML = "";
  promoSlideIndex = 0;
  track.style.transition = 'none';
  track.style.transform = 'translate3d(0%, 0, 0)';

  for (var i = 0; i < total; i++) {
    track.appendChild(createPromoSlideNode(validBanners[i], "โปรโมชั่นร้านยายแต้ม " + (i + 1)));
  }

  if (total <= 1) {
    dotsWrap.style.display = 'none';
    stopPromoAutoPlay();
    return;
  }

  track.appendChild(createPromoSlideNode(validBanners[0], "โปรโมชั่นร้านยายแต้ม 1"));

  dotsWrap.style.display = 'flex';
  for (var d = 0; d < total; d++) {
    var dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'promo-dot' + (d === 0 ? ' active' : '');
    dot.setAttribute('aria-label', 'แบนเนอร์ที่ ' + (d + 1));
    dot.onclick = (function(targetIdx) {
      return function(e) {
        e.stopPropagation();
        jumpPromoToIndex(targetIdx);
        restartPromoAutoPlay();
      };
    })(d);
    dotsWrap.appendChild(dot);
  }

  bindPromoSwipeEvents();
  if (!selectedMenuObj && !getEffectiveShopClosed() && !isCartFocusMode) startPromoAutoPlay();
}

function updatePromoActiveDot() {
  var total = validBanners.length;
  if (total === 0) return;
  var activeDotIdx = ((promoSlideIndex % total) + total) % total;
  var dots = document.querySelectorAll('#promoDots .promo-dot');
  for (var i = 0; i < dots.length; i++) {
    if (i === activeDotIdx) {
      dots[i].classList.add('active');
    } else {
      dots[i].classList.remove('active');
    }
  }
}

function advancePromoForward() {
  var track = document.getElementById('promoTrack');
  var total = validBanners.length;
  if (!track || total <= 1) return;

  clearTimeout(promoResetTimer);

  if (promoSlideIndex >= total) {
    promoSlideIndex = 0;
    track.style.transition = 'none';
    track.style.transform = 'translate3d(0%, 0, 0)';
    void track.offsetWidth;
  }

  promoSlideIndex += 1;
  track.style.transition = 'transform 0.38s cubic-bezier(0.25, 0.8, 0.25, 1)';
  track.style.transform = 'translate3d(-' + (promoSlideIndex * 100) + '%, 0, 0)';
  updatePromoActiveDot();

  if (promoSlideIndex === total) {
    promoResetTimer = setTimeout(function() {
      track.style.transition = 'none';
      promoSlideIndex = 0;
      track.style.transform = 'translate3d(0%, 0, 0)';
    }, 400);
  }
}

function movePromoBackwardBySwipe() {
  var track = document.getElementById('promoTrack');
  var total = validBanners.length;
  if (!track || total <= 1) return;

  clearTimeout(promoResetTimer);

  if (promoSlideIndex <= 0) {
    track.style.transition = 'none';
    promoSlideIndex = total;
    track.style.transform = 'translate3d(-' + (total * 100) + '%, 0, 0)';
    void track.offsetWidth;
  }

  promoSlideIndex -= 1;
  track.style.transition = 'transform 0.38s cubic-bezier(0.25, 0.8, 0.25, 1)';
  track.style.transform = 'translate3d(-' + (promoSlideIndex * 100) + '%, 0, 0)';
  updatePromoActiveDot();
}

function jumpPromoToIndex(targetIdx) {
  var track = document.getElementById('promoTrack');
  var total = validBanners.length;
  if (!track || total <= 1) return;

  clearTimeout(promoResetTimer);
  var currentReal = promoSlideIndex % total;

  if (currentReal === total - 1 && targetIdx === 0) {
    advancePromoForward();
    return;
  }

  promoSlideIndex = targetIdx;
  track.style.transition = 'transform 0.38s cubic-bezier(0.25, 0.8, 0.25, 1)';
  track.style.transform = 'translate3d(-' + (promoSlideIndex * 100) + '%, 0, 0)';
  updatePromoActiveDot();
}

function bindPromoSwipeEvents() {
  if (promoSwipeReady) return;
  var carousel = document.getElementById('promoCarousel');
  var track = document.getElementById('promoTrack');
  if (!carousel || !track) return;
  promoSwipeReady = true;

  function onDragStart(clientX) {
    var total = validBanners.length;
    if (total <= 1) return;

    clearTimeout(promoResetTimer);
    stopPromoAutoPlay();

    if (promoSlideIndex >= total) {
      promoSlideIndex = 0;
      track.style.transition = 'none';
      track.style.transform = 'translate3d(0%, 0, 0)';
      void track.offsetWidth;
    }

    promoIsDragging = true;
    promoHasMoved = false;
    promoStartX = clientX;
    promoDeltaX = 0;
    track.style.transition = 'none';
  }

  function onDragMove(clientX) {
    if (!promoIsDragging) return;
    var width = carousel.clientWidth || 1;
    promoDeltaX = clientX - promoStartX;
    if (Math.abs(promoDeltaX) > 6) {
      promoHasMoved = true;
    }
    var basePercent = -(promoSlideIndex * 100);
    var dragPercent = (promoDeltaX / width) * 100;
    track.style.transform = 'translate3d(' + (basePercent + dragPercent) + '%, 0, 0)';
  }

  function onDragEnd() {
    if (!promoIsDragging) return;
    promoIsDragging = false;
    var width = carousel.clientWidth || 1;
    var threshold = Math.min(45, width * 0.14);

    if (promoDeltaX < -threshold) {
      advancePromoForward();
    } else if (promoDeltaX > threshold) {
      movePromoBackwardBySwipe();
    } else {
      track.style.transition = 'transform 0.28s cubic-bezier(0.25, 0.8, 0.25, 1)';
      track.style.transform = 'translate3d(-' + (promoSlideIndex * 100) + '%, 0, 0)';
    }

    promoDeltaX = 0;
    setTimeout(function() {
      promoHasMoved = false;
    }, 50);
    restartPromoAutoPlay();
  }

  carousel.addEventListener('touchstart', function(e) {
    if (e.touches && e.touches.length === 1) {
      onDragStart(e.touches[0].clientX);
    }
  }, { passive: true });

  carousel.addEventListener('touchmove', function(e) {
    if (promoIsDragging && e.touches && e.touches.length === 1) {
      onDragMove(e.touches[0].clientX);
    }
  }, { passive: true });

  carousel.addEventListener('touchend', onDragEnd);
  carousel.addEventListener('touchcancel', onDragEnd);

  carousel.addEventListener('mousedown', function(e) {
    if (e.button !== 0) return;
    onDragStart(e.clientX);
  });
  window.addEventListener('mousemove', function(e) {
    if (promoIsDragging) onDragMove(e.clientX);
  });
  window.addEventListener('mouseup', function() {
    if (promoIsDragging) onDragEnd();
  });
}

function startPromoAutoPlay() {
  stopPromoAutoPlay();
  if (validBanners.length <= 1 || selectedMenuObj || getEffectiveShopClosed() || isCartFocusMode) return;
  promoAutoTimer = setInterval(function() {
    advancePromoForward();
  }, 4000);
}

function stopPromoAutoPlay() {
  if (promoAutoTimer) {
    clearInterval(promoAutoTimer);
    promoAutoTimer = null;
  }
}

function restartPromoAutoPlay() {
  startPromoAutoPlay();
}

function setCookieFallback(key, value) {
  try {
    var expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = key + "=" + encodeURIComponent(value) + "; expires=" + expires + "; path=/; SameSite=Lax";
  } catch (e) {}
}

function getCookieFallback(key) {
  try {
    var nameEQ = key + "=";
    var ca = document.cookie.split(';');
    for (var i = 0; i < ca.length; i++) {
      var c = ca[i];
      while (c.charAt(0) === ' ') c = c.substring(1, c.length);
      if (c.indexOf(nameEQ) === 0) return decodeURIComponent(c.substring(nameEQ.length, c.length));
    }
  } catch (e) {}
  return "";
}

function persistDeviceId(id) {
  if (!id) return;
  try { localStorage.setItem(DEVICE_ID_KEY, id); } catch (e) {}
  setCookieFallback(DEVICE_ID_KEY, id);
}

function getOrCreateDeviceId() {
  var existing = "";
  try { existing = localStorage.getItem(DEVICE_ID_KEY) || ""; } catch (e) {}
  if (!existing) {
    existing = getCookieFallback(DEVICE_ID_KEY) || "";
  }
  if (existing) {
    persistDeviceId(existing);
    return existing;
  }
  var newId = "dev_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 8);
  persistDeviceId(newId);
  return newId;
}

function persistCart() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({
      date: getTodayDateKey(),
      items: cartItems
    }));
  } catch (e) {}
}

function loadPersistedCart() {
  try {
    var raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return;
    var parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items)) {
      cartItems = parsed.items;
    }
  } catch (e) {}
}

function getHistoryCutoffDateKey(daysToKeep) {
  var todayParts = getTodayDateKey().split("-");
  var d = new Date(Date.UTC(
    parseInt(todayParts[0], 10),
    parseInt(todayParts[1], 10) - 1,
    parseInt(todayParts[2], 10)
  ));
  // เก็บ 7 วัน (วันนี้ + ย้อนหลัง 6 วัน)
  d.setUTCDate(d.getUTCDate() - Math.max(0, daysToKeep - 1));
  var y = d.getUTCFullYear();
  var m = String(d.getUTCMonth() + 1).padStart(2, "0");
  var day = String(d.getUTCDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}

function persistAllHistory() {
  var cutoffDate = getHistoryCutoffDateKey(7);
  var today = getTodayDateKey();
  orderedItems = orderedItems.filter(function(item) {
    return (item.orderDate || today) >= cutoffDate;
  });
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify({
      items: orderedItems
    }));
  } catch (e) {}
}

function loadAllHistory() {
  var today = getTodayDateKey();
  var cutoffDate = getHistoryCutoffDateKey(7);
  try {
    var raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return;
    var parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items)) {
      var fallbackDate = parsed.date || today;
      var filtered = [];
      for (var i = 0; i < parsed.items.length; i++) {
        var it = parsed.items[i];
        if (!it.orderDate) {
          it.orderDate = fallbackDate;
        }
        if (it.orderDate >= cutoffDate) {
          filtered.push(it);
        }
      }
      var removedOld = filtered.length !== parsed.items.length;
      orderedItems = filtered;
      if (removedOld) {
        persistAllHistory();
      }
    }
  } catch (e) {}
}
function showThaiAlert(message, onClose) {
  document.getElementById('thaiModalMsg').innerText = message;
  modalCallback = onClose || null;
  document.getElementById('thaiModal').style.display = 'flex';
}

function closeThaiAlert() {
  document.getElementById('thaiModal').style.display = 'none';
  if (typeof modalCallback === 'function') {
    var cb = modalCallback;
    modalCallback = null;
    cb();
  }
}

document.addEventListener('gesturestart', function(e) {
  e.preventDefault();
});

function clearTakeawayPackSelection() {
  var packRadios = document.querySelectorAll('input[name="takeawayPack"]');
  for (var i = 0; i < packRadios.length; i++) {
    packRadios[i].checked = false;
  }
}

function updateTakeawayPackVisibility() {
  var packWrap = document.getElementById('takeawayPackWrap');
  var orderTypeEl = document.querySelector('input[name="orderType"]:checked');
  var orderType = orderTypeEl ? orderTypeEl.value : "";

  if (selectedMenuObj && selectedMenuObj.canAsDish && orderType === "กลับบ้าน") {
    packWrap.style.display = "block";
  } else {
    packWrap.style.display = "none";
    clearTakeawayPackSelection();
    hideInlineNotice('takeawayPackInlineNotice');
  }
}

function onOrderTypeChange() {
  hideInlineNotice('orderTypeInlineNotice');
  updateTakeawayPackVisibility();
  renderTakeawayOptions();
  updateFormQtyUnitLabel();
  var orderTypeEl = document.querySelector('input[name="orderType"]:checked');
  if (selectedMenuObj && selectedMenuObj.canAsDish && orderTypeEl && orderTypeEl.value === "กลับบ้าน") {
    scrollElementToCenter('takeawayPackWrap');
  } else {
    scrollElementToCenter('orderTypeSection');
  }
}

function onTakeawayPackChange() {
  hideInlineNotice('takeawayPackInlineNotice');
  updateFormQtyUnitLabel();
  scrollElementToCenter('takeawayPackWrap');
}

function onPortionSizeChange() {
  hideInlineNotice('sizeInlineNotice');
  scrollElementToCenter('sizeSection');
}

function updateFormQtyUI() {
  var disp = document.getElementById('formQtyDisplay');
  var minusBtn = document.getElementById('btnFormQtyMinus');
  if (disp) disp.innerText = currentQty;
  if (minusBtn) minusBtn.disabled = currentQty <= 1;
  updateFormQtyUnitLabel();
}

function changeFormQty(delta) {
  var next = currentQty + delta;
  if (next < 1) return;
  currentQty = next;
  updateFormQtyUI();
}

function updateEditModeUI() {
  var badgeEl = document.getElementById('selectedPreviewBadge');
  var addBtn = document.getElementById('addToCartBtn');
  var cancelEditBtn = document.getElementById('cancelEditBtn');
  var rerollBtn = document.getElementById('rerollInsideBtn');

  if (editingCartIndex !== -1) {
    if (badgeEl) badgeEl.innerText = "กำลังแก้ไขรายการในตะกร้า";
    if (addBtn) {
      addBtn.innerText = "บันทึกการแก้ไข";
      addBtn.classList.add('editing-mode');
    }
    if (cancelEditBtn) cancelEditBtn.style.display = 'block';
    if (rerollBtn) rerollBtn.style.display = 'none';
  } else {
    if (badgeEl) badgeEl.innerText = "เมนูที่เลือก";
    if (addBtn) {
      addBtn.innerText = "เพิ่มลงตะกร้า";
      addBtn.classList.remove('editing-mode');
    }
    if (cancelEditBtn) cancelEditBtn.style.display = 'none';
    if (rerollBtn) rerollBtn.style.display = 'inline-flex';
  }
}

function getSelectedIngredientsList(menuObj) {
  if (!menuObj) return [];
  var availableIngs = getVisibleIngredients(menuObj);
  var checkedEls = document.querySelectorAll('input[name="ingredientChoice"]:checked');
  var selectedIds = {};
  for (var i = 0; i < checkedEls.length; i++) {
    selectedIds[checkedEls[i].value] = true;
  }
  var ordered = [];
  for (var j = 0; j < availableIngs.length; j++) {
    var ing = availableIngs[j];
    if (selectedIds[ing.id]) {
      ordered.push(ing);
    }
  }
  return ordered;
}

function findMatchingSpecialCombo(menuObj, selectedIngs) {
  if (!menuObj || !Array.isArray(menuObj.specialCombos) || selectedIngs.length < 2) return null;
  var selIds = selectedIngs.map(function(x) { return x.id; });
  for (var i = 0; i < menuObj.specialCombos.length; i++) {
    var combo = menuObj.specialCombos[i];
    if (combo.ids.length === selIds.length) {
      var allMatch = true;
      for (var k = 0; k < combo.ids.length; k++) {
        if (selIds.indexOf(combo.ids[k]) === -1) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) return combo;
    }
  }
  return null;
}

function computeComposedDishName(menuObj, selectedIngs) {
  if (!menuObj) return "";
  var baseTitle = menuObj.name.replace(/\n/g, "");
  if (!selectedIngs || selectedIngs.length === 0) {
    return baseTitle;
  }

  var mainIngs = selectedIngs.filter(function(x) { return !x.isExtraSide; });
  var sideIngs = selectedIngs.filter(function(x) { return Boolean(x.isExtraSide); });
  var sideSuffix = sideIngs.length > 0 ? (" + " + sideIngs.map(function(s) { return s.label; }).join(" + ")) : "";

  if (mainIngs.length === 0) {
    return baseTitle + sideSuffix;
  }

  var special = findMatchingSpecialCombo(menuObj, mainIngs);
  if (special && special.label) {
    var specialTitle = special.label;
    if (specialTitle.indexOf("{BASE}") !== -1) {
      var noodleEl = document.querySelector('input[name="noodleType"]:checked');
      var sukiBase = noodleEl ? noodleEl.value : "สุกี้";
      specialTitle = specialTitle.replace("{BASE}", sukiBase);
    }
    return specialTitle + sideSuffix;
  }

  if (mainIngs.length === 1 && mainIngs[0].fullLabel) {
    return mainIngs[0].fullLabel + sideSuffix;
  }

  var ingText = mainIngs.map(function(x) { return x.label; }).join(" + ");

  if (menuObj.namePattern === "khao_garlic") {
    return "ข้าว" + ingText + "กระเทียม" + sideSuffix;
  }
  if (menuObj.namePattern === "suki") {
    var noodleEl = document.querySelector('input[name="noodleType"]:checked');
    var sukiBase = noodleEl ? noodleEl.value : "สุกี้";
    return sukiBase + ingText + sideSuffix;
  }
  if (menuObj.namePattern === "noodle_soup") {
    return "ก๋วยเตี๋ยว" + ingText + (menuObj.soupSuffix || "") + sideSuffix;
  }

  return baseTitle + ingText + sideSuffix;
}

function resolveStrictPreviewImageCandidates(menuObj, selectedIngs) {
  if (!menuObj) return [];
  var candidates = [];

  function pushUnique(src) {
    if (src && candidates.indexOf(src) === -1) {
      candidates.push(src);
    }
  }

  var mainIngs = (selectedIngs || []).filter(function(x) { return !x.isExtraSide; });

  if (mainIngs.length === 0) {
    pushUnique(menuObj.defaultImg);
    return candidates;
  }

  if (mainIngs.length === 1) {
    if (mainIngs[0] && mainIngs[0].img) {
      pushUnique(mainIngs[0].img);
    }
    pushUnique(menuObj.defaultImg);
    return candidates;
  }

  var special = findMatchingSpecialCombo(menuObj, mainIngs);
  if (special && special.img) {
    pushUnique(special.img);
  }

  if (menuObj.imgPrefix) {
    pushUnique("images/" + menuObj.imgPrefix + "-" + mainIngs[0].id + "-" + mainIngs[1].id + ".jpeg");
    pushUnique("images/" + menuObj.imgPrefix + "-" + mainIngs[1].id + "-" + mainIngs[0].id + ".jpeg");
  }

  pushUnique(menuObj.defaultImg);
  return candidates;
}

function setPreviewImageWithFallback(candidates, altText) {
  var thumbEl = document.getElementById('selectedPreviewThumb');
  if (!thumbEl) return;

  if (!candidates || candidates.length === 0) {
    currentPreviewImgUrl = "";
    thumbEl.classList.remove('has-image');
    thumbEl.innerHTML = "<span class='selected-preview-fallback'>" + escapeHtml(altText) + "</span>";
    return;
  }

  var idx = 0;
  function tryLoadNext() {
    if (idx >= candidates.length) {
      currentPreviewImgUrl = "";
      thumbEl.classList.remove('has-image');
      thumbEl.innerHTML = "<span class='selected-preview-fallback'>" + escapeHtml(altText) + "</span>";
      return;
    }
    var testSrc = candidates[idx];
    var probe = new Image();
    probe.onload = function() {
      thumbEl.classList.add('has-image');
      if (currentPreviewImgUrl !== testSrc || !thumbEl.querySelector('img')) {
        currentPreviewImgUrl = testSrc;
        thumbEl.innerHTML = "";
        var img = document.createElement('img');
        img.src = testSrc;
        img.alt = altText;
        thumbEl.appendChild(img);
      } else {
        var existingImg = thumbEl.querySelector('img');
        if (existingImg) existingImg.alt = altText;
      }
    };
    probe.onerror = function() {
      idx++;
      tryLoadNext();
    };
    probe.src = testSrc;
  }

  tryLoadNext();
}

function fitSingleLineText(el, basePx, minPx) {
  if (!el) return;
  el.style.fontSize = basePx + "px";
  var currentPx = basePx;
  while (el.scrollWidth > el.clientWidth + 1 && currentPx > minPx) {
    currentPx -= 0.5;
    el.style.fontSize = currentPx + "px";
  }
}

function updateDynamicMenuPreview() {
  if (!selectedMenuObj) return;
  var titleEl = document.getElementById('selectedPreviewTitle');
  var selectedIngs = getSelectedIngredientsList(selectedMenuObj);
  var composedName = computeComposedDishName(selectedMenuObj, selectedIngs);

  var displayTitle = composedName;
  if (selectedMenuObj.hasNoodle && selectedMenuObj.id !== "suki") {
    var noodleEl = document.querySelector('input[name="noodleType"]:checked');
    if (noodleEl && noodleEl.value) {
      displayTitle += " (" + noodleEl.value + ")";
    }
  }

  if (titleEl) {
    titleEl.innerText = displayTitle;
    fitSingleLineText(titleEl, 17, 11.5);
  }

  if (adminConfig.showMenuImages !== false) {
    var candidates = resolveStrictPreviewImageCandidates(selectedMenuObj, selectedIngs);
    setPreviewImageWithFallback(candidates, displayTitle);
  } else {
    setPreviewImageWithFallback([], displayTitle);
  }
}

function updateIngredientLockStates() {
  if (!selectedMenuObj) return;
  var selectedIngs = getSelectedIngredientsList(selectedMenuObj);

  var includedMap = {};
  for (var s = 0; s < selectedIngs.length; s++) {
    if (Array.isArray(selectedIngs[s].includes)) {
      for (var inc = 0; inc < selectedIngs[s].includes.length; inc++) {
        includedMap[selectedIngs[s].includes[inc]] = true;
      }
    }
  }

  var labels = document.querySelectorAll('#ingredientOptions .chip');
  for (var i = 0; i < labels.length; i++) {
    var inp = labels[i].querySelector('input[name="ingredientChoice"]');
    if (!inp) continue;

    if (labels[i].classList.contains('is-out-of-stock')) {
      inp.disabled = true;
      continue;
    }

    labels[i].classList.remove('is-dimmed', 'is-included-preview');
    inp.disabled = false;

    if (!inp.checked && includedMap[inp.value]) {
      labels[i].classList.add('is-included-preview');
    }
  }
}

function autoSwitchComboChipIfMatched() {
  if (!selectedMenuObj || !Array.isArray(selectedMenuObj.ingredients)) return;
  var checkedNow = Array.prototype.slice.call(document.querySelectorAll('input[name="ingredientChoice"]:checked')).filter(function(el) {
    return el.getAttribute('data-extra-side') !== "1";
  });
  if (checkedNow.length < 2) return;

  var checkedIds = checkedNow.map(function(el) { return el.value; });

  for (var i = 0; i < selectedMenuObj.ingredients.length; i++) {
    var candidateIng = selectedMenuObj.ingredients[i];
    if (!candidateIng.singleSelect || !Array.isArray(candidateIng.includes) || candidateIng.includes.length < 2) {
      continue;
    }
    if (candidateIng.includes.length === checkedIds.length) {
      var isExactMatch = candidateIng.includes.every(function(reqId) {
        return checkedIds.indexOf(reqId) !== -1;
      });
      if (isExactMatch) {
        var targetComboInput = document.querySelector('input[name="ingredientChoice"][value="' + candidateIng.id + '"]');
        if (targetComboInput && !targetComboInput.disabled) {
          for (var k = 0; k < checkedNow.length; k++) {
            checkedNow[k].checked = false;
          }
          targetComboInput.checked = true;
        }
        break;
      }
    }
  }
}

function onIngredientToggle(changedInput) {
  if (!selectedMenuObj) return;
  hideInlineNotice('ingredientInlineNotice');
  var maxMix = selectedMenuObj.maxMix || 1;
  var ingId = changedInput.value;
  var changedGroup = changedInput.getAttribute('data-group') || "";
  var requiresId = changedInput.getAttribute('data-requires') || "";
  var isSingleBtn = changedInput.getAttribute('data-single') === "1";
  var isExtraSide = changedInput.getAttribute('data-extra-side') === "1";

  if (!isExtraSide) {
    if (maxMix === 1 || isSingleBtn) {
      if (changedInput.checked) {
        var allChecks = document.querySelectorAll('input[name="ingredientChoice"]');
        for (var i = 0; i < allChecks.length; i++) {
          if (allChecks[i] !== changedInput && allChecks[i].getAttribute('data-extra-side') !== "1") {
            allChecks[i].checked = false;
          }
        }
      }
    } else {
      if (changedInput.checked) {
        var singleChecks = document.querySelectorAll('input[name="ingredientChoice"][data-single="1"]:checked');
        for (var s = 0; s < singleChecks.length; s++) {
          singleChecks[s].checked = false;
        }

        var prevChecked = document.querySelectorAll('input[name="ingredientChoice"]:checked');
        for (var p = 0; p < prevChecked.length; p++) {
          if (prevChecked[p] === changedInput) continue;
          if (prevChecked[p].getAttribute('data-extra-side') !== "1") {
            var prevGroup = prevChecked[p].getAttribute('data-group') || "";
            if (!changedGroup || prevGroup !== changedGroup) {
              prevChecked[p].checked = false;
            }
          }
        }

        if (requiresId) {
          var reqInput = document.querySelector('input[name="ingredientChoice"][value="' + requiresId + '"]');
          if (reqInput && !reqInput.checked && !reqInput.disabled) {
            reqInput.checked = true;
          }
        }

        var checkedMainNow = Array.prototype.slice.call(document.querySelectorAll('input[name="ingredientChoice"]:checked')).filter(function(el) {
          return el.getAttribute('data-extra-side') !== "1";
        });
        if (checkedMainNow.length > maxMix) {
          for (var r = 0; r < checkedMainNow.length; r++) {
            if (checkedMainNow[r] !== changedInput && checkedMainNow[r].value !== requiresId) {
              checkedMainNow[r].checked = false;
              var remainingMain = Array.prototype.slice.call(document.querySelectorAll('input[name="ingredientChoice"]:checked')).filter(function(el) {
                return el.getAttribute('data-extra-side') !== "1";
              });
              if (remainingMain.length <= maxMix) {
                break;
              }
            }
          }
        }

        autoSwitchComboChipIfMatched();
      } else {
        var dependentInputs = document.querySelectorAll('input[name="ingredientChoice"][data-requires="' + ingId + '"]');
        for (var d = 0; d < dependentInputs.length; d++) {
          dependentInputs[d].checked = false;
        }
      }
    }
  }

  updateIngredientLockStates();
  updateDynamicMenuPreview();
  scrollElementToCenter('ingredientSection');
}

function renderIngredientOptions(menuObj) {
  var section = document.getElementById('ingredientSection');
  var titleEl = document.getElementById('ingredientTitle');
  var container = document.getElementById('ingredientOptions');

  var visibleIngs = getVisibleIngredients(menuObj);

  if (!menuObj || visibleIngs.length === 0 || menuObj.maxMix === 0) {
    section.style.display = "none";
    container.innerHTML = "";
    container.classList.remove('ingredient-grid-2', 'ingredient-grid-3');
    return;
  }

  if (menuObj.ingredientTitle) {
    titleEl.innerText = menuObj.ingredientTitle;
    titleEl.style.display = "block";
  } else {
    titleEl.innerText = "";
    titleEl.style.display = "none";
  }

  container.innerHTML = "";
  container.classList.remove('ingredient-grid-2', 'ingredient-grid-3');
  container.classList.add(visibleIngs.length <= 4 ? 'ingredient-grid-2' : 'ingredient-grid-3');

  for (var i = 0; i < visibleIngs.length; i++) {
    var ing = visibleIngs[i];
    var blockedByKaicheek = isIngredientBlockedByKaicheek(ing);
    var outOfStock = isIngredientOutOfStockForMenu(menuObj.id, ing);
    var label = document.createElement('label');
    label.className = 'chip' + (ing.wide ? ' ingredient-chip-wide' : '') + (outOfStock ? ' is-out-of-stock' : '');

    var input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'ingredientChoice';
    input.value = ing.id;
    if (ing.group) input.setAttribute('data-group', ing.group);
    if (ing.requires) input.setAttribute('data-requires', ing.requires);
    if (ing.singleSelect) input.setAttribute('data-single', '1');
    if (ing.isExtraSide) input.setAttribute('data-extra-side', '1');
    if (outOfStock) input.disabled = true;

    input.onchange = function() {
      onIngredientToggle(this);
    };

    label.appendChild(input);
    label.appendChild(document.createTextNode(" " + (ing.chipLabel || ing.label)));
    if (outOfStock) {
      var badge = document.createElement('span');
      badge.className = 'out-of-stock-tag';
      badge.innerText = blockedByKaicheek ? 'งด' : 'หมด';
      label.appendChild(badge);
    }
    container.appendChild(label);
  }

  section.style.display = "block";
}

function renderNoodleOptions(menuObj) {
  var section = document.getElementById('noodleTypeSection');
  var titleEl = section.querySelector('.section-title');
  var container = document.getElementById('noodleOptions');

  if (!menuObj || !menuObj.hasNoodle) {
    section.style.display = "none";
    container.innerHTML = "";
    container.classList.remove('noodle-row-2', 'noodle-row-3', 'noodle-grid-6');
    return;
  }

  var customTitle = menuObj.noodleTitle || "เลือกเส้น";
  titleEl.innerText = customTitle;

  var options = menuObj.noodleOptions || DEFAULT_NOODLES;
  container.innerHTML = "";
  container.classList.remove('noodle-row-2', 'noodle-row-3', 'noodle-grid-6');

  if (options.length === 2) {
    container.classList.add('noodle-row-2');
  } else if (options.length === 3) {
    container.classList.add('noodle-row-3');
  } else if (options.length >= 5) {
    container.classList.add('noodle-grid-6');
  }

  for (var i = 0; i < options.length; i++) {
    var label = document.createElement('label');
    label.className = 'chip';
    var input = document.createElement('input');
    input.type = 'radio';
    input.name = 'noodleType';
    input.value = options[i];
    input.onchange = function() {
      hideInlineNotice('noodleInlineNotice');
      updateDynamicMenuPreview();
      scrollElementToCenter('noodleTypeSection');
    };

    label.appendChild(input);
    label.appendChild(document.createTextNode(" " + options[i]));
    container.appendChild(label);
  }

  section.style.display = "block";
}

function renderToppingOptions() {
  var section = document.getElementById('toppingSection');
  var titleEl = document.getElementById('toppingTitle');
  var container = document.getElementById('toppingOptions');

  var tType = selectedMenuObj ? selectedMenuObj.toppingType : "rice_egg";

  if (tType === "none") {
    section.style.display = "none";
    container.innerHTML = "";
    return;
  }

  container.innerHTML = "";
  var items = [];
  var isSingleEgg = false;

  if (tType === "rice_egg") {
    titleEl.innerText = "ท็อปปิ้ง";
    items = ["ไข่ดาวสุก", "ไข่ดาวไม่สุก", "ไข่เจียว"];
    isSingleEgg = true;
  }

  for (var i = 0; i < items.length; i++) {
    var label = document.createElement('label');
    label.className = 'chip';
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'addon';
    input.value = items[i];
    if (isSingleEgg) {
      input.className = 'egg-option';
      input.onchange = function() {
        selectOnlyOneEgg(this);
        scrollElementToCenter('toppingSection');
      };
    }
    label.appendChild(input);
    label.appendChild(document.createTextNode(" " + items[i]));
    container.appendChild(label);
  }

  section.style.display = "block";
}

function syncMenuSpecificCard() {
  var card = document.getElementById('menuSpecificCard');
  var previewHeader = document.getElementById('selectedPreviewHeader');
  var subIds = [
    'ingredientSection',
    'noodleTypeSection',
    'spicySection',
    'kapraoOptionSection',
    'toppingSection'
  ];

  var visibleCount = 0;
  for (var i = 0; i < subIds.length; i++) {
    var el = document.getElementById(subIds[i]);
    if (el.style.display === 'block') {
      if (visibleCount === 0) {
        el.classList.remove('has-divider');
      } else {
        el.classList.add('has-divider');
      }
      visibleCount++;
    } else {
      el.classList.remove('has-divider');
    }
  }

  if (selectedMenuObj) {
    card.style.display = 'block';
    if (visibleCount === 0) {
      previewHeader.classList.add('no-sub-options');
    } else {
      previewHeader.classList.remove('no-sub-options');
    }
  } else {
    card.style.display = 'none';
  }
}

function renderTakeawayOptions() {
  var section = document.getElementById('takeawaySection');
  var container = document.getElementById('takeawayOptions');
  var orderTypeEl = document.querySelector('input[name="orderType"]:checked');
  var orderType = orderTypeEl ? orderTypeEl.value : "";
  var cType = selectedMenuObj ? selectedMenuObj.condimentType : "rice";

  if (!selectedMenuObj || orderType !== "กลับบ้าน" || cType === "skip") {
    section.style.display = "none";
    container.innerHTML = "";
    return;
  }

  var options = [];

  if (cType === "rice") {
    options.push("ไม่รับน้ำปลาพริก", "ไม่รับช้อน");
  } else if (cType === "noodle_only") {
    options.push("ไม่รับเครื่องปรุง");
  }

  container.innerHTML = "";
  for (var i = 0; i < options.length; i++) {
    var label = document.createElement('label');
    label.className = 'chip';
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'takeawayExtra';
    input.value = options[i];
    input.onchange = function() {
      scrollElementToCenter('takeawaySection');
    };
    label.appendChild(input);
    label.appendChild(document.createTextNode(" " + options[i]));
    container.appendChild(label);
  }
  section.style.display = "block";
}

function selectOnlyOneEgg(clickedEl) {
  var eggs = document.querySelectorAll('.egg-option');
  for (var i = 0; i < eggs.length; i++) {
    if (eggs[i] !== clickedEl) {
      eggs[i].checked = false;
    }
  }
}

function getCartCountForMenuId(menuId) {
  var count = 0;
  for (var i = 0; i < cartItems.length; i++) {
    if (cartItems[i].options && cartItems[i].options.menuId === menuId) {
      count += (cartItems[i].qty || 1);
    }
  }
  return count;
}

function renderMenuGrid() {
  var grid = document.getElementById('menuGrid');
  grid.innerHTML = "";
  var matchedEntries = [];

  for (var i = 0; i < MENU_LIST.length; i++) {
    var item = MENU_LIST[i];
    var inCategory = (currentCategory === "all") ||
      (Array.isArray(item.cats) ? item.cats.indexOf(currentCategory) !== -1 : item.cat === currentCategory);
    if (!inCategory) continue;

    matchedEntries.push({
      item: item,
      origIndex: i,
      isAvailable: isMenuAvailableToday(item)
    });
  }

  matchedEntries.sort(function(a, b) {
    if (a.isAvailable !== b.isAvailable) {
      return a.isAvailable ? -1 : 1;
    }
    return a.origIndex - b.origIndex;
  });

  for (var m = 0; m < matchedEntries.length; m++) {
    var item = matchedEntries[m].item;
    var enabledByAdmin = isMenuEnabledByAdmin(item);
    var availableToday = matchedEntries[m].isAvailable;
    var isSelected = availableToday && selectedMenuObj && selectedMenuObj.id === item.id;
    var inCartCount = getCartCountForMenuId(item.id);
    var isLastClosed = !selectedMenuObj && availableToday && lastClosedMenuName && item.name === lastClosedMenuName;

    var card = document.createElement('div');
    card.className = 'menu-card' +
      (isSelected ? ' selected' : '') +
      (!selectedMenuObj && inCartCount > 0 ? ' has-in-cart' : '') +
      (isLastClosed && inCartCount === 0 ? ' is-last-selected' : '') +
      (!availableToday ? ' unavailable-day' : '');
    card.setAttribute('data-menu-name', item.name);

    if (availableToday) {
      card.onclick = (function(name) {
        return function() { selectMenu(name); };
      })(item.name);
    }

    if (!enabledByAdmin) {
      var closedBadge = document.createElement('span');
      closedBadge.className = 'menu-day-badge is-closed-badge';
      closedBadge.innerText = "หมดชั่วคราว";
      card.appendChild(closedBadge);
    } else if (Array.isArray(item.allowedDays) && item.allowedDays.length > 0) {
      var badge = document.createElement('span');
      badge.className = 'menu-day-badge is-mcd-yellow';
      badge.innerText = "เมนูพิเศษ";
      card.appendChild(badge);
    }

    if (!selectedMenuObj && inCartCount > 0) {
      var cartBadge = document.createElement('span');
      cartBadge.className = 'menu-cart-badge';
      cartBadge.innerText = "เลือกแล้ว ×" + inCartCount;
      card.appendChild(cartBadge);
    } else if (isLastClosed) {
      var lastBadge = document.createElement('span');
      lastBadge.className = 'menu-last-badge';
      lastBadge.innerText = "เลือกล่าสุด";
      card.appendChild(lastBadge);
    }

    var thumb = document.createElement('div');
    thumb.className = 'menu-thumb';

    if (adminConfig.showMenuImages !== false) {
      var img = document.createElement('img');
      img.src = item.defaultImg;
      img.alt = item.name;
      img.onerror = (function(menuName, container) {
        return function() {
          container.innerHTML = "<span class='menu-fallback-text'>" + escapeHtml(menuName) + "</span>";
        };
      })(item.name, thumb);

      thumb.appendChild(img);
    } else {
      thumb.innerHTML = "<span class='menu-fallback-text'>" + escapeHtml(item.name) + "</span>";
    }

    card.appendChild(thumb);

    var label = document.createElement('div');
    label.className = 'menu-card-name';
    label.innerText = item.name;

    card.appendChild(label);
    grid.appendChild(card);
    fitSingleLineText(label, 14.5, 11);
  }

  if (matchedEntries.length === 0) {
    var emptyDiv = document.createElement('div');
    emptyDiv.className = 'empty-menu-msg';
    emptyDiv.innerText = 'ไม่มีรายการเมนูในหมวดนี้จ้า';
    grid.appendChild(emptyDiv);
  }
}

function filterCategory(cat, btnEl) {
  var keepScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
  var grid = document.getElementById('menuGrid');
  if (grid) {
    grid.style.minHeight = grid.offsetHeight + 'px';
  }

  currentCategory = cat;
  hideInlineNotice('menuBrowserNotice');
  var btns = document.querySelectorAll('.cat-btn');
  for (var i = 0; i < btns.length; i++) {
    btns[i].classList.remove('active');
  }
  if (btnEl) btnEl.classList.add('active');
  renderMenuGrid();

  window.scrollTo({ top: keepScrollY, behavior: 'auto' });
  requestAnimationFrame(function() {
    if (grid) {
      grid.style.minHeight = '';
    }
    window.scrollTo({ top: keepScrollY, behavior: 'auto' });
  });
}

function clearAllOptionSelections() {
  currentQty = 1;
  updateFormQtyUI();
  currentPreviewImgUrl = "";
  document.getElementById('note').value = "";
  hideAllInlineNotices();

  var orderRadios = document.querySelectorAll('#menuSubOptions input[name="orderType"]');
  for (var o = 0; o < orderRadios.length; o++) {
    orderRadios[o].checked = false;
  }

  clearTakeawayPackSelection();
  document.getElementById('takeawayPackWrap').style.display = "none";

  var sizeRadios = document.querySelectorAll('#menuSubOptions input[name="portionSize"]');
  for (var s = 0; s < sizeRadios.length; s++) {
    sizeRadios[s].checked = false;
  }

  document.getElementById('defaultSpicy').checked = true;

  var noodleRadios = document.querySelectorAll('#menuSubOptions input[name="noodleType"]');
  for (var n = 0; n < noodleRadios.length; n++) {
    noodleRadios[n].checked = false;
  }

  var allChecks = document.querySelectorAll('#menuSubOptions input[type="checkbox"]:checked');
  for (var i = 0; i < allChecks.length; i++) {
    allChecks[i].checked = false;
  }
}

function deselectMenuToInitial(scrollToMenuStart, clearLastHighlight) {
  if (clearLastHighlight) {
    lastClosedMenuName = "";
  } else if (selectedMenuObj) {
    lastClosedMenuName = selectedMenuObj.name;
  }

  selectedMenuObj = null;
  editingCartIndex = -1;
  document.body.classList.remove("customizing-menu");
  updateEditModeUI();
  clearAllOptionSelections();

  var subWrap = document.getElementById('menuSubOptions');
  subWrap.style.display = 'none';
  document.getElementById('menuSpecificCard').style.display = 'none';
  document.getElementById('ingredientSection').style.display = 'none';
  document.getElementById('noodleTypeSection').style.display = 'none';
  document.getElementById('spicySection').style.display = 'none';
  document.getElementById('kapraoOptionSection').style.display = 'none';
  document.getElementById('toppingSection').style.display = 'none';
  document.getElementById('takeawaySection').style.display = 'none';

  if (!isCartFocusMode) {
    setTopSectionsHidden(false);
  }
  renderMenuGrid();
  renderCart();

  if (scrollToMenuStart && !isCartFocusMode) {
    var menuAnchor = document.getElementById('menuSectionAnchor');
    if (menuAnchor) {
      var topY = menuAnchor.getBoundingClientRect().top + window.pageYOffset - 10;
      window.scrollTo({ top: Math.max(0, topY), behavior: 'auto' });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  if (returnToCartAfterEdit) {
    returnToCartAfterEdit = false;
    openCartFocusView();
  }
}

function jumpToCartBox() {
  openCartFocusView();
}

function openMenuCustomization(targetObj, isEditMode) {
  isCartFocusMode = false;
  document.body.classList.remove("cart-focus-mode");
  document.body.classList.add("customizing-menu");
  var focusBar = document.getElementById("cartFocusBar");
  if (focusBar) focusBar.style.display = "none";

  selectedMenuObj = targetObj;
  lastClosedMenuName = targetObj ? targetObj.name : "";
  if (!isEditMode) {
    editingCartIndex = -1;
  }
  updateEditModeUI();
  clearAllOptionSelections();
  updateFormQtyUnitLabel();

  setTopSectionsHidden(true);

  document.getElementById('menuSubOptions').style.display = 'block';
  renderCart();

  renderIngredientOptions(selectedMenuObj);
  renderNoodleOptions(selectedMenuObj);
  updateDynamicMenuPreview();

  var spicySec = document.getElementById('spicySection');
  if (selectedMenuObj.spicy) {
    spicySec.style.display = 'block';
  } else {
    spicySec.style.display = 'none';
  }

  var kapraoSec = document.getElementById('kapraoOptionSection');
  if (selectedMenuObj.isKaprao) {
    kapraoSec.style.display = 'block';
  } else {
    kapraoSec.style.display = 'none';
  }

  renderToppingOptions();
  syncMenuSpecificCard();

  if (!isEditMode) {
    var defaultOrderType = "";
    if (qrScanMode === "table") {
      defaultOrderType = "ทานที่ร้าน";
    }
    if (defaultOrderType) {
      var autoRadio = document.querySelector('input[name="orderType"][value="' + defaultOrderType + '"]');
      if (autoRadio) {
        autoRadio.checked = true;
      }
    }
  }

  updateTakeawayPackVisibility();

  var hasSize = selectedMenuObj.hasSize !== false;
  document.getElementById('sizeSection').style.display = hasSize ? 'block' : 'none';

  renderTakeawayOptions();
  updateFormQtyUnitLabel();

  window.scrollTo({ top: 0, behavior: 'auto' });
}

function selectMenu(name) {
  if (getEffectiveShopClosed()) return;
  hideInlineNotice('menuBrowserNotice');
  var targetObj = findMenuByName(name);
  if (!targetObj) return;

  if (!isMenuAvailableToday(targetObj)) {
    return;
  }

  openMenuCustomization(targetObj, false);
}

function editCartItem(index, ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  var item = cartItems[index];
  if (!item) return;

  var targetObj = null;
  if (item.options && item.options.menuId) {
    for (var m = 0; m < MENU_LIST.length; m++) {
      if (MENU_LIST[m].id === item.options.menuId) {
        targetObj = MENU_LIST[m];
        break;
      }
    }
  }
  if (!targetObj) {
    targetObj = findMenuByName(item.baseMenu || item.menu);
  }
  if (!targetObj) {
    showInlineNotice('cartInlineNotice', 'ไม่พบข้อมูลเมนูนี้สำหรับแก้ไขจ้า', 'cartBox');
    return;
  }

  editingCartIndex = index;
  returnToCartAfterEdit = true;
  openMenuCustomization(targetObj, true);

  var opts = item.options || {};

  if (Array.isArray(opts.ingredientIds)) {
    for (var g = 0; g < opts.ingredientIds.length; g++) {
      var ingChk = document.querySelector('input[name="ingredientChoice"][value="' + opts.ingredientIds[g] + '"]');
      if (ingChk && !ingChk.disabled) ingChk.checked = true;
    }
    updateIngredientLockStates();
  }

  if (opts.noodleType) {
    var noodleRadio = document.querySelector('input[name="noodleType"][value="' + opts.noodleType + '"]');
    if (noodleRadio) noodleRadio.checked = true;
  }

  if (opts.spicy) {
    var spicyRadio = document.querySelector('input[name="spicy"][value="' + opts.spicy + '"]');
    if (spicyRadio) spicyRadio.checked = true;
  }

  if (Array.isArray(opts.kapraoVegs)) {
    for (var v = 0; v < opts.kapraoVegs.length; v++) {
      var vegChk = document.querySelector('input[name="kapraoVeg"][value="' + opts.kapraoVegs[v] + '"]');
      if (vegChk) vegChk.checked = true;
    }
  }

  if (Array.isArray(opts.addons)) {
    for (var a = 0; a < opts.addons.length; a++) {
      var addonChk = document.querySelector('input[name="addon"][value="' + opts.addons[a] + '"]');
      if (addonChk) addonChk.checked = true;
    }
  }

  var oType = opts.orderType || (item.menuLabel && item.menuLabel.indexOf("กลับบ้าน") !== -1 ? "กลับบ้าน" : "ทานที่ร้าน");
  var orderRadio = document.querySelector('input[name="orderType"][value="' + oType + '"]');
  if (orderRadio) {
    orderRadio.checked = true;
    updateTakeawayPackVisibility();
    renderTakeawayOptions();
  }

  if (opts.packType) {
    var packRadio = document.querySelector('input[name="takeawayPack"][value="' + opts.packType + '"]');
    if (packRadio) packRadio.checked = true;
  }

  if (opts.portionSize) {
    var sizeRadio = document.querySelector('input[name="portionSize"][value="' + opts.portionSize + '"]');
    if (sizeRadio) sizeRadio.checked = true;
  }

  if (Array.isArray(opts.takeawayExtras)) {
    for (var t = 0; t < opts.takeawayExtras.length; t++) {
      var tkChk = document.querySelector('input[name="takeawayExtra"][value="' + opts.takeawayExtras[t] + '"]');
      if (tkChk) tkChk.checked = true;
    }
  }

  document.getElementById('note').value = (item.note && item.note !== "-") ? item.note : "";
  currentQty = item.qty || 1;
  updateFormQtyUI();

  updateDynamicMenuPreview();
  renderCart();
}

function removeCartItem(index, ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  var keepScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
  if (!cartItems[index]) return;
  if (editingCartIndex === index) {
    deselectMenuToInitial(false, false);
  } else if (editingCartIndex > index) {
    editingCartIndex -= 1;
  }
  cartItems.splice(index, 1);
  persistCart();
  renderMenuGrid();
  renderCart();
  window.scrollTo({ top: keepScrollY, behavior: 'auto' });
}

function clearAllCartItems(ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  var keepScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
  cartItems = [];
  editingCartIndex = -1;
  persistCart();
  renderMenuGrid();
  renderCart();
  window.scrollTo({ top: keepScrollY, behavior: 'auto' });
}

function updateCartItemQty(index, delta, ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  if (!cartItems[index]) return;
  var keepScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;

  var currentItemQty = cartItems[index].qty || 1;
  var nextQty = currentItemQty + delta;

  if (nextQty < 1) {
    return;
  }

  cartItems[index].qty = nextQty;
  if (editingCartIndex === index && selectedMenuObj) {
    currentQty = nextQty;
    updateFormQtyUI();
  }

  persistCart();
  renderCart();
  renderMenuGrid();

  window.scrollTo({ top: keepScrollY, behavior: 'auto' });
  requestAnimationFrame(function() {
    window.scrollTo({ top: keepScrollY, behavior: 'auto' });
  });
}

function initApp() {
  isCartFocusMode = false;
  hasScrolledDownOnce = false;
  allowUnlockDockOnScroll = false;
  document.body.classList.remove("cart-focus-mode", "customizing-menu");
  var cartBox = document.getElementById('cartBox');
  if (cartBox) cartBox.style.display = 'none';
  var focusBar = document.getElementById('cartFocusBar');
  if (focusBar) focusBar.style.display = 'none';

  loadAdminConfig();
  applyStoreTheme(adminConfig.appTheme || "green");
  applyShowMenuImagesUI(adminConfig.showMenuImages !== false);
  updateStoreSoundUI();
  setupWelcomeTapOverlay();
  setupPullToRefresh();
  setupDockAutoHideOnScroll();
  initPromoCarousel();
  loadCustomerState();

  loadPersistedCart();
  loadAllHistory();
  renderCart();

  renderMenuGrid();
  applyShopClosedUI();
  flushPendingOrders(true);

  syncAdminConfigFromServer();
  startAdminConfigPolling();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}

document.addEventListener("visibilitychange", function() {
  if (!document.hidden) {
    resetPullRefreshVisualAndState();
    if (!userMutedStoreSound) {
      ensureStoreAudioContextAwake(function(ctx) {
        if (ctx && ctx.state !== 'running') {
          try {
            if (sharedAudioCtx && typeof sharedAudioCtx.close === 'function') {
              sharedAudioCtx.close().catch(function() {});
            }
          } catch (e) {}
          sharedAudioCtx = null;
          ensureStoreAudioContextAwake(null);
        }
      });
    }
    syncAdminConfigFromFirebase();
    applyShopClosedUI();
    flushPendingOrders(true);
    renderMenuGrid();
    renderCart();
    if (!selectedMenuObj && !getEffectiveShopClosed() && !isCartFocusMode) startPromoAutoPlay();
  } else {
    stopPromoAutoPlay();
  }
});

function resetFormInputs() {
  deselectMenuToInitial(false, true);
}

function buildDishCoreLabel(params) {
  var parts = [params.composedMenuName];
  if (params.noodleType && params.menuId !== "suki") {
    parts.push("(" + params.noodleType + ")");
  }
  if (params.kapraoVegs.length > 0) parts.push(params.kapraoVegs.join(" "));
  if (params.hasSpicy) parts.push(params.spicy);
  if (params.addons.length > 0) parts.push("+ " + params.addons.join(" + "));
  if (params.packType) parts.push("(" + params.packType + ")");
  if (params.hasSize) parts.push("(" + params.portionSize + ")");
  return parts.join(" ");
}

function buildOrderTypeSuffix(params) {
  var suffix = params.orderType || "";
  if (params.takeawayExtras && params.takeawayExtras.length > 0) {
    suffix += " (" + params.takeawayExtras.join(", ") + ")";
  }
  return suffix;
}

function buildMenuBaseLabel(params) {
  var core = buildDishCoreLabel(params);
  var suffix = buildOrderTypeSuffix(params);
  return core + " · " + suffix;
}

function buildDetailBaseLabel(params) {
  var detailParts = [params.orderType];
  if (params.packType) detailParts.push(params.packType);
  detailParts.push(params.portionSize);
  if (params.ingredientLabels.length > 0) detailParts.push(params.ingredientLabels.join(" + "));
  if (params.noodleType) detailParts.push(params.noodleType);
  if (params.kapraoVegs.length > 0) detailParts.push(params.kapraoVegs.join(", "));
  if (params.hasSpicy) detailParts.push(params.spicy);
  if (params.addons.length > 0) detailParts.push(params.addons.join(", "));
  if (params.takeawayExtras.length > 0) detailParts.push(params.takeawayExtras.join(", "));
  return detailParts.join(" | ");
}

function addToCart() {
  hideAllInlineNotices();
  if (!selectedMenuObj) {
    showInlineNotice('menuBrowserNotice', 'กรุณาเลือกเมนูอาหารก่อนจ้า', 'menuSectionAnchor');
    return;
  }

  if (!isMenuAvailableToday(selectedMenuObj)) {
    deselectMenuToInitial(true, true);
    return;
  }

  var visibleIngs = getVisibleIngredients(selectedMenuObj);
  var selectedIngs = getSelectedIngredientsList(selectedMenuObj);
  var mainSelectedIngs = selectedIngs.filter(function(x) { return !x.isExtraSide; });
  if (visibleIngs.length > 0 && selectedMenuObj.maxMix !== 0 && !selectedMenuObj.optionalIngredient) {
    if (mainSelectedIngs.length === 0) {
      showInlineNotice('ingredientInlineNotice', 'กรุณาเลือกวัตถุดิบก่อนจ้า', 'ingredientSection');
      return;
    }
  }

  var noodleType = "";
  if (selectedMenuObj.hasNoodle) {
    var noodleEl = document.querySelector('input[name="noodleType"]:checked');
    if (!noodleEl) {
      var promptLabel = selectedMenuObj.noodleTitle || "เลือกเส้น";
      showInlineNotice('noodleInlineNotice', 'กรุณา' + promptLabel + 'ก่อนจ้า', 'noodleTypeSection');
      return;
    }
    noodleType = noodleEl.value;
  }

  var hasSize = selectedMenuObj.hasSize !== false;
  var sizeEl = document.querySelector('input[name="portionSize"]:checked');
  if (hasSize && !sizeEl) {
    showInlineNotice('sizeInlineNotice', 'กรุณาเลือกขนาด (ธรรมดา / พิเศษ) ก่อนจ้า', 'sizeSection');
    return;
  }
  var portionSize = (hasSize && sizeEl) ? sizeEl.value : "ธรรมดา";

  var orderTypeEl = document.querySelector('input[name="orderType"]:checked');
  if (!orderTypeEl) {
    showInlineNotice('orderTypeInlineNotice', 'กรุณาเลือกรูปแบบการสั่ง\n(ทานที่ร้าน / กลับบ้าน) ก่อนจ้า', 'orderTypeSection');
    return;
  }
  var orderType = orderTypeEl.value;

  var packType = "";
  if (selectedMenuObj.canAsDish && orderType === "กลับบ้าน") {
    var packEl = document.querySelector('input[name="takeawayPack"]:checked');
    if (!packEl) {
      showInlineNotice('takeawayPackInlineNotice', 'กรุณาเลือก ใส่กล่องราดข้าว หรือ สั่งเป็นกับข้าว ก่อนจ้า', 'takeawayPackWrap');
      return;
    }
    packType = packEl.value;
  }

  var noteInputEl = document.getElementById('note');
  if (sanitizeProfanityInput(noteInputEl, 'noteInlineNotice', 'noteSection', 'หมายเหตุ')) {
    return;
  }

  var composedMenuName = computeComposedDishName(selectedMenuObj, selectedIngs);
  var imgCandidates = resolveStrictPreviewImageCandidates(selectedMenuObj, selectedIngs);
  var primaryImg = currentPreviewImgUrl || (imgCandidates.length > 0 ? imgCandidates[0] : selectedMenuObj.defaultImg);

  var kapraoVegs = [];
  if (selectedMenuObj.isKaprao) {
    var vegEls = document.querySelectorAll('input[name="kapraoVeg"]:checked');
    for (var v = 0; v < vegEls.length; v++) {
      kapraoVegs.push(vegEls[v].value);
    }
  }

  var hasSpicy = Boolean(selectedMenuObj.spicy);
  var spicyEl = document.querySelector('input[name="spicy"]:checked');
  var spicy = spicyEl ? spicyEl.value : "เผ็ดปกติ";

  var addonEls = document.querySelectorAll('input[name="addon"]:checked');
  var addons = [];
  for (var i = 0; i < addonEls.length; i++) {
    addons.push(addonEls[i].value);
  }

  var takeawayEls = document.querySelectorAll('input[name="takeawayExtra"]:checked');
  var takeawayExtras = [];
  for (var t = 0; t < takeawayEls.length; t++) {
    takeawayExtras.push(takeawayEls[t].value);
  }

  var itemParams = {
    menuId: selectedMenuObj.id,
    composedMenuName: composedMenuName,
    ingredientIds: selectedIngs.map(function(x) { return x.id; }),
    ingredientLabels: selectedIngs.map(function(x) { return x.label; }),
    noodleType: noodleType,
    kapraoVegs: kapraoVegs,
    hasSpicy: hasSpicy,
    spicy: spicy,
    addons: addons,
    packType: packType,
    hasSize: hasSize,
    portionSize: portionSize,
    orderType: orderType,
    takeawayExtras: takeawayExtras,
    previewImg: primaryImg
  };

  var dishCoreLabel = buildDishCoreLabel(itemParams);
  var orderTypeSuffix = buildOrderTypeSuffix(itemParams);
  var menuLabel = buildMenuBaseLabel(itemParams);
  var detailLabel = buildDetailBaseLabel(itemParams);
  var rawNote = noteInputEl.value.trim();
  if (rawNote.length > 60) {
    rawNote = rawNote.slice(0, 60);
    noteInputEl.value = rawNote;
  }
  var noteText = rawNote || "-";
  var itemSignature = menuLabel + "||" + noteText;

  var newItemObj = {
    signature: itemSignature,
    baseMenu: composedMenuName,
    dishCoreLabel: dishCoreLabel,
    orderTypeSuffix: orderTypeSuffix,
    cat: selectedMenuObj.cat,
    cook: selectedMenuObj.cook || "cook2",
    qty: currentQty,
    detail: detailLabel,
    menuLabel: menuLabel,
    menu: menuLabel,
    note: noteText,
    previewImg: primaryImg,
    options: itemParams
  };
  newItemObj.unitWord = getItemUnitWord(newItemObj);

  var wasEditing = editingCartIndex !== -1;

  if (wasEditing && cartItems[editingCartIndex]) {
    var duplicateIdx = -1;
    for (var d = 0; d < cartItems.length; d++) {
      if (d === editingCartIndex) continue;
      var dSig = cartItems[d].signature || ((cartItems[d].menuLabel || cartItems[d].menu) + "||" + cartItems[d].note);
      if (dSig === itemSignature) {
        duplicateIdx = d;
        break;
      }
    }

    if (duplicateIdx !== -1) {
      cartItems[duplicateIdx].qty = (cartItems[duplicateIdx].qty || 1) + currentQty;
      cartItems[duplicateIdx].previewImg = primaryImg;
      cartItems.splice(editingCartIndex, 1);
    } else {
      cartItems[editingCartIndex] = newItemObj;
    }
    editingCartIndex = -1;
    updateEditModeUI();
  } else {
    var existingIndex = -1;
    for (var c = 0; c < cartItems.length; c++) {
      var existingSig = cartItems[c].signature || ((cartItems[c].menuLabel || cartItems[c].menu) + "||" + cartItems[c].note);
      if (existingSig === itemSignature) {
        existingIndex = c;
        break;
      }
    }

    if (existingIndex !== -1) {
      cartItems[existingIndex].qty = (cartItems[existingIndex].qty || 1) + currentQty;
      cartItems[existingIndex].dishCoreLabel = dishCoreLabel;
      cartItems[existingIndex].orderTypeSuffix = orderTypeSuffix;
      cartItems[existingIndex].menuLabel = menuLabel;
      cartItems[existingIndex].menu = menuLabel;
      cartItems[existingIndex].detail = detailLabel;
      cartItems[existingIndex].signature = itemSignature;
      cartItems[existingIndex].previewImg = primaryImg;
      cartItems[existingIndex].options = itemParams;
      cartItems[existingIndex].unitWord = getItemUnitWord(cartItems[existingIndex]);
    } else {
      cartItems.push(newItemObj);
    }
  }

  persistCart();
  deselectMenuToInitial(true, false);
}

function getTotalItems(list) {
  var total = 0;
  for (var i = 0; i < list.length; i++) {
    total += (list[i].qty || 1);
  }
  return total;
}

function resolveCartItemImage(item) {
  if (item.previewImg) return item.previewImg;
  if (item.options && item.options.previewImg) return item.options.previewImg;
  var targetObj = null;
  if (item.options && item.options.menuId) {
    for (var m = 0; m < MENU_LIST.length; m++) {
      if (MENU_LIST[m].id === item.options.menuId) {
        targetObj = MENU_LIST[m];
        break;
      }
    }
  }
  if (!targetObj) {
    targetObj = findMenuByName(item.baseMenu || item.menu);
  }
  return targetObj ? targetObj.defaultImg : "";
}

var expandedHistoryDates = {};

function formatThaiHistoryDate(dateKey) {
  var parts = String(dateKey || "").split("-");
  if (parts.length !== 3) return dateKey;
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10);
  var d = parseInt(parts[2], 10);
  var thaiMonths = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  if (isNaN(y) || isNaN(m) || isNaN(d) || m < 1 || m > 12) return dateKey;
  return d + " " + thaiMonths[m - 1] + " " + (y + 543);
}

function toggleHistoryDateGroup(dateKey) {
  expandedHistoryDates[dateKey] = !expandedHistoryDates[dateKey];
  renderCartSentHistory();
}

function buildCartSentItemNode(it, indexNum) {
  var qtyNum = it.qty || 1;
  var unitWord = getItemUnitWord(it);
  var fullTitle = String(it.menuLabel || it.menu || "");

  var dishPart = fullTitle;
  var suffixPart = "";
  var splitIdx = fullTitle.lastIndexOf(" · ");
  if (splitIdx !== -1) {
    dishPart = fullTitle.substring(0, splitIdx).trim();
    suffixPart = fullTitle.substring(splitIdx + 3).trim();
  }

  var rightTopText = suffixPart
    ? ("· " + escapeHtml(suffixPart) + " " + qtyNum + " " + escapeHtml(unitWord))
    : ("· " + qtyNum + " " + escapeHtml(unitWord));

  var safeBatchId = escapeHtml(it.batchId || "");
  var statusBadge = it.syncStatus === "error"
    ? "<span class='sync-status error' onclick='retryFailedBatch(\"" + safeBatchId + "\")'>ส่งไม่สำเร็จ (แตะลองใหม่)</span>"
    : (it.syncStatus === "sending"
      ? "<span class='sync-status sending'>กำลังส่ง...</span>"
      : "<span class='sync-status done'>ส่งสำเร็จแล้ว</span>");

  var custText = it.customer || "";
  var timeText = it.time || "";
  var custAndTime = (custText && timeText) ? (custText + " · " + timeText) : (custText || timeText);
  var hasNote = it.note && String(it.note).trim() !== "" && String(it.note).trim() !== "-";
  var noteHTML = hasNote ? "<div class='cart-sent-note-line'>หมายเหตุ: " + escapeHtml(it.note) + "</div>" : "";

  var row = document.createElement('div');
  row.className = 'cart-sent-item';
  row.innerHTML =
    "<div class='cart-sent-top-row'>" +
      "<div class='cart-sent-dish-text'>" + indexNum + ". " + escapeHtml(dishPart) + "</div>" +
      "<div class='cart-sent-type-right'>" + rightTopText + "</div>" +
    "</div>" +
    "<div class='cart-sent-meta-row'>" +
      "<span class='cart-sent-cust-time'>" + escapeHtml(custAndTime) + "</span>" +
      statusBadge +
    "</div>" +
    noteHTML;
  return row;
}

function renderCartSentHistory() {
  var secEl = document.getElementById('cartSentHistorySection');
  var listEl = document.getElementById('cartSentHistoryList');
  if (!secEl || !listEl) return;

  var todayKey = getTodayDateKey();
  var cutoffDate = getHistoryCutoffDateKey(7);
  var groupedByDate = {};

  for (var i = 0; i < orderedItems.length; i++) {
    var it = orderedItems[i];
    var dKey = it.orderDate || todayKey;
    if (dKey < cutoffDate) continue;
    if (!groupedByDate[dKey]) groupedByDate[dKey] = [];
    groupedByDate[dKey].push(it);
  }

  var dateKeys = Object.keys(groupedByDate).sort(function(a, b) {
    return b.localeCompare(a);
  });

  if (dateKeys.length === 0) {
    secEl.style.display = 'none';
    listEl.innerHTML = '';
    return;
  }

  secEl.style.display = 'block';
  listEl.innerHTML = '';

  for (var d = 0; d < dateKeys.length; d++) {
    var key = dateKeys[d];
    var itemsForDay = groupedByDate[key];
    var isToday = (key === todayKey);

    if (isToday) {
      for (var t = 0; t < itemsForDay.length; t++) {
        listEl.appendChild(buildCartSentItemNode(itemsForDay[t], t + 1));
      }
    } else {
      var isExpanded = Boolean(expandedHistoryDates[key]);
      var wrap = document.createElement('div');
      wrap.className = 'cart-history-day-group';

      var headerBtn = document.createElement('button');
      headerBtn.type = 'button';
      headerBtn.className = 'cart-history-day-toggle' + (isExpanded ? ' is-open' : '');
      headerBtn.setAttribute('data-date', key);
      headerBtn.onclick = (function(targetKey) {
        return function() { toggleHistoryDateGroup(targetKey); };
      })(key);
      headerBtn.innerHTML =
        "<span>" + escapeHtml(formatThaiHistoryDate(key)) + " (" + itemsForDay.length + " รายการ)</span>" +
        "<span class='cart-history-day-arrow'>" + (isExpanded ? "▲" : "▼") + "</span>";
      wrap.appendChild(headerBtn);

      if (isExpanded) {
        var body = document.createElement('div');
        body.className = 'cart-history-day-body';
        for (var p = 0; p < itemsForDay.length; p++) {
          body.appendChild(buildCartSentItemNode(itemsForDay[p], p + 1));
        }
        wrap.appendChild(body);
      }

      listEl.appendChild(wrap);
    }
  }
}

function renderCart() {
  var cartBox = document.getElementById('cartBox');
  var floatingDock = document.getElementById('floatingCartDock');
  var floatingCountEl = document.getElementById('floatingCartCount');
  var clearCartBtn = document.getElementById('btnClearCart');
  var submitBtn = document.getElementById('submitBtn');
  var listEl = document.getElementById('cartList');

  if (!cartBox) return;

  if (getEffectiveShopClosed()) {
    cartBox.style.display = 'none';
    if (floatingDock) floatingDock.style.display = 'none';
    return;
  }

  var totalItems = getTotalItems(cartItems);

  if (floatingDock && floatingCountEl) {
    floatingCountEl.innerText = String(totalItems);
    floatingCountEl.classList.toggle('is-hidden', totalItems <= 0);
    floatingDock.style.display = (selectedMenuObj || isCartFocusMode) ? 'none' : 'flex';
    if (!hasScrolledDownOnce) {
      floatingDock.classList.add('is-dock-hidden');
    }
  }

  if (selectedMenuObj || !isCartFocusMode) {
    cartBox.style.display = 'none';
    return;
  }

  cartBox.style.display = 'block';

  if (cartItems.length === 0) {
    document.getElementById('cartCount').innerText = "0";
    if (clearCartBtn) clearCartBtn.style.display = 'none';
    if (submitBtn) submitBtn.style.display = 'none';
    listEl.innerHTML = "<div class='cart-empty-state'>ยังไม่มีรายการ</div>";
    renderCartSentHistory();
    return;
  }

  document.getElementById('cartCount').innerText = totalItems;
  if (clearCartBtn) clearCartBtn.style.display = 'inline-block';
  if (submitBtn) {
    submitBtn.style.display = 'block';
    submitBtn.innerText = "ส่งออเดอร์เข้าครัว";
  }

  listEl.innerHTML = "";
  for (var i = 0; i < cartItems.length; i++) {
    var item = cartItems[i];
    var qtyNum = item.qty || 1;
    var unitWord = getItemUnitWord(item);
    var displayTitle = item.menuLabel || item.menu;
    var hasNote = item.note && item.note.trim() !== "" && item.note.trim() !== "-";
    var noteHTML = hasNote ? "<div class='cart-item-note'>หมายเหตุ: " + escapeHtml(item.note) + "</div>" : "";
    var minusDisabledAttr = qtyNum <= 1 ? " disabled" : "";
    var thumbSrc = (adminConfig.showMenuImages !== false) ? resolveCartItemImage(item) : "";
    var shortAlt = escapeHtml((item.baseMenu || displayTitle).replace(/'/g, ""));

    var div = document.createElement('div');
    div.className = 'cart-item' + (editingCartIndex === i ? ' is-editing' : '');

    var thumbHTML = thumbSrc
      ? "<img src='" + escapeHtml(thumbSrc) + "' alt='" + shortAlt + "' data-fallback='" + shortAlt + "' onerror=\"var s=document.createElement('span');s.className='cart-item-thumb-fallback';s.textContent=this.getAttribute('data-fallback')||'';this.parentNode.replaceChildren(s);\">"
      : "<span class='cart-item-thumb-fallback'>" + shortAlt + "</span>";

    div.innerHTML =
      "<div class='cart-item-top'>" +
        "<div class='cart-item-thumb'>" + thumbHTML + "</div>" +
        "<div class='cart-item-info'>" +
          "<strong>" + (i + 1) + ". " + escapeHtml(displayTitle) + "</strong> <span class='cart-qty-inline'>" + qtyNum + " " + escapeHtml(unitWord) + "</span>" +
          noteHTML +
        "</div>" +
      "</div>" +
      "<div class='cart-item-footer'>" +
        "<div class='cart-item-actions'>" +
          "<button type='button' class='btn-edit-cart' onclick='editCartItem(" + i + ", event)'>แก้ไข</button>" +
          "<button type='button' class='btn-delete-cart' onclick='removeCartItem(" + i + ", event)'>ลบ</button>" +
        "</div>" +
        "<div class='cart-qty-controls'>" +
          "<button type='button' class='btn-cart-qty' onclick='updateCartItemQty(" + i + ", -1, event)' aria-label='ลดจำนวน'" + minusDisabledAttr + ">−</button>" +
          "<span class='cart-qty-num'>" + qtyNum + "</span>" +
          "<button type='button' class='btn-cart-qty plus' onclick='updateCartItemQty(" + i + ", 1, event)' aria-label='เพิ่มจำนวน'>+</button>" +
        "</div>" +
      "</div>";
    listEl.appendChild(div);
  }

  renderCartSentHistory();
}

function readPendingQueue() {
  try {
    var raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (raw === null) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

function getPendingQueue() {
  return readPendingQueue() || [];
}

function savePendingQueue(queue) {
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
    return true;
  } catch (e) {
    return false;
  }
}

function updatePendingQueueItem(batchId, patchFn) {
  var q = getPendingQueue();
  var changed = false;
  for (var i = 0; i < q.length; i++) {
    if (q[i].batchId === batchId) {
      patchFn(q[i]);
      changed = true;
      break;
    }
  }
  if (changed) {
    savePendingQueue(q);
  }
}

function acquireQueueFlushLock() {
  try {
    var now = Date.now();
    var raw = localStorage.getItem(QUEUE_LOCK_KEY);
    if (raw) {
      var lockObj = JSON.parse(raw);
      if (lockObj && lockObj.owner !== TAB_INSTANCE_ID && (now - (lockObj.ts || 0)) < QUEUE_LOCK_TTL_MS) {
        return false;
      }
    }
    localStorage.setItem(QUEUE_LOCK_KEY, JSON.stringify({ owner: TAB_INSTANCE_ID, ts: now }));
    return true;
  } catch (e) {
    return true;
  }
}

function releaseQueueFlushLock() {
  try {
    var raw = localStorage.getItem(QUEUE_LOCK_KEY);
    if (!raw) return;
    var lockObj = JSON.parse(raw);
    if (!lockObj || lockObj.owner === TAB_INSTANCE_ID) {
      localStorage.removeItem(QUEUE_LOCK_KEY);
    }
  } catch (e) {}
}

function scheduleNextQueueRetry() {
  if (queueRetryTimer) {
    clearTimeout(queueRetryTimer);
    queueRetryTimer = null;
  }
  var q = getPendingQueue();
  if (q.length === 0) return;

  var now = Date.now();
  var soonestAt = null;
  for (var i = 0; i < q.length; i++) {
    var targetAt = Number(q[i].nextRetryAt) || 0;
    if (soonestAt === null || targetAt < soonestAt) {
      soonestAt = targetAt;
    }
  }
  var delayMs = Math.max(1500, (soonestAt || now) - now);
  queueRetryTimer = setTimeout(function() {
    queueRetryTimer = null;
    flushPendingOrders(false);
  }, Math.min(delayMs, 300000));
}

function updateBatchSyncStatus(batchId, status) {
  var changed = false;
  for (var i = 0; i < orderedItems.length; i++) {
    if (orderedItems[i].batchId === batchId) {
      orderedItems[i].syncStatus = status;
      changed = true;
    }
  }
  if (changed) {
    persistAllHistory();
    renderCartSentHistory();
  }
}

function retryFailedBatch(batchId) {
  var q = getPendingQueue();
  var found = q.some(function(item) { return item.batchId === batchId; });
  if (!found) {
    showThaiAlert("ไม่พบข้อมูลออเดอร์นี้ในคิวสำหรับส่งซ้ำแล้วครับ");
    return;
  }
  updatePendingQueueItem(batchId, function(item) {
    item.nextRetryAt = 0;
  });
  updateBatchSyncStatus(batchId, "sending");
  flushPendingOrders(true);
}

function sendPayloadWithTimeout(payload, timeoutMs) {
  var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  var timer = controller ? setTimeout(function() { controller.abort(); }, timeoutMs) : null;

  return fetch(SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    signal: controller ? controller.signal : undefined
  })
  .then(function(res) {
    if (timer) clearTimeout(timer);
    if (!res.ok) {
      throw new Error("HTTP_" + res.status);
    }
    return res.text();
  })
  .then(function(text) {
    var result = null;
    try {
      result = JSON.parse(text);
    } catch (e) {
      throw new Error("INVALID_JSON_RESPONSE");
    }
    if (!result || result.status !== "success") {
      throw new Error((result && result.message) ? result.message : "บันทึกไม่สำเร็จจ้า");
    }
    return result;
  })
  .catch(function(err) {
    if (timer) clearTimeout(timer);
    throw err;
  });
}

function sendOrderToKitchenFirebase(batchObj) {
  if (typeof FIREBASE_DB_URL === "undefined" || FIREBASE_DB_URL.indexOf("http") !== 0) {
    return Promise.resolve(true);
  }
  if (batchObj.firebaseSent) {
    return Promise.resolve(true);
  }
  var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  var timer = controller ? setTimeout(function() { controller.abort(); }, 15000) : null;

  return fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(batchObj.batchId) + ".json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      batchId: batchObj.batchId,
      deviceId: batchObj.deviceId || getOrCreateDeviceId(),
      orderDate: batchObj.orderDate || getTodayDateKey(),
      createdAt: batchObj.createdAt || Date.now(),
      time: batchObj.time || "",
      customer: batchObj.customer,
      telegramEnabled: (typeof batchObj.telegramEnabled === "boolean") ? batchObj.telegramEnabled : Boolean(adminConfig.telegramEnabled),
      items: batchObj.items
    }),
    keepalive: true,
    signal: controller ? controller.signal : undefined
  }).then(function(res) {
    if (timer) clearTimeout(timer);
    if (!res.ok) throw new Error("firebase_put_failed_" + res.status);
    updatePendingQueueItem(batchObj.batchId, function(item) {
      item.firebaseSent = true;
    });
    return true;
  }).catch(function(err) {
    if (timer) clearTimeout(timer);
    throw err;
  });
}

function flushPendingOrders(forceRetryNow) {
  if (isFlushingQueue) return;
  var queue = getPendingQueue();
  if (queue.length === 0) return;

  if (!acquireQueueFlushLock()) {
    scheduleNextQueueRetry();
    return;
  }

  var now = Date.now();
  var nextIndex = -1;
  for (var i = 0; i < queue.length; i++) {
    var nextRetryAt = Number(queue[i].nextRetryAt) || 0;
    if (forceRetryNow || nextRetryAt <= now) {
      nextIndex = i;
      break;
    }
  }

  if (nextIndex === -1) {
    releaseQueueFlushLock();
    scheduleNextQueueRetry();
    return;
  }

  var currentBatch = queue[nextIndex];
  isFlushingQueue = true;
  updateBatchSyncStatus(currentBatch.batchId, "sending");
  updatePendingQueueItem(currentBatch.batchId, function(item) {
    item.lastAttemptAt = Date.now();
  });

  var firebasePromise = sendOrderToKitchenFirebase(currentBatch);
  var scriptPromise = currentBatch.scriptSent
    ? Promise.resolve(true)
    : sendPayloadWithTimeout({
        batchId: currentBatch.batchId,
        deviceId: currentBatch.deviceId || getOrCreateDeviceId(),
        orderDate: currentBatch.orderDate || getTodayDateKey(),
        customer: currentBatch.customer,
        telegramEnabled: (typeof currentBatch.telegramEnabled === "boolean") ? currentBatch.telegramEnabled : Boolean(adminConfig.telegramEnabled),
        items: currentBatch.items
      }, 60000).then(function() {
        updatePendingQueueItem(currentBatch.batchId, function(item) {
          item.scriptSent = true;
        });
        return true;
      });

  Promise.allSettled([firebasePromise, scriptPromise])
    .then(function(results) {
      var fbOk = results[0].status === "fulfilled";
      var scriptOk = results[1].status === "fulfilled";

      if (fbOk && scriptOk) {
        var latestQueue = getPendingQueue().filter(function(b) {
          return b.batchId !== currentBatch.batchId;
        });
        savePendingQueue(latestQueue);
        updateBatchSyncStatus(currentBatch.batchId, "done");
      } else {

        updatePendingQueueItem(currentBatch.batchId, function(item) {
          var nextAttempts = (item.attempts || 0) + 1;
          var backoffMs = Math.min(300000, 5000 * Math.pow(2, Math.min(nextAttempts - 1, 6)));
          item.attempts = nextAttempts;
          item.lastAttemptAt = Date.now();
          item.nextRetryAt = Date.now() + backoffMs;
        });
        updateBatchSyncStatus(currentBatch.batchId, "error");
      }

      isFlushingQueue = false;
      releaseQueueFlushLock();

      var remainingQueue = getPendingQueue();
      if (remainingQueue.length > 0) {
        var checkNow = Date.now();
        var hasReadyOther = remainingQueue.some(function(b) {
          return b.batchId !== currentBatch.batchId && (Number(b.nextRetryAt) || 0) <= checkNow;
        });
        if (hasReadyOther) {
          flushPendingOrders(false);
        } else {
          scheduleNextQueueRetry();
        }
      }
    })
    .catch(function() {
      isFlushingQueue = false;
      releaseQueueFlushLock();
      updateBatchSyncStatus(currentBatch.batchId, "error");
      scheduleNextQueueRetry();
    });
}

window.addEventListener("online", function() {
  flushPendingOrders(true);
});

// ==================== ขั้นตอนยืนยันก่อนส่งเข้าครัวแบบกระชับ ====================
function openConfirmOrderModal() {
  hideAllInlineNotices();
  if (getEffectiveShopClosed()) {
    showThaiAlert((adminConfig.closedReason || "").trim() || DEFAULT_CLOSED_REASON);
    return;
  }

  if (cartItems.length === 0) {
    showInlineNotice('cartInlineNotice', 'กรุณาเพิ่มรายการอาหารลงตะกร้าก่อนส่งจ้า', 'cartBox');
    return;
  }

  var customer = getFinalCustomerLabel();
  if (!customer) {
    if (isCartFocusMode) {
      exitCartFocusView();
    }
    if (selectedMenuObj) {
      deselectMenuToInitial(false, false);
    }
    var errMsg = adminConfig.hideCustomerInput
      ? 'กรุณาพิมพ์ชื่อผู้สั่งก่อนส่งออเดอร์จ้า'
      : 'กรุณาเลือกโต๊ะ หรือพิมพ์ชื่อผู้สั่งก่อนส่งออเดอร์จ้า';
    showInlineNotice('customerInlineNotice', errMsg, 'customerSection');
    return;
  }

  if (containsProfanity(customer)) {
    customCustomerName = "";
    var cInput = document.getElementById('customerNameInput');
    if (cInput) cInput.value = "";
    saveCustomerState();
    updateCustomerUI();
    if (isCartFocusMode) {
      exitCartFocusView();
    }
    if (selectedMenuObj) {
      deselectMenuToInitial(false, false);
    }
    showInlineNotice('customerInlineNotice', 'ไม่อนุญาตให้ใช้คำไม่สุภาพในชื่อผู้สั่งจ้า', 'customerSection');
    return;
  }

  var reviewStep = document.getElementById('confirmReviewStep');
  var successStep = document.getElementById('confirmSuccessStep');
  if (reviewStep) reviewStep.style.display = 'block';
  if (successStep) successStep.style.display = 'none';

  var badgeEl = document.getElementById('confirmCustomerBadge');
  if (badgeEl) badgeEl.style.display = 'none';

  var summaryEl = document.getElementById('confirmSummaryText');
  if (summaryEl) {
    summaryEl.innerText = "ยืนยันส่งออเดอร์เข้าครัวเลยไหม?";
  }

  document.getElementById('confirmOrderModal').style.display = 'flex';
}

function closeConfirmOrderModal() {
  document.getElementById('confirmOrderModal').style.display = 'none';
  var reviewStep = document.getElementById('confirmReviewStep');
  var successStep = document.getElementById('confirmSuccessStep');
  if (reviewStep) reviewStep.style.display = 'block';
  if (successStep) successStep.style.display = 'none';
}

function confirmAndSubmitOrder() {
  if (isSubmittingOrder) return;
  if (getEffectiveShopClosed() || cartItems.length === 0) return;
  var customer = getFinalCustomerLabel();
  if (!customer) return;

  isSubmittingOrder = true;

  var now = new Date();
  var createdAtMs = now.getTime();
  var timeStr = now.getHours().toString().padStart(2, '0') + ":" + now.getMinutes().toString().padStart(2, '0') + " น.";
  var todayKey = getTodayDateKey();
  var itemsToSend = cartItems.slice();
  var sentTotalItems = getTotalItems(itemsToSend);
  var batchId = "ord_" + createdAtMs + "_" + Math.floor(Math.random() * 10000);
  var isTelegramOn = Boolean(adminConfig.telegramEnabled);
  var deviceId = getOrCreateDeviceId();

  // อย่าเขียนทับคิวเก่าถ้าอ่านข้อมูลไม่ได้
  var queue = readPendingQueue();
  if (queue === null) {
    isSubmittingOrder = false;
    closeConfirmOrderModal();
    showThaiAlert("อ่านคิวออเดอร์เดิมไม่ได้ จึงยังไม่ได้ส่งออเดอร์นี้ รายการยังอยู่ในตะกร้า กรุณาลองอีกครั้งหรือแจ้งพนักงานจ้า");
    return;
  }
  queue.push({
    batchId: batchId,
    deviceId: deviceId,
    orderDate: todayKey,
    createdAt: createdAtMs,
    time: timeStr,
    customer: customer,
    telegramEnabled: isTelegramOn,
    items: itemsToSend,
    firebaseSent: false,
    scriptSent: false,
    attempts: 0,
    lastAttemptAt: 0,
    nextRetryAt: 0
  });
  if (!savePendingQueue(queue)) {
    isSubmittingOrder = false;
    closeConfirmOrderModal();
    showThaiAlert("บันทึกออเดอร์ในเครื่องไม่ได้ จึงยังไม่ได้ส่งออเดอร์นี้ รายการยังอยู่ในตะกร้า กรุณาตรวจสอบพื้นที่ว่างหรือสิทธิ์จัดเก็บข้อมูล แล้วลองอีกครั้งจ้า");
    return;
  }

  setTimeout(function() { isSubmittingOrder = false; }, 1200);

  playOrderSentChime();

  for (var i = 0; i < itemsToSend.length; i++) {
    var displayTitle = itemsToSend[i].menuLabel || itemsToSend[i].menu;
    var sig = itemsToSend[i].signature || (displayTitle + "||" + itemsToSend[i].note);
    var unitWord = getItemUnitWord(itemsToSend[i]);

    orderedItems.push({
      batchId: batchId,
      signature: sig,
      syncStatus: "sending",
      orderDate: todayKey,
      customer: customer,
      cat: itemsToSend[i].cat,
      options: itemsToSend[i].options,
      unitWord: unitWord,
      menuLabel: displayTitle,
      menu: displayTitle,
      qty: itemsToSend[i].qty || 1,
      note: itemsToSend[i].note,
      time: timeStr
    });
  }

  cartItems = [];
  editingCartIndex = -1;
  persistCart();
  persistAllHistory();

  resetFormInputs();
  renderCart();

  var reviewStep = document.getElementById('confirmReviewStep');
  var successStep = document.getElementById('confirmSuccessStep');
  var successMsg = document.getElementById('confirmSuccessMsg');
  if (successMsg) {
    successMsg.innerText = "ส่งออเดอร์ " + sentTotalItems + " รายการ เข้าครัวแล้วจ้า";
  }
  if (reviewStep) reviewStep.style.display = 'none';
  if (successStep) successStep.style.display = 'block';

  flushPendingOrders(true);
}

// ==================== ล็อกพื้นหลังอัตโนมัติเมื่อเปิดป๊อปอัป (กันเลื่อนทะลุบน iOS/iPadOS) ====================
var lockedScrollY = 0;

function syncBodyScrollLock() {
  var modalIds = ['thaiModal', 'confirmOrderModal', 'adminLoginModal', 'adminPanelModal'];
  var hasOpenModal = false;

  for (var i = 0; i < modalIds.length; i++) {
    var el = document.getElementById(modalIds[i]);
    if (el && el.style.display === 'flex') {
      hasOpenModal = true;
      break;
    }
  }

  if (hasOpenModal) {
    if (!document.body.classList.contains('modal-open')) {
      lockedScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
      document.body.style.top = '-' + lockedScrollY + 'px';
      document.body.classList.add('modal-open');
    }
  } else {
    if (document.body.classList.contains('modal-open')) {
      document.body.classList.remove('modal-open');
      document.body.style.top = '';
      window.scrollTo(0, lockedScrollY);
    }
  }
}

['thaiModal', 'confirmOrderModal', 'adminLoginModal', 'adminPanelModal'].forEach(function(id) {
  var target = document.getElementById(id);
  if (!target || typeof MutationObserver === 'undefined') return;
  var observer = new MutationObserver(syncBodyScrollLock);
  observer.observe(target, { attributes: true, attributeFilter: ['style'] });
});

// ปิดเมนูคลิกขวา / เมนูกดค้างของเบราว์เซอร์ Android ทั้งหน้าจอ (ยกเว้นช่องกรอกข้อความ)
document.addEventListener("contextmenu", function(ev) {
  if (ev && ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) {
    return;
  }
  ev.preventDefault();
}, { passive: false });