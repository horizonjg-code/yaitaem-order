// ค่าที่บันทึกใช้งานจริงบนหน้าหลัก
var adminConfig = {
  shopClosed: false,
  closedReason: DEFAULT_CLOSED_REASON,
  telegramEnabled: true,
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
  telegramEnabled: true,
  kaicheekOverride: null
};

var selectedTable = "";
var customCustomerName = "";
var isCartFocusMode = false;
var currentCategory = "all";
var selectedMenuObj = null;
var lastClosedMenuName = "";
var editingCartIndex = -1;
var currentQty = 1;
var cartItems = [];
var orderedItems = [];
var modalCallback = null;
var isFlushingQueue = false;
var currentPreviewImgUrl = "";
var adminSyncTimer = null;
var isSendingTestOrders = false;
var storeSoundEnabled = true;
var userMutedStoreSound = false;
var hasPlayedWelcomeSound = false;
var sharedAudioCtx = null;

// ==================== เสียงต้อนรับละมุนหรูหรา + ปุ่มเสียงสไตล์ครัว + เสียงตอนส่งออเดอร์ ====================
function getOrCreateStoreAudioCtx() {
  var AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioContextClass();
  }
  return sharedAudioCtx;
}

function updateStoreSoundUI() {
  var btn = document.getElementById('soundToggleBtn');
  if (!btn) return;
  btn.classList.toggle('is-sound-on', Boolean(storeSoundEnabled));
  btn.classList.toggle('is-sound-off', !storeSoundEnabled);
  btn.setAttribute('title', storeSoundEnabled ? 'เปิดเสียงอยู่ (แตะเพื่อปิดเสียง)' : 'ปิดเสียงอยู่ (แตะเพื่อเปิดเสียง)');
  btn.setAttribute('aria-label', storeSoundEnabled ? 'เปิดเสียงอยู่ แตะเพื่อปิดเสียง' : 'ปิดเสียงอยู่ แตะเพื่อเปิดเสียง');
}

function playYayTaemWelcomeChime(forcePlay) {
  if (!storeSoundEnabled) return;
  if (hasPlayedWelcomeSound && !forcePlay) return;
  try {
    var ctx = getOrCreateStoreAudioCtx();
    if (!ctx) return;

    var runChime = function() {
      hasPlayedWelcomeSound = true;
      var now = ctx.currentTime + 0.015;
      // คอร์ดนุ่มละมุนสไตล์อบอุ่นเรียบหรู (F4 - A4 - C5 - E5)
      var notes = [
        { freq: 349.23, time: 0.00, dur: 0.42, vol: 0.11 },
        { freq: 440.00, time: 0.13, dur: 0.46, vol: 0.11 },
        { freq: 523.25, time: 0.26, dur: 0.52, vol: 0.12 },
        { freq: 659.25, time: 0.39, dur: 0.72, vol: 0.13 }
      ];

      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.time);
        gain.gain.setValueAtTime(0.0001, now + n.time);
        gain.gain.exponentialRampToValueAtTime(n.vol, now + n.time + 0.045);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.time + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.time);
        osc.stop(now + n.time + n.dur + 0.04);
      }
    };

    if (ctx.state === 'running') {
      runChime();
    } else if (typeof ctx.resume === 'function') {
      ctx.resume().then(runChime).catch(function() {});
    }
  } catch (e) {}
}

function playOrderSentChime() {
  if (!storeSoundEnabled) return;
  try {
    var ctx = getOrCreateStoreAudioCtx();
    if (!ctx) return;

    var runSentTone = function() {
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
    };

    if (ctx.state === 'running') {
      runSentTone();
    } else if (typeof ctx.resume === 'function') {
      ctx.resume().then(runSentTone).catch(function() {});
    }
  } catch (e) {}
}

function toggleStoreSound() {
  if (!storeSoundEnabled) {
    storeSoundEnabled = true;
    userMutedStoreSound = false;
    updateStoreSoundUI();
    playYayTaemWelcomeChime(true);
  } else {
    storeSoundEnabled = false;
    userMutedStoreSound = true;
    updateStoreSoundUI();
  }
}

['touchstart', 'pointerdown', 'click'].forEach(function(evtName) {
  document.addEventListener(evtName, function onFirstUserInteraction(ev) {
    if (ev && ev.target && ev.target.closest && ev.target.closest('#soundToggleBtn')) return;
    if (!userMutedStoreSound && !hasPlayedWelcomeSound) {
      storeSoundEnabled = true;
      updateStoreSoundUI();
      playYayTaemWelcomeChime(false);
    }
  }, { passive: true, once: true });
});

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

// ==================== Pull-to-Refresh ดึงจากขอบบนหน้าจอ (ไม่ค้างหมุนตลอด) ====================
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
  var ctx = getOrCreateStoreAudioCtx();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    var now = ctx.currentTime + 0.002;
    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.14, now);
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
  } catch (e) {}
}

function playRefreshChimeTone() {
  if (!storeSoundEnabled) return;
  try {
    var ctx = getOrCreateStoreAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    var now = ctx.currentTime + 0.005;
    var masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.20, now);
    masterGain.connect(ctx.destination);

    var notes = [
      { freq: 523.25, start: 0.00, dur: 0.10, vol: 0.38 },
      { freq: 783.99, start: 0.07, dur: 0.18, vol: 0.44 }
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
  } catch (e) {}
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
      isPullingRefresh = true;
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
  }, { passive: true });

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

// ==================== แถบลอยด้านล่าง (ซ่อน/แสดงอัตโนมัติเหมือนหน้าจอครัว) ====================
function applyDockVisibility(shouldHide) {
  if (!cachedDockEl) {
    cachedDockEl = document.getElementById("floatingCartDock");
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
  cachedDockEl = document.getElementById("floatingCartDock");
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
  renderCart();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function exitCartFocusView() {
  isCartFocusMode = false;
  document.body.classList.remove("cart-focus-mode");
  var focusBar = document.getElementById("cartFocusBar");
  if (focusBar) focusBar.style.display = "none";
  renderMenuGrid();
  renderCart();
  showBottomDockNow();
  window.scrollTo({ top: 0, behavior: "auto" });
}

// ==================== ฟังก์ชันคำนวณหน่วยภาชนะ (ชาม / จาน / ถุง / กล่อง) ====================
function getItemUnitWord(item) {
  if (!item) return "รายการ";
  var opts = item.options || {};
  var menuId = opts.menuId || "";
  var cat = item.cat || "";
  var orderType = opts.orderType || ((item.menuLabel || item.menu || "").indexOf("กลับบ้าน") !== -1 ? "กลับบ้าน" : "ทานที่ร้าน");
  var packType = opts.packType || "";

  if (orderType === "กลับบ้าน") {
    if (packType === "สั่งเป็นกับข้าว") return "ถุง";
    if (menuId === "radna" || menuId === "rice") return "ถุง";
    if (cat === "noodle") return "ถุง";
    return "กล่อง";
  }

  if (item.unitWord) return item.unitWord;

  if (cat === "noodle" && menuId !== "rice") {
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
    if (menuObj.id === "radna" || menuObj.id === "rice") return "ถุง";
    if (menuObj.cat === "noodle") return "ถุง";
    return "กล่อง";
  }
  if (orderType === "ทานที่ร้าน") {
    if (menuObj.cat === "noodle" && menuObj.id !== "rice") return "ชาม";
    return "จาน";
  }
  return (menuObj.cat === "noodle" && menuObj.id !== "rice") ? "ชาม" : "จาน";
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

function isKaicheekActiveToday() {
  var kaicheekMenu = null;
  for (var i = 0; i < MENU_LIST.length; i++) {
    if (MENU_LIST[i].id === "noodle-kaicheek") {
      kaicheekMenu = MENU_LIST[i];
      break;
    }
  }
  if (!kaicheekMenu) return false;
  if (adminConfig.disabledMenus["noodle-kaicheek"]) return false;

  if (adminConfig.kaicheekOverride === true) return true;
  if (adminConfig.kaicheekOverride === false) return false;

  if (Array.isArray(kaicheekMenu.allowedDays) && kaicheekMenu.allowedDays.length > 0) {
    var todayDow = new Date().getDay();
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
      if (disabledIngs[ing.includes[i]] || isDishVariantDisabled(menuId, ing.includes[i])) {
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
        if (map[ing.includes[k]] || vMap[menuObj.id + ":" + ing.includes[k]]) isOut = true;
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

// ==================== ระบบหลังบ้าน Admin + ซิงก์เรียลไทม์ ====================
function applyAdminConfigObject(parsed, shouldRefreshUI) {
  if (!parsed || typeof parsed !== "object") return;
  var prevSerialized = JSON.stringify({
    shopClosed: adminConfig.shopClosed,
    closedReason: adminConfig.closedReason,
    telegramEnabled: adminConfig.telegramEnabled,
    disabledMenus: adminConfig.disabledMenus,
    disabledDishVariants: adminConfig.disabledDishVariants,
    disabledIngredients: adminConfig.disabledIngredients,
    kaicheekOverride: adminConfig.kaicheekOverride
  });

  adminConfig.shopClosed = Boolean(parsed.shopClosed);
  adminConfig.closedReason = (parsed.closedReason && String(parsed.closedReason).trim()) ? String(parsed.closedReason).trim() : DEFAULT_CLOSED_REASON;
  adminConfig.telegramEnabled = (typeof parsed.telegramEnabled === "boolean") ? parsed.telegramEnabled : true;
  if (parsed.password) adminConfig.password = String(parsed.password);
  if (parsed.patternCode) adminConfig.patternCode = String(parsed.patternCode);
  adminConfig.disabledMenus = parsed.disabledMenus || {};
  adminConfig.disabledDishVariants = parsed.disabledDishVariants || {};
  adminConfig.disabledIngredients = parsed.disabledIngredients || {};
  adminConfig.kaicheekOverride = (typeof parsed.kaicheekOverride === "boolean") ? parsed.kaicheekOverride : null;
  if (parsed.updatedAt) adminConfig.updatedAt = Number(parsed.updatedAt) || adminConfig.updatedAt;

  saveAdminConfigToStorage();

  var nextSerialized = JSON.stringify({
    shopClosed: adminConfig.shopClosed,
    closedReason: adminConfig.closedReason,
    telegramEnabled: adminConfig.telegramEnabled,
    disabledMenus: adminConfig.disabledMenus,
    disabledDishVariants: adminConfig.disabledDishVariants,
    disabledIngredients: adminConfig.disabledIngredients,
    kaicheekOverride: adminConfig.kaicheekOverride
  });

  if (shouldRefreshUI && prevSerialized !== nextSerialized) {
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
  if (typeof FIREBASE_DB_URL === "undefined" || FIREBASE_DB_URL.indexOf("http") !== 0) return;
  fetch(FIREBASE_DB_URL + "/settings.json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      shopClosed: Boolean(adminConfig.shopClosed),
      closedReason: adminConfig.closedReason || DEFAULT_CLOSED_REASON,
      telegramEnabled: Boolean(adminConfig.telegramEnabled),
      disabledMenus: adminConfig.disabledMenus || {},
      disabledDishVariants: adminConfig.disabledDishVariants || {},
      disabledIngredients: adminConfig.disabledIngredients || {},
      kaicheekOverride: adminConfig.kaicheekOverride,
      updatedAt: adminConfig.updatedAt || Date.now()
    })
  }).catch(function() {});
}

function checkKitchenFirebaseStatus() {
  var dot = document.getElementById('kitchenStatusDot');
  var hint = document.getElementById('adminKitchenConnHint');
  if (!hint) return;
  if (typeof FIREBASE_DB_URL === "undefined" || FIREBASE_DB_URL.indexOf("http") !== 0) {
    if (dot) dot.classList.add('is-offline');
    hint.innerHTML = '<span class="kitchen-status-dot is-offline"></span>ไม่ได้ตั้งค่าลิงก์ Firebase';
    return;
  }
  hint.innerHTML = '<span class="kitchen-status-dot"></span>กำลังตรวจสอบการเชื่อมต่อจอครัว...';
  fetch(FIREBASE_DB_URL + "/.json?shallow=true")
    .then(function(res) {
      if (res.ok) {
        hint.innerHTML = '<span class="kitchen-status-dot"></span>เชื่อมต่อจอครัวเรียลไทม์แล้ว';
      } else {
        hint.innerHTML = '<span class="kitchen-status-dot is-offline"></span>เชื่อมต่อจอครัวขัดข้อง (' + res.status + ')';
      }
    })
    .catch(function() {
      hint.innerHTML = '<span class="kitchen-status-dot is-offline"></span>ไม่สามารถเชื่อมต่อจอครัวได้';
    });
}

function openKitchenScreen() {
  window.open(KITCHEN_SCREEN_URL, '_blank', 'noopener');
}

// ==================== ระบบสุ่มออเดอร์ทดสอบ (1-5 คน, คนละ 1-3 รายการ, ข้าว/ก๋วยเตี๋ยว/ทั้งสองอย่าง, เวลาต่างกัน ไม่เกินเวลาปัจจุบัน และห่างกันไม่เกิน 30 นาที) ====================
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
  fetch(SCRIPT_URL + "?action=get_admin_config&t=" + Date.now())
    .then(function(res) { return res.json(); })
    .then(function(result) {
      if (!result) return;
      var remoteCfg = result.adminConfig || result.config || (typeof result.shopClosed !== "undefined" ? result : null);
      if (remoteCfg && typeof remoteCfg === "object") {
        applyAdminConfigObject(remoteCfg, true);
      }
    })
    .catch(function() {});
}

function startAdminConfigPolling() {
  if (adminSyncTimer) clearInterval(adminSyncTimer);
  adminSyncTimer = setInterval(function() {
    if (!document.hidden) {
      syncAdminConfigFromServer();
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
  var browserSec = document.getElementById('menuBrowserSection');
  var subOptSec = document.getElementById('menuSubOptions');
  var promoSec = document.getElementById('promoCarousel');

  if (adminConfig.shopClosed) {
    var reasonText = (adminConfig.closedReason || "").trim() || DEFAULT_CLOSED_REASON;
    if (closedMsg) {
      closedMsg.innerText = reasonText;
      closedMsg.style.display = 'block';
    }
    if (closedBanner) closedBanner.style.display = 'block';
    if (customerSec) customerSec.style.display = 'none';
    if (browserSec) browserSec.style.display = 'none';
    if (subOptSec) subOptSec.style.display = 'none';
    if (promoSec) promoSec.style.display = 'none';
    stopPromoAutoPlay();
  } else {
    if (closedBanner) closedBanner.style.display = 'none';
    if (!selectedMenuObj && !isCartFocusMode) {
      setTopSectionsHidden(false);
    }
  }
  renderCart();
}

// ==================== ระบบลากนิ้วผ่านตัวเลขปลดล็อกตั้งค่า (รหัส 123568 คล้ายสายฟ้า ลากครบเข้าตั้งค่าทันที) ====================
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