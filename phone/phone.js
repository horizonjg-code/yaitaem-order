var PHONE_BILL_KEY = "yaytaem_phone_standalone_bill_v3";
var PHONE_CALLS_KEY = "yaytaem_phone_standalone_calls_v3";
var PHONE_QUEUE_KEY = "yaytaem_phone_standalone_queue_v3";
var PHONE_PREF_KEY = "yaytaem_phone_standalone_pref_v3";

var activeMenuCat = "all";
var selectedMenu = null;
var selectedIngIds = [];
var selectedNoodle = "";
var selectedSpicy = "เผ็ดปกติ";
var selectedKapraoVegs = [];
var selectedAddon = "";
var selectedSize = "ธรรมดา";
var selectedOrderType = "กลับบ้าน";
var selectedPack = "";
var modalQty = 1;
var editingBillIndex = -1;
var selectedPhoneTable = "";

var billItems = [];
var sentCalls = [];
var isSoundOn = true;
var isTelegramOn = true;
var audioCtx = null;
var isFlushing = false;
var settingsPollTimer = null;

var phoneAdminConfig = {
  disabledMenus: {},
  disabledDishVariants: {},
  disabledIngredients: {},
  kaicheekOverride: null,
  updatedAt: 0
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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

  var f = new Date();
  return {
    dateKey: f.getFullYear() + "-" +
      String(f.getMonth() + 1).padStart(2, "0") + "-" +
      String(f.getDate()).padStart(2, "0"),
    dow: f.getDay()
  };
}

function getTodayStr() {
  return getBangkokDateInfo().dateKey;
}

function getDeviceId() {
  var key = "yaytaem_phone_dev_v3";
  try {
    var existing = localStorage.getItem(key) || "";
    if (existing) return existing;
    var created = "ph_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 7);
    localStorage.setItem(key, created);
    return created;
  } catch (e) {
    return "ph_dev";
  }
}

function playBeep(freqs) {
  if (!isSoundOn) return;
  try {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx || audioCtx.state === "closed") audioCtx = new Ctx();
    if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") audioCtx.resume();
    var now = audioCtx.currentTime + 0.01;
    (freqs || [660, 880]).forEach(function(hz, idx) {
      var osc = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, now + idx * 0.08);
      g.gain.setValueAtTime(0.001, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.08 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.15);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.17);
    });
  } catch (e) {}
}

function updateLiveDotUI(isOnline) {
  var dot = document.getElementById("phoneLiveDot");
  if (!dot) return;
  dot.classList.toggle("is-offline", !isOnline);
  dot.setAttribute("title", isOnline ? "ซิงก์เมนูกับร้านแล้ว" : "ออฟไลน์ (ใช้ข้อมูลล่าสุด)");
}

function syncSettingsFromFirebase() {
  if (typeof FIREBASE_DB_URL !== "string" || FIREBASE_DB_URL.indexOf("http") !== 0) {
    updateLiveDotUI(false);
    return;
  }
  fetch(FIREBASE_DB_URL + "/settings.json?t=" + Date.now(), { cache: "no-store" })
    .then(function(res) {
      if (!res.ok) throw new Error("offline");
      updateLiveDotUI(true);
      return res.json();
    })
    .then(function(cfg) {
      if (!cfg || typeof cfg !== "object") return;
      var prev = JSON.stringify(phoneAdminConfig);
      phoneAdminConfig.disabledMenus = cfg.disabledMenus || {};
      phoneAdminConfig.disabledDishVariants = cfg.disabledDishVariants || {};
      phoneAdminConfig.disabledIngredients = cfg.disabledIngredients || {};
      phoneAdminConfig.kaicheekOverride = (typeof cfg.kaicheekOverride === "boolean") ? cfg.kaicheekOverride : null;
      phoneAdminConfig.updatedAt = Number(cfg.updatedAt) || 0;

      if (prev !== JSON.stringify(phoneAdminConfig)) {
        renderMenuPanels();
      }
    })
    .catch(function() {
      updateLiveDotUI(false);
    });
}

function isKaicheekActiveToday() {
  var m = null;
  if (typeof MENU_LIST !== "undefined") {
    for (var i = 0; i < MENU_LIST.length; i++) {
      if (MENU_LIST[i].id === "noodle-kaicheek") {
        m = MENU_LIST[i];
        break;
      }
    }
  }
  if (!m) return false;
  if (phoneAdminConfig.kaicheekOverride === true) return true;
  if (phoneAdminConfig.kaicheekOverride === false) return false;
  if (Array.isArray(m.allowedDays) && m.allowedDays.length > 0) {
    return m.allowedDays.indexOf(getBangkokDateInfo().dow) !== -1;
  }
  return true;
}

function isIngredientBlockedByKaicheek(ing) {
  return Boolean(ing && ing.hideWhenKaicheekActive && isKaicheekActiveToday());
}

function isDishVariantDisabled(menuId, ingId) {
  return Boolean((phoneAdminConfig.disabledDishVariants || {})[menuId + ":" + ingId]);
}

function isIngredientOutOfStockForMenu(menuId, ing) {
  if (!ing) return false;
  if (isIngredientBlockedByKaicheek(ing)) return true;

  var dIng = phoneAdminConfig.disabledIngredients || {};
  if (isDishVariantDisabled(menuId, ing.id) || dIng[ing.id]) return true;

  if (Array.isArray(ing.includes)) {
    for (var i = 0; i < ing.includes.length; i++) {
      if (dIng[ing.includes[i]] || isDishVariantDisabled(menuId, ing.includes[i])) return true;
    }
  }
  if (ing.requires && (dIng[ing.requires] || isDishVariantDisabled(menuId, ing.requires))) return true;
  return false;
}

function hasAnyAvailableIngredientForMenu(menuObj) {
  if (!menuObj) return false;
  var dIng = phoneAdminConfig.disabledIngredients || {};

  if (typeof MASTER_INGREDIENTS !== "undefined") {
    for (var m = 0; m < MASTER_INGREDIENTS.length; m++) {
      var master = MASTER_INGREDIENTS[m];
      if (Array.isArray(master.menuIds) && master.menuIds.indexOf(menuObj.id) !== -1 && Array.isArray(master.ingIds)) {
        for (var k = 0; k < master.ingIds.length; k++) {
          if (dIng[master.ingIds[k]]) return false;
        }
      }
    }
  }

  var ings = Array.isArray(menuObj.ingredients) ? menuObj.ingredients : [];
  if (ings.length === 0 || menuObj.maxMix === 0 || menuObj.optionalIngredient) return true;

  for (var i = 0; i < ings.length; i++) {
    if (ings[i].isExtraSide) continue;
    if (!isIngredientOutOfStockForMenu(menuObj.id, ings[i])) return true;
  }
  return false;
}

function isMenuEnabledByAdmin(menuObj) {
  if (!menuObj) return false;
  if (!hasAnyAvailableIngredientForMenu(menuObj)) return false;
  if (menuObj.id === "noodle-kaicheek") {
    if (phoneAdminConfig.kaicheekOverride === false) return false;
    if (phoneAdminConfig.kaicheekOverride === true) return true;
  }
  return !(phoneAdminConfig.disabledMenus || {})[menuObj.id];
}

function isMenuAvailableToday(menuObj) {
  if (!menuObj || !isMenuEnabledByAdmin(menuObj)) return false;
  if (menuObj.id === "noodle-kaicheek") return isKaicheekActiveToday();
  if (Array.isArray(menuObj.allowedDays) && menuObj.allowedDays.length > 0) {
    return menuObj.allowedDays.indexOf(getBangkokDateInfo().dow) !== -1;
  }
  return true;
}

function savePrefs() {
  try {
    localStorage.setItem(PHONE_PREF_KEY, JSON.stringify({ soundOn: isSoundOn, telegramOn: isTelegramOn }));
  } catch (e) {}
}

function loadPrefs() {
  try {
    var raw = localStorage.getItem(PHONE_PREF_KEY);
    if (raw) {
      var p = JSON.parse(raw);
      if (typeof p.soundOn === "boolean") isSoundOn = p.soundOn;
      if (typeof p.telegramOn === "boolean") isTelegramOn = p.telegramOn;
    }
  } catch (e) {}
  updateTopBarUI();
}

function updateTopBarUI() {
  var sBtn = document.getElementById("soundToggleBtn");
  if (sBtn) {
    sBtn.classList.toggle("is-sound-on", isSoundOn);
    sBtn.classList.toggle("is-sound-off", !isSoundOn);
  }
  var tgChk = document.getElementById("settingsTelegramToggle");
  if (tgChk) tgChk.checked = isTelegramOn;
  var verBadge = document.getElementById("phoneVersionBadge");
  if (verBadge && typeof APP_VERSION !== "undefined") {
    verBadge.innerText = APP_VERSION;
  }
}

function togglePhoneSound() {
  isSoundOn = !isSoundOn;
  savePrefs();
  updateTopBarUI();
  if (isSoundOn) playBeep([784]);
}

function onSettingsTelegramChange(checked) {
  isTelegramOn = Boolean(checked);
  savePrefs();
}

function openPhoneSettingsModal() {
  updateTopBarUI();
  document.body.classList.add("modal-open");
  document.getElementById("phoneSettingsBackdrop").classList.add("is-visible");
}

function closePhoneSettingsModal() {
  document.body.classList.remove("modal-open");
  document.getElementById("phoneSettingsBackdrop").classList.remove("is-visible");
}

function onPhoneSettingsBackdropClick(ev) {
  if (ev && ev.target && ev.target.id === "phoneSettingsBackdrop") closePhoneSettingsModal();
}

function updatePhoneTableUI() {
  var btns = document.querySelectorAll("#phoneTableGrid .phone-table-btn");
  var hasTable = Boolean(selectedPhoneTable);
  btns.forEach(function(b) {
    var val = b.getAttribute("data-table");
    var isActive = hasTable && val === selectedPhoneTable;
    b.classList.toggle("active", isActive);
    b.classList.toggle("is-dimmed", hasTable && !isActive);
  });
}

function selectPhoneTable(tableName) {
  selectedPhoneTable = (selectedPhoneTable === tableName) ? "" : tableName;
  var inp = document.getElementById("customerInput");
  if (selectedPhoneTable && inp) {
    inp.value = "";
  }
  var errBox = document.getElementById("customerErrorBox");
  if (errBox) errBox.style.display = "none";
  updatePhoneTableUI();
}

function onPhoneCustomerInput() {
  var inp = document.getElementById("customerInput");
  if (inp && inp.value.trim().length > 0 && selectedPhoneTable) {
    selectedPhoneTable = "";
    updatePhoneTableUI();
  }
}

function clearCustomerField() {
  selectedPhoneTable = "";
  updatePhoneTableUI();
  var inp = document.getElementById("customerInput");
  if (inp) {
    inp.value = "";
  }
  var errBox = document.getElementById("customerErrorBox");
  if (errBox) errBox.style.display = "none";
}

function setMenuCategory(catKey, btnEl) {
  activeMenuCat = catKey;
  document.querySelectorAll("#mobileCatTabs .m-cat-btn").forEach(function(b) {
    b.classList.remove("active");
  });
  if (btnEl) btnEl.classList.add("active");

  var ricePanel = document.getElementById("riceZonePanel");
  var noodlePanel = document.getElementById("noodleZonePanel");
  if (ricePanel) ricePanel.style.display = (catKey === "all" || catKey === "rice") ? "block" : "none";
  if (noodlePanel) noodlePanel.style.display = (catKey === "all" || catKey === "noodle") ? "block" : "none";
}

function switchMobileTab(tabKey) {
  var menuCol = document.getElementById("posMenuCol");
  var billCol = document.getElementById("posBillCol");
  var dockEl = document.getElementById("phoneYellowDock");

  if (menuCol && billCol) {
    menuCol.classList.toggle("is-mobile-hidden", tabKey !== "menu");
    billCol.classList.toggle("is-mobile-hidden", tabKey !== "bill");
  }
  if (dockEl) {
    dockEl.classList.toggle("is-hidden", tabKey === "bill");
  }
  window.scrollTo({ top: 0, behavior: "auto" });
}

function getMenuQtyInBill(menuId) {
  var sum = 0;
  billItems.forEach(function(it) {
    if (it.options && it.options.menuId === menuId) sum += (it.qty || 1);
  });
  return sum;
}

function buildMenuTileButton(m) {
  var cleanName = m.name.replace(/\n/g, "");
  var enabledByAdmin = isMenuEnabledByAdmin(m);
  var avail = isMenuAvailableToday(m);
  var inBill = getMenuQtyInBill(m.id);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "menu-tile-btn" + (inBill > 0 ? " has-in-bill" : "");
  btn.disabled = !avail;

  var titleSpan = document.createElement("span");
  titleSpan.innerText = cleanName;
  btn.appendChild(titleSpan);

  if (!enabledByAdmin) {
    var outBadge = document.createElement("span");
    outBadge.className = "tile-badge is-out";
    outBadge.innerText = "หมดชั่วคราว";
    btn.appendChild(outBadge);
  } else if (!avail) {
    var offBadge = document.createElement("span");
    offBadge.className = "tile-badge is-day-off";
    offBadge.innerText = "เฉพาะวัน";
    btn.appendChild(offBadge);
  } else if (inBill > 0) {
    var cntBadge = document.createElement("span");
    cntBadge.className = "tile-badge";
    cntBadge.innerText = "ในบิล ×" + inBill;
    btn.appendChild(cntBadge);
  } else if (Array.isArray(m.allowedDays) && m.allowedDays.length > 0) {
    var spBadge = document.createElement("span");
    spBadge.className = "tile-badge is-special";
    spBadge.innerText = m.dayTagLabel || "เมนูพิเศษ";
    btn.appendChild(spBadge);
  }

  if (avail) {
    btn.onclick = function() { openDishModal(m, -1); };
  }
  return btn;
}

function renderMenuPanels() {
  var noodleGrid = document.getElementById("noodleTileGrid");
  var riceGrid = document.getElementById("riceTileGrid");
  if (!noodleGrid || !riceGrid || typeof MENU_LIST === "undefined") return;

  noodleGrid.innerHTML = "";
  riceGrid.innerHTML = "";

  var riceList = [];
  var noodleList = [];

  MENU_LIST.forEach(function(m, idx) {
    var cats = Array.isArray(m.cats) ? m.cats : [m.cat];
    var entry = { menu: m, idx: idx, avail: isMenuAvailableToday(m) };
    if (cats.indexOf("rice") !== -1) riceList.push(entry);
    if (cats.indexOf("noodle") !== -1) noodleList.push(entry);
  });

  function sortFn(a, b) {
    if (a.avail !== b.avail) return a.avail ? -1 : 1;
    return a.idx - b.idx;
  }
  riceList.sort(sortFn);
  noodleList.sort(sortFn);

  riceList.forEach(function(e) { riceGrid.appendChild(buildMenuTileButton(e.menu)); });
  noodleList.forEach(function(e) { noodleGrid.appendChild(buildMenuTileButton(e.menu)); });

  document.getElementById("riceMenuCount").innerText = riceList.length + " เมนู";
  document.getElementById("noodleMenuCount").innerText = noodleList.length + " เมนู";
}
function openDishModal(menuObj, editIdx) {
  editingBillIndex = (typeof editIdx === "number") ? editIdx : -1;
  selectedMenu = menuObj;
  selectedIngIds = [];
  selectedNoodle = "";
  selectedSpicy = "เผ็ดปกติ";
  selectedKapraoVegs = [];
  selectedAddon = "";
  selectedSize = "ธรรมดา";
  selectedOrderType = "กลับบ้าน";
  selectedPack = "";
  modalQty = 1;

  var editItem = (editingBillIndex !== -1 && billItems[editingBillIndex]) ? billItems[editingBillIndex] : null;
  var editOpts = (editItem && editItem.options) ? editItem.options : null;

  if (editItem && editOpts) {
    selectedIngIds = Array.isArray(editOpts.ingredientIds) ? editOpts.ingredientIds.slice() : [];
    selectedNoodle = editOpts.noodleType || "";
    selectedSpicy = editOpts.spicy || "เผ็ดปกติ";
    selectedKapraoVegs = Array.isArray(editOpts.kapraoVegs) ? editOpts.kapraoVegs.slice() : [];
    selectedAddon = (Array.isArray(editOpts.addons) && editOpts.addons.length > 0) ? editOpts.addons[0] : "";
    selectedSize = editOpts.portionSize || "ธรรมดา";
    selectedOrderType = editOpts.orderType || "กลับบ้าน";
    selectedPack = editOpts.packType || "";
    modalQty = editItem.qty || 1;
    document.getElementById("modalNoteInput").value = (editItem.note && editItem.note !== "-") ? editItem.note : "";
  } else {
    document.getElementById("modalNoteInput").value = "";
  }

  document.getElementById("modalQtyDisplay").innerText = String(modalQty);
  document.getElementById("modalErrorBox").style.display = "none";

  var confirmBtn = document.getElementById("btnConfirmDishModal");
  if (confirmBtn) confirmBtn.innerText = editItem ? "บันทึกการแก้ไข" : "เพิ่มลงบิล";

  var zBadge = document.getElementById("modalZoneBadge");
  if (zBadge) {
    zBadge.classList.toggle("is-noodle", menuObj.cat === "noodle");
    zBadge.innerText = menuObj.cat === "noodle" ? "ก๋วยเตี๋ยว · เกาเหลา" : "ข้าว · ตามสั่ง";
  }

  var ingSec = document.getElementById("modalIngSection");
  var ingChips = document.getElementById("modalIngChips");
  var ings = Array.isArray(menuObj.ingredients) ? menuObj.ingredients : [];
  if (ings.length > 0 && menuObj.maxMix !== 0) {
    ingSec.style.display = "block";
    document.getElementById("modalIngLabel").innerText = menuObj.ingredientTitle || "เลือกวัตถุดิบ";
    ingChips.innerHTML = "";
    ings.forEach(function(ing) {
      var blockedByKai = isIngredientBlockedByKaicheek(ing);
      var outOfStock = isIngredientOutOfStockForMenu(menuObj.id, ing);
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pos-opt-chip" + (selectedIngIds.indexOf(ing.id) !== -1 && !outOfStock ? " is-selected" : "");
      b.disabled = outOfStock;
      b.innerText = ing.chipLabel || ing.label;
      if (outOfStock) {
        var tg = document.createElement("span");
        tg.className = "chip-out-tag";
        tg.innerText = blockedByKai ? "งด" : "หมด";
        b.appendChild(tg);
      } else {
        b.onclick = function() { toggleModalIngredient(ing); };
      }
      ingChips.appendChild(b);
    });
  } else {
    ingSec.style.display = "none";
  }

  var noodleSec = document.getElementById("modalNoodleSection");
  var noodleChips = document.getElementById("modalNoodleChips");
  if (menuObj.hasNoodle) {
    noodleSec.style.display = "block";
    document.getElementById("modalNoodleLabel").innerText = menuObj.noodleTitle || "เลือกเส้น";
    noodleChips.innerHTML = "";
    var nOpts = menuObj.noodleOptions || DEFAULT_NOODLES;
    nOpts.forEach(function(nVal) {
      var nb = document.createElement("button");
      nb.type = "button";
      nb.className = "pos-opt-chip" + (selectedNoodle === nVal ? " is-selected" : "");
      nb.innerText = nVal;
      nb.onclick = function() {
        selectedNoodle = nVal;
        noodleChips.querySelectorAll(".pos-opt-chip").forEach(function(x) { x.classList.remove("is-selected"); });
        nb.classList.add("is-selected");
        refreshModalTitle();
      };
      noodleChips.appendChild(nb);
    });
  } else {
    noodleSec.style.display = "none";
  }

  var flavorSec = document.getElementById("modalFlavorSection");
  var spicySub = document.getElementById("modalSpicySub");
  var kapraoSub = document.getElementById("modalKapraoSub");
  flavorSec.style.display = (menuObj.spicy || menuObj.isKaprao) ? "block" : "none";

  if (menuObj.spicy) {
    spicySub.style.display = "block";
    var spChips = document.getElementById("modalSpicyChips");
    spChips.innerHTML = "";
    ["เผ็ดปกติ", "เผ็ดมาก", "เผ็ดน้อย", "ไม่เผ็ด"].forEach(function(sp) {
      var sb = document.createElement("button");
      sb.type = "button";
      sb.className = "pos-opt-chip" + (selectedSpicy === sp ? " is-selected" : "");
      sb.innerText = sp.replace("เผ็ด", "");
      sb.onclick = function() {
        selectedSpicy = sp;
        spChips.querySelectorAll(".pos-opt-chip").forEach(function(x) { x.classList.remove("is-selected"); });
        sb.classList.add("is-selected");
      };
      spChips.appendChild(sb);
    });
  } else {
    spicySub.style.display = "none";
  }

  if (menuObj.isKaprao) {
    kapraoSub.style.display = "block";
    var kvChips = document.getElementById("modalKapraoChips");
    kvChips.innerHTML = "";
    ["ใส่ถั่วฝักยาว", "ใส่หน่อไม้", "ไม่ใส่ใบกะเพรา"].forEach(function(kv) {
      var kb = document.createElement("button");
      kb.type = "button";
      kb.className = "pos-opt-chip" + (selectedKapraoVegs.indexOf(kv) !== -1 ? " is-selected" : "");
      kb.innerText = kv;
      kb.onclick = function() {
        var idx = selectedKapraoVegs.indexOf(kv);
        if (idx === -1) {
          selectedKapraoVegs.push(kv);
          kb.classList.add("is-selected");
        } else {
          selectedKapraoVegs.splice(idx, 1);
          kb.classList.remove("is-selected");
        }
      };
      kvChips.appendChild(kb);
    });
  } else {
    kapraoSub.style.display = "none";
  }

  var topSec = document.getElementById("modalToppingSection");
  var topChips = document.getElementById("modalToppingChips");
  if (menuObj.toppingType === "rice_egg") {
    topSec.style.display = "block";
    topChips.innerHTML = "";
    ["ไข่ดาวสุก", "ไข่ดาวไม่สุก", "ไข่เจียว"].forEach(function(eg) {
      var eb = document.createElement("button");
      eb.type = "button";
      eb.className = "pos-opt-chip" + (selectedAddon === eg ? " is-selected" : "");
      eb.innerText = eg;
      eb.onclick = function() {
        if (selectedAddon === eg) {
          selectedAddon = "";
          eb.classList.remove("is-selected");
        } else {
          selectedAddon = eg;
          topChips.querySelectorAll(".pos-opt-chip").forEach(function(x) { x.classList.remove("is-selected"); });
          eb.classList.add("is-selected");
        }
      };
      topChips.appendChild(eb);
    });
  } else {
    topSec.style.display = "none";
  }

  document.getElementById("modalSizeWrap").style.display = (menuObj.hasSize !== false) ? "block" : "none";
  document.querySelectorAll("#modalSizeWrap .pos-opt-chip").forEach(function(b) {
    b.classList.toggle("is-selected", b.getAttribute("data-size") === selectedSize);
  });
  document.querySelectorAll("[data-otype]").forEach(function(b) {
    b.classList.toggle("is-selected", b.getAttribute("data-otype") === selectedOrderType);
  });
  updateModalPackVisibility();
  document.querySelectorAll("[data-pack]").forEach(function(b) {
    b.classList.toggle("is-selected", b.getAttribute("data-pack") === selectedPack);
  });
  refreshModalTitle();

  document.body.classList.add("modal-open");
  document.getElementById("dishModalBackdrop").classList.add("is-visible");
}

function closeDishModal() {
  selectedMenu = null;
  editingBillIndex = -1;
  document.body.classList.remove("modal-open");
  document.getElementById("dishModalBackdrop").classList.remove("is-visible");
}

function onDishModalBackdropClick(ev) {
  if (ev && ev.target && ev.target.id === "dishModalBackdrop") closeDishModal();
}

function autoSwitchComboIfMatched() {
  if (!selectedMenu || !Array.isArray(selectedMenu.ingredients)) return;
  var mainIds = selectedIngIds.filter(function(id) {
    var f = selectedMenu.ingredients.find(function(x) { return x.id === id; });
    return f && !f.isExtraSide;
  });
  if (mainIds.length < 2) return;

  for (var i = 0; i < selectedMenu.ingredients.length; i++) {
    var cand = selectedMenu.ingredients[i];
    if (!cand.singleSelect || !Array.isArray(cand.includes) || cand.includes.length !== mainIds.length) continue;
    var match = cand.includes.every(function(reqId) { return mainIds.indexOf(reqId) !== -1; });
    if (match && !isIngredientOutOfStockForMenu(selectedMenu.id, cand)) {
      selectedIngIds = selectedIngIds.filter(function(id) {
        var f = selectedMenu.ingredients.find(function(x) { return x.id === id; });
        return f && f.isExtraSide;
      });
      selectedIngIds.push(cand.id);
      break;
    }
  }
}

function toggleModalIngredient(ing) {
  if (!selectedMenu) return;
  var ings = selectedMenu.ingredients || [];
  var maxMix = selectedMenu.maxMix || 1;
  var idx = selectedIngIds.indexOf(ing.id);

  if (ing.isExtraSide) {
    if (idx === -1) selectedIngIds.push(ing.id);
    else selectedIngIds.splice(idx, 1);
  } else if (idx !== -1) {
    selectedIngIds.splice(idx, 1);
    selectedIngIds = selectedIngIds.filter(function(id) {
      var f = ings.find(function(x) { return x.id === id; });
      return !(f && f.requires === ing.id);
    });
  } else if (maxMix === 1 || ing.singleSelect) {
    selectedIngIds = selectedIngIds.filter(function(id) {
      var f = ings.find(function(x) { return x.id === id; });
      return f && f.isExtraSide;
    });
    selectedIngIds.push(ing.id);
  } else {
    selectedIngIds = selectedIngIds.filter(function(id) {
      var f = ings.find(function(x) { return x.id === id; });
      if (!f) return false;
      if (f.isExtraSide) return true;
      if (f.singleSelect) return false;
      return Boolean(ing.group && f.group === ing.group);
    });

    if (ing.requires && selectedIngIds.indexOf(ing.requires) === -1) {
      selectedIngIds.push(ing.requires);
    }
    selectedIngIds.push(ing.id);

    var mainIds = selectedIngIds.filter(function(id) {
      var f = ings.find(function(x) { return x.id === id; });
      return f && !f.isExtraSide;
    });
    while (mainIds.length > maxMix) {
      var drop = mainIds.find(function(id) { return id !== ing.id && id !== ing.requires; });
      if (!drop) break;
      mainIds = mainIds.filter(function(id) { return id !== drop; });
      selectedIngIds = selectedIngIds.filter(function(id) { return id !== drop; });
    }

    autoSwitchComboIfMatched();
  }

  document.querySelectorAll("#modalIngChips .pos-opt-chip").forEach(function(chip, i) {
    var item = ings[i];
    if (item) chip.classList.toggle("is-selected", selectedIngIds.indexOf(item.id) !== -1);
  });
  refreshModalTitle();
}

function selectModalSize(sz, btnEl) {
  selectedSize = sz;
  document.querySelectorAll("#modalSizeWrap .pos-opt-chip").forEach(function(b) { b.classList.remove("is-selected"); });
  if (btnEl) btnEl.classList.add("is-selected");
}

function selectModalOrderType(ot, btnEl) {
  selectedOrderType = ot;
  document.querySelectorAll("[data-otype]").forEach(function(b) { b.classList.remove("is-selected"); });
  if (btnEl) btnEl.classList.add("is-selected");
  updateModalPackVisibility();
}

function updateModalPackVisibility() {
  var wrap = document.getElementById("modalPackWrap");
  if (!wrap) return;
  if (selectedMenu && selectedMenu.canAsDish && selectedOrderType === "กลับบ้าน") {
    wrap.style.display = "block";
  } else {
    wrap.style.display = "none";
    selectedPack = "";
    document.querySelectorAll("[data-pack]").forEach(function(b) { b.classList.remove("is-selected"); });
  }
}

function selectModalPack(pk, btnEl) {
  selectedPack = (selectedPack === pk) ? "" : pk;
  document.querySelectorAll("[data-pack]").forEach(function(b) {
    b.classList.toggle("is-selected", b.getAttribute("data-pack") === selectedPack);
  });
}

function appendQuickNote(tag) {
  var inp = document.getElementById("modalNoteInput");
  if (!inp) return;
  var cur = inp.value.trim();
  if (!cur) inp.value = tag;
  else if (cur.indexOf(tag) === -1) inp.value = cur + ", " + tag;
}

function stepModalQty(delta) {
  if (modalQty + delta < 1) return;
  modalQty += delta;
  document.getElementById("modalQtyDisplay").innerText = String(modalQty);
}

function composeDishTitle() {
  if (!selectedMenu) return "";
  var base = selectedMenu.name.replace(/\n/g, "");
  var chosen = selectedIngIds.map(function(id) {
    return (selectedMenu.ingredients || []).find(function(x) { return x.id === id; });
  }).filter(Boolean);

  if (chosen.length === 0) return base;
  var mainIngs = chosen.filter(function(x) { return !x.isExtraSide; });
  var sideIngs = chosen.filter(function(x) { return x.isExtraSide; });
  var sideTxt = sideIngs.length ? (" + " + sideIngs.map(function(s) { return s.label; }).join(" + ")) : "";

  if (mainIngs.length === 0) return base + sideTxt;

  if (Array.isArray(selectedMenu.specialCombos) && mainIngs.length >= 2) {
    var mIds = mainIngs.map(function(x) { return x.id; });
    var combo = selectedMenu.specialCombos.find(function(c) {
      return c.ids.length === mIds.length && c.ids.every(function(id) { return mIds.indexOf(id) !== -1; });
    });
    if (combo && combo.label) {
      return combo.label.replace("{BASE}", selectedNoodle || "สุกี้") + sideTxt;
    }
  }

  if (mainIngs.length === 1 && mainIngs[0].fullLabel) return mainIngs[0].fullLabel + sideTxt;
  var ingTxt = mainIngs.map(function(x) { return x.label; }).join(" + ");
  if (selectedMenu.namePattern === "khao_garlic") return "ข้าว" + ingTxt + "กระเทียม" + sideTxt;
  if (selectedMenu.namePattern === "suki") return (selectedNoodle || "สุกี้") + ingTxt + sideTxt;
  if (selectedMenu.namePattern === "noodle_soup") return "ก๋วยเตี๋ยว" + ingTxt + (selectedMenu.soupSuffix || "") + sideTxt;
  return base + ingTxt + sideTxt;
}

function refreshModalTitle() {
  var el = document.getElementById("modalDishTitle");
  if (!el || !selectedMenu) return;
  var name = composeDishTitle();
  if (selectedMenu.hasNoodle && selectedMenu.id !== "suki" && selectedNoodle) {
    name += " (" + selectedNoodle + ")";
  }
  el.innerText = name;
}

function getUnitWordForPhoneItem(menuObj, orderType, packType) {
  if (orderType === "กลับบ้าน") {
    if (packType === "สั่งเป็นกับข้าว" || menuObj.cat === "noodle" || menuObj.id === "radna" || menuObj.id === "rice" || menuObj.id === "khaotom") {
      return "ถุง";
    }
    return "กล่อง";
  }
  if ((menuObj.cat === "noodle" && menuObj.id !== "rice") || menuObj.id === "khaotom") {
    return "ชาม";
  }
  return "จาน";
}

function confirmDishToBill() {
  if (!selectedMenu) return;
  var errEl = document.getElementById("modalErrorBox");
  errEl.style.display = "none";

  var ings = Array.isArray(selectedMenu.ingredients) ? selectedMenu.ingredients : [];
  var mainIngs = ings.filter(function(x) { return !x.isExtraSide; });
  var chosenIngs = selectedIngIds.map(function(id) {
    return ings.find(function(x) { return x.id === id; });
  }).filter(Boolean);
  var chosenMain = chosenIngs.filter(function(x) { return !x.isExtraSide; });

  if (mainIngs.length > 0 && selectedMenu.maxMix !== 0 && !selectedMenu.optionalIngredient && chosenMain.length === 0) {
    errEl.style.display = "block";
    errEl.innerText = "กรุณาเลือกวัตถุดิบก่อนเพิ่มลงบิล";
    return;
  }

  if (selectedMenu.hasNoodle && !selectedNoodle) {
    errEl.style.display = "block";
    errEl.innerText = "กรุณาเลือกเส้น/รูปแบบก่อนเพิ่มลงบิล";
    return;
  }

  if (selectedMenu.canAsDish && selectedOrderType === "กลับบ้าน" && !selectedPack) {
    errEl.style.display = "block";
    errEl.innerText = "กรุณาเลือก ใส่กล่องราดข้าว หรือ สั่งเป็นกับข้าว";
    return;
  }

  var composedName = composeDishTitle();
  var parts = [composedName];
  if (selectedNoodle && selectedMenu.id !== "suki") parts.push("(" + selectedNoodle + ")");
  if (selectedKapraoVegs.length) parts.push(selectedKapraoVegs.join(" "));
  if (selectedMenu.spicy) parts.push(selectedSpicy);
  if (selectedAddon) parts.push("+ " + selectedAddon);
  if (selectedPack) parts.push("(" + selectedPack + ")");
  if (selectedMenu.hasSize !== false) parts.push("(" + selectedSize + ")");

  var dishCoreLabel = parts.join(" ");
  var menuLabel = dishCoreLabel + " · " + selectedOrderType;
  var noteText = (document.getElementById("modalNoteInput").value || "").trim() || "-";
  var unitWord = getUnitWordForPhoneItem(selectedMenu, selectedOrderType, selectedPack);

  var itemObj = {
    signature: menuLabel + "||" + noteText,
    baseMenu: composedName,
    dishCoreLabel: dishCoreLabel,
    orderTypeSuffix: selectedOrderType,
    cat: selectedMenu.cat,
    cook: selectedMenu.cook || (selectedMenu.cat === "noodle" ? "cook1" : "cook2"),
    qty: modalQty,
    unitWord: unitWord,
    menuLabel: menuLabel,
    menu: menuLabel,
    note: noteText,
    done: false,
    options: {
      menuId: selectedMenu.id,
      composedMenuName: composedName,
      ingredientIds: chosenIngs.map(function(x) { return x.id; }),
      ingredientLabels: chosenIngs.map(function(x) { return x.label; }),
      noodleType: selectedNoodle,
      kapraoVegs: selectedKapraoVegs.slice(),
      hasSpicy: Boolean(selectedMenu.spicy),
      spicy: selectedSpicy,
      addons: selectedAddon ? [selectedAddon] : [],
      packType: selectedPack,
      hasSize: selectedMenu.hasSize !== false,
      portionSize: selectedSize,
      orderType: selectedOrderType,
      takeawayExtras: []
    }
  };

  if (editingBillIndex !== -1 && billItems[editingBillIndex]) {
    billItems[editingBillIndex] = itemObj;
  } else {
    billItems.push(itemObj);
  }

  saveBill();
  renderBill();
  renderMenuPanels();
  closeDishModal();
  playBeep([784]);
}

function editBillItem(idx) {
  var item = billItems[idx];
  if (!item || typeof MENU_LIST === "undefined") return;
  var mId = item.options && item.options.menuId ? item.options.menuId : "";
  var found = MENU_LIST.find(function(m) { return m.id === mId; });
  if (found) openDishModal(found, idx);
}

function saveBill() {
  try { localStorage.setItem(PHONE_BILL_KEY, JSON.stringify(billItems)); } catch (e) {}
}

function loadBill() {
  try {
    var raw = localStorage.getItem(PHONE_BILL_KEY);
    if (raw) billItems = JSON.parse(raw) || [];
  } catch (e) {}
}

function renderBill() {
  var listEl = document.getElementById("billItemsContainer");
  var badgeEl = document.getElementById("billTotalBadge");
  var mobBadge = document.getElementById("mobileBillBadge");
  var clearBtn = document.getElementById("btnClearBill");
  var sendBtn = document.getElementById("btnSubmitOrder");

  var total = billItems.reduce(function(acc, x) { return acc + (x.qty || 1); }, 0);
  if (badgeEl) badgeEl.innerText = String(total);
  if (mobBadge) {
    mobBadge.innerText = String(total);
    mobBadge.classList.toggle("is-hidden", total <= 0);
  }
  if (clearBtn) clearBtn.style.display = billItems.length > 0 ? "inline-block" : "none";
  if (sendBtn) sendBtn.disabled = billItems.length === 0;

  if (billItems.length === 0) {
    listEl.innerHTML = '<div class="empty-bill-box">แตะเลือกเมนูเพื่อเพิ่มลงบิล</div>';
    return;
  }

  listEl.innerHTML = "";
  billItems.forEach(function(it, idx) {
    var qty = it.qty || 1;
    var unit = it.unitWord || "รายการ";
    var minusDisabled = qty <= 1 ? " disabled" : "";
    var noteHtml = (it.note && it.note !== "-") ? '<div class="bill-row-note">หมายเหตุ: ' + escapeHtml(it.note) + '</div>' : "";

    var row = document.createElement("div");
    row.className = "bill-row-card";
    row.innerHTML =
      '<div class="bill-row-title">' + (idx + 1) + '. ' + escapeHtml(it.menuLabel) + ' <span class="bill-row-qty-inline">' + qty + ' ' + escapeHtml(unit) + '</span></div>' +
      noteHtml +
      '<div class="bill-row-bottom">' +
        '<div class="bill-row-actions-left">' +
          '<button type="button" class="btn-bill-mini is-edit" onclick="editBillItem(' + idx + ')">แก้ไข</button>' +
          '<button type="button" class="btn-bill-mini is-del" onclick="removeBillItem(' + idx + ')">ลบ</button>' +
        '</div>' +
        '<div class="bill-qty-pill">' +
          '<button type="button" class="bill-qty-circle" onclick="stepBillItem(' + idx + ', -1)"' + minusDisabled + '>−</button>' +
          '<span class="bill-qty-num">' + qty + '</span>' +
          '<button type="button" class="bill-qty-circle plus" onclick="stepBillItem(' + idx + ', 1)">+</button>' +
        '</div>' +
      '</div>';
    listEl.appendChild(row);
  });
}

function stepBillItem(idx, delta) {
  if (!billItems[idx] || (billItems[idx].qty || 1) + delta < 1) return;
  billItems[idx].qty += delta;
  saveBill();
  renderBill();
  renderMenuPanels();
}

function removeBillItem(idx) {
  billItems.splice(idx, 1);
  saveBill();
  renderBill();
  renderMenuPanels();
}

function clearCurrentBill() {
  billItems = [];
  saveBill();
  renderBill();
  renderMenuPanels();
}

function getQueue() {
  try {
    var raw = localStorage.getItem(PHONE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

function setQueue(q) {
  try { localStorage.setItem(PHONE_QUEUE_KEY, JSON.stringify(q)); } catch (e) {}
}

function updateQueueJob(batchId, patchFn) {
  var q = getQueue();
  for (var i = 0; i < q.length; i++) {
    if (q[i].batchId === batchId) {
      patchFn(q[i]);
      setQueue(q);
      break;
    }
  }
}

function flushQueue() {
  if (isFlushing) return;
  var q = getQueue();
  if (!q.length) return;

  isFlushing = true;
  var job = q[0];

  var fbPromise = (job.firebaseSent || typeof FIREBASE_DB_URL !== "string" || FIREBASE_DB_URL.indexOf("http") !== 0)
    ? Promise.resolve(true)
    : fetch(FIREBASE_DB_URL + "/orders/" + encodeURIComponent(job.batchId) + ".json", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: job.batchId,
          deviceId: job.deviceId,
          orderDate: job.orderDate,
          createdAt: job.createdAt,
          time: job.time,
          customer: job.customer,
          sourceChannel: "phone",
          telegramEnabled: Boolean(job.telegramEnabled),
          items: job.items
        }),
        keepalive: true
      }).then(function(res) {
        if (!res.ok) throw new Error("fb_err");
        updateQueueJob(job.batchId, function(x) { x.firebaseSent = true; });
        return true;
      });

  var gsPromise = (job.scriptSent || typeof SCRIPT_URL !== "string" || SCRIPT_URL.indexOf("http") !== 0)
    ? Promise.resolve(true)
    : fetch(SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          batchId: job.batchId,
          deviceId: job.deviceId,
          orderDate: job.orderDate,
          createdAt: job.createdAt,
          time: job.time,
          customer: job.customer,
          sourceChannel: "phone",
          telegramEnabled: Boolean(job.telegramEnabled),
          items: job.items
        }),
        keepalive: true
      }).then(function(res) {
        if (!res.ok) throw new Error("gs_err");
        return res.text();
      }).then(function(text) {
        var r = JSON.parse(text);
        if (!r || r.status !== "success") throw new Error("gs_fail");
        updateQueueJob(job.batchId, function(x) { x.scriptSent = true; });
        return true;
      });

  Promise.allSettled([fbPromise, gsPromise]).then(function(results) {
    var fbOk = results[0].status === "fulfilled";
    var gsOk = results[1].status === "fulfilled";
    if (fbOk && gsOk) {
      var rest = getQueue().filter(function(x) { return x.batchId !== job.batchId; });
      setQueue(rest);
      isFlushing = false;
      if (rest.length > 0) flushQueue();
    } else {
      isFlushing = false;
    }
  });
}

function submitPhoneOrder() {
  var custInput = document.getElementById("customerInput");
  var custErr = document.getElementById("customerErrorBox");
  var subErr = document.getElementById("submitErrorBox");
  var okBanner = document.getElementById("submitSuccessBanner");

  if (custErr) custErr.style.display = "none";
  if (subErr) subErr.style.display = "none";

  if (billItems.length === 0) {
    subErr.style.display = "block";
    subErr.innerText = "ยังไม่มีรายการอาหารในบิล";
    return;
  }

  var now = new Date();
  var hh = String(now.getHours()).padStart(2, "0");
  var mm = String(now.getMinutes()).padStart(2, "0");
  var timeStr = hh + ":" + mm + " น.";

  // ลำดับ: ชื่อที่พิมพ์ > โต๊ะที่เลือก > โทรตามเวลา
  var rawCustomer = (custInput ? custInput.value : "").trim();
  var customer = rawCustomer || selectedPhoneTable || ("โทร " + hh + ":" + mm);

  var todayKey = getTodayStr();
  var batchId = "ph_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
  var itemsCopy = billItems.map(function(x) { return Object.assign({}, x); });
  var totalQty = itemsCopy.reduce(function(s, x) { return s + (x.qty || 1); }, 0);

  var q = getQueue();
  q.push({
    batchId: batchId,
    deviceId: getDeviceId(),
    orderDate: todayKey,
    createdAt: Date.now(),
    time: timeStr,
    customer: customer,
    sourceChannel: "phone",
    telegramEnabled: Boolean(isTelegramOn),
    items: itemsCopy,
    firebaseSent: false,
    scriptSent: false
  });
  setQueue(q);
  flushQueue();

  sentCalls.unshift({
    batchId: batchId,
    orderDate: todayKey,
    time: timeStr,
    customer: customer,
    totalQty: totalQty,
    items: itemsCopy
  });
  saveSentCalls();
  renderSentCalls();

  billItems = [];
  saveBill();
  renderBill();
  renderMenuPanels();
  if (custInput) custInput.value = "";
  selectedPhoneTable = "";
  updatePhoneTableUI();

  playBeep([587.33, 880, 1046.5]);
  if (okBanner) {
    okBanner.style.display = "block";
    okBanner.innerText = "✓ ส่งของ " + customer + " (" + totalQty + " รายการ) เข้าครัวแล้ว";
    setTimeout(function() { okBanner.style.display = "none"; }, 3200);
  }
}

function saveSentCalls() {
  try { localStorage.setItem(PHONE_CALLS_KEY, JSON.stringify(sentCalls.slice(0, 30))); } catch (e) {}
}

function loadSentCalls() {
  try {
    var raw = localStorage.getItem(PHONE_CALLS_KEY);
    if (raw) sentCalls = JSON.parse(raw) || [];
  } catch (e) {}
}

function renderSentCalls() {
  var sec = document.getElementById("sentCallsSection");
  var box = document.getElementById("sentCallsContainer");
  if (!box) return;

  var today = getTodayStr();
  var list = sentCalls.filter(function(x) { return x.orderDate === today; });

  if (list.length === 0) {
    if (sec) sec.style.display = "none";
    box.innerHTML = "";
    return;
  }

  if (sec) sec.style.display = "block";
  box.innerHTML = "";

  var itemNumber = 0;
  list.forEach(function(b, billIdx) {
    var items = Array.isArray(b.items) ? b.items : [];
    items.forEach(function(it) {
      itemNumber += 1;
      var fullTitle = String(it.menuLabel || it.menu || "");
      var dishPart = fullTitle;
      var suffixPart = "";
      var splitIdx = fullTitle.lastIndexOf(" · ");
      if (splitIdx !== -1) {
        dishPart = fullTitle.substring(0, splitIdx).trim();
        suffixPart = fullTitle.substring(splitIdx + 3).trim();
      }
      var qtyNum = it.qty || 1;
      var unitWord = it.unitWord || "รายการ";
      var rightText = suffixPart
        ? ("· " + suffixPart + " " + qtyNum + " " + unitWord)
        : ("· " + qtyNum + " " + unitWord);
      var noteHtml = (it.note && it.note !== "-")
        ? '<div class="cart-sent-note-line">หมายเหตุ: ' + escapeHtml(it.note) + '</div>'
        : "";

      var row = document.createElement("div");
      row.className = "cart-sent-item";
      row.onclick = function() { openRepeatModal(billIdx); };
      row.innerHTML =
        '<div class="cart-sent-top-row">' +
          '<div class="cart-sent-dish-text">' + itemNumber + '. ' + escapeHtml(dishPart) + '</div>' +
          '<div class="cart-sent-type-right">' + escapeHtml(rightText) + '</div>' +
        '</div>' +
        '<div class="cart-sent-meta-row">' +
          '<span class="cart-sent-cust-time">' + escapeHtml(b.customer) + ' · ' + escapeHtml(b.time) + '</span>' +
          '<span class="sync-status done">ส่งสำเร็จแล้ว</span>' +
        '</div>' +
        noteHtml;
      box.appendChild(row);
    });
  });
}

function openRepeatModal(idx) {
  var today = getTodayStr();
  var list = sentCalls.filter(function(x) { return x.orderDate === today; });
  var b = list[idx];
  if (!b) return;

  document.getElementById("repeatModalTitle").innerText = b.customer + " (" + b.time + ")";
  var lines = (b.items || []).map(function(it, i) {
    var line = (i + 1) + ". " + (it.menuLabel || it.menu) + " (" + (it.qty || 1) + " " + (it.unitWord || "รายการ") + ")";
    if (it.note && it.note !== "-") line += "\n    หมายเหตุ: " + it.note;
    return line;
  });

  document.getElementById("repeatModalContent").innerText = lines.join("\n");
  document.getElementById("repeatModalBackdrop").classList.add("is-visible");
}

function closeRepeatModal() {
  document.getElementById("repeatModalBackdrop").classList.remove("is-visible");
}

function startSettingsPolling() {
  if (settingsPollTimer) clearInterval(settingsPollTimer);
  settingsPollTimer = setInterval(function() {
    if (!document.hidden) syncSettingsFromFirebase();
  }, 15000);
}

function initPhonePosApp() {
  loadPrefs();
  loadBill();
  loadSentCalls();
  renderMenuPanels();
  renderBill();
  renderSentCalls();
  syncSettingsFromFirebase();
  startSettingsPolling();
  flushQueue();
  switchMobileTab("menu");

  window.addEventListener("online", function() {
    syncSettingsFromFirebase();
    flushQueue();
  });
  document.addEventListener("visibilitychange", function() {
    if (!document.hidden) {
      syncSettingsFromFirebase();
      flushQueue();
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPhonePosApp);
} else {
  initPhonePosApp();
}