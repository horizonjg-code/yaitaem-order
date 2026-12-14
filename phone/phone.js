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

var billItems = [];
var sentCalls = [];
var isSoundOn = true;
var isTelegramOn = true;
var audioCtx = null;
var isFlushing = false;

function getTodayStr() {
  var d = new Date();
  return d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0");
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
  if (tgChk) {
    tgChk.checked = isTelegramOn;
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
  if (ev && ev.target && ev.target.id === "phoneSettingsBackdrop") {
    closePhoneSettingsModal();
  }
}

function applyPrefix(prefix) {
  var inp = document.getElementById("customerInput");
  if (!inp) return;
  var cur = inp.value.trim();
  if (!cur) inp.value = prefix;
  else if (cur.indexOf(prefix) !== 0) inp.value = prefix + cur;
  document.getElementById("customerErrorBox").style.display = "none";
  inp.focus();
}

function clearCustomerField() {
  var inp = document.getElementById("customerInput");
  if (inp) {
    inp.value = "";
    inp.focus();
  }
  document.getElementById("customerErrorBox").style.display = "none";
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
  var pillBg = document.getElementById("phoneNavPillBg");
  var btns = document.querySelectorAll(".fb-nav-pill");

  btns.forEach(function(b) {
    b.classList.toggle("active", b.getAttribute("data-tab") === tabKey);
  });

  if (pillBg) {
    pillBg.style.transform = tabKey === "bill" ? "translate3d(calc(100% + 5px), 0, 0)" : "translate3d(0%, 0, 0)";
  }

  if (menuCol && billCol) {
    menuCol.classList.toggle("is-mobile-hidden", tabKey !== "menu");
    billCol.classList.toggle("is-mobile-hidden", tabKey !== "bill");
  }
  window.scrollTo({ top: 0, behavior: "auto" });
}

function isMenuAvailableToday(menuObj) {
  if (!menuObj) return false;
  if (Array.isArray(menuObj.allowedDays) && menuObj.allowedDays.length > 0) {
    return menuObj.allowedDays.indexOf(new Date().getDay()) !== -1;
  }
  return true;
}

function getMenuQtyInBill(menuId) {
  var sum = 0;
  billItems.forEach(function(it) {
    if (it.options && it.options.menuId === menuId) sum += (it.qty || 1);
  });
  return sum;
}

function renderMenuPanels() {
  var noodleGrid = document.getElementById("noodleTileGrid");
  var riceGrid = document.getElementById("riceTileGrid");
  if (!noodleGrid || !riceGrid || typeof MENU_LIST === "undefined") return;

  noodleGrid.innerHTML = "";
  riceGrid.innerHTML = "";

  var noodleCount = 0;
  var riceCount = 0;

  MENU_LIST.forEach(function(m) {
    var cleanName = m.name.replace(/\n/g, "");
    var avail = isMenuAvailableToday(m);
    var inBill = getMenuQtyInBill(m.id);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "menu-tile-btn" + (inBill > 0 ? " has-in-bill" : "");
    btn.disabled = !avail;

    var titleSpan = document.createElement("span");
    titleSpan.innerText = cleanName;
    btn.appendChild(titleSpan);

    if (!avail) {
      var offBadge = document.createElement("span");
      offBadge.className = "tile-badge is-day-off";
      offBadge.innerText = "เฉพาะวัน";
      btn.appendChild(offBadge);
    } else if (inBill > 0) {
      var cntBadge = document.createElement("span");
      cntBadge.className = "tile-badge";
      cntBadge.innerText = "ในบิล ×" + inBill;
      btn.appendChild(cntBadge);
    }

    if (avail) {
      btn.onclick = function() { openDishModal(m); };
    }

    if (m.cat === "noodle") {
      noodleGrid.appendChild(btn);
      noodleCount++;
    } else {
      riceGrid.appendChild(btn);
      riceCount++;
    }
  });

  document.getElementById("noodleMenuCount").innerText = noodleCount + " เมนู";
  document.getElementById("riceMenuCount").innerText = riceCount + " เมนู";
}

function openDishModal(menuObj) {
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

  document.getElementById("modalNoteInput").value = "";
  document.getElementById("modalQtyDisplay").innerText = "1";
  document.getElementById("modalErrorBox").style.display = "none";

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
      var b = document.createElement("button");
      b.type = "button";
      b.className = "pos-opt-chip";
      b.innerText = ing.chipLabel || ing.label;
      b.onclick = function() { toggleModalIngredient(ing); };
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
      nb.className = "pos-opt-chip";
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
      sb.className = "pos-opt-chip" + (sp === "เผ็ดปกติ" ? " is-selected" : "");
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
      kb.className = "pos-opt-chip";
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
      eb.className = "pos-opt-chip";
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
    b.classList.toggle("is-selected", b.getAttribute("data-size") === "ธรรมดา");
  });
  document.querySelectorAll("[data-otype]").forEach(function(b) {
    b.classList.toggle("is-selected", b.getAttribute("data-otype") === "กลับบ้าน");
  });
  updateModalPackVisibility();
  refreshModalTitle();

  document.body.classList.add("modal-open");
  document.getElementById("dishModalBackdrop").classList.add("is-visible");
}

function closeDishModal() {
  selectedMenu = null;
  document.body.classList.remove("modal-open");
  document.getElementById("dishModalBackdrop").classList.remove("is-visible");
}

function onDishModalBackdropClick(ev) {
  if (ev && ev.target && ev.target.id === "dishModalBackdrop") closeDishModal();
}

function toggleModalIngredient(ing) {
  if (!selectedMenu) return;
  var maxMix = selectedMenu.maxMix || 1;
  var idx = selectedIngIds.indexOf(ing.id);

  if (ing.isExtraSide) {
    if (idx === -1) selectedIngIds.push(ing.id);
    else selectedIngIds.splice(idx, 1);
  } else {
    var mainIds = selectedIngIds.filter(function(id) {
      var found = (selectedMenu.ingredients || []).find(function(x) { return x.id === id; });
      return found && !found.isExtraSide;
    });

    if (idx !== -1) {
      selectedIngIds.splice(idx, 1);
    } else {
      if (maxMix === 1 || ing.singleSelect) {
        mainIds.forEach(function(mid) {
          var p = selectedIngIds.indexOf(mid);
          if (p !== -1) selectedIngIds.splice(p, 1);
        });
        selectedIngIds.push(ing.id);
      } else {
        if (mainIds.length >= maxMix) {
          var oldest = mainIds.shift();
          var op = selectedIngIds.indexOf(oldest);
          if (op !== -1) selectedIngIds.splice(op, 1);
        }
        if (ing.requires && selectedIngIds.indexOf(ing.requires) === -1) {
          selectedIngIds.push(ing.requires);
        }
        selectedIngIds.push(ing.id);
      }
    }
  }

  document.querySelectorAll("#modalIngChips .pos-opt-chip").forEach(function(chip, i) {
    var item = selectedMenu.ingredients[i];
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

function confirmDishToBill() {
  if (!selectedMenu) return;
  var errEl = document.getElementById("modalErrorBox");
  errEl.style.display = "none";

  var ings = Array.isArray(selectedMenu.ingredients) ? selectedMenu.ingredients : [];
  var mainIngs = ings.filter(function(x) { return !x.isExtraSide; });
  var chosenMain = selectedIngIds.filter(function(id) {
    var f = ings.find(function(x) { return x.id === id; });
    return f && !f.isExtraSide;
  });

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

  var menuLabel = parts.join(" ") + " · " + selectedOrderType;
  var noteText = (document.getElementById("modalNoteInput").value || "").trim() || "-";
  var unitWord = "จาน";
  if (selectedOrderType === "กลับบ้าน") {
    unitWord = (selectedPack === "สั่งเป็นกับข้าว" || selectedMenu.cat === "noodle" || selectedMenu.id === "radna" || selectedMenu.id === "rice") ? "ถุง" : "กล่อง";
  } else if (selectedMenu.cat === "noodle" && selectedMenu.id !== "rice") {
    unitWord = "ชาม";
  }

  billItems.push({
    signature: menuLabel + "||" + noteText,
    baseMenu: composedName,
    dishCoreLabel: parts.join(" "),
    orderTypeSuffix: selectedOrderType,
    cat: selectedMenu.cat,
    cook: selectedMenu.cook || (selectedMenu.cat === "noodle" ? "cook1" : "cook2"),
    qty: modalQty,
    unitWord: unitWord,
    menuLabel: menuLabel,
    menu: menuLabel,
    note: noteText,
    options: {
      menuId: selectedMenu.id,
      composedMenuName: composedName,
      ingredientIds: selectedIngIds.slice(),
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
  });

  saveBill();
  renderBill();
  renderMenuPanels();
  closeDishModal();
  playBeep([784]);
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
  if (badgeEl) badgeEl.innerText = total + " รายการ";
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
    var row = document.createElement("div");
    row.className = "bill-row-card " + (it.cat === "noodle" ? "is-noodle" : "is-rice");
    var noteHtml = (it.note && it.note !== "-") ? '<div class="bill-row-note">หมายเหตุ: ' + it.note + '</div>' : "";
    row.innerHTML =
      '<div class="bill-row-title">' + (idx + 1) + '. ' + it.menuLabel + '</div>' +
      noteHtml +
      '<div class="bill-row-bottom">' +
        '<span class="bill-row-qty-tag">' + (it.qty || 1) + ' ' + (it.unitWord || "รายการ") + '</span>' +
        '<div class="bill-row-controls">' +
          '<button type="button" class="btn-bill-mini" onclick="stepBillItem(' + idx + ', -1)">−</button>' +
          '<button type="button" class="btn-bill-mini" onclick="stepBillItem(' + idx + ', 1)">+</button>' +
          '<button type="button" class="btn-bill-mini is-del" onclick="removeBillItem(' + idx + ')">ลบ</button>' +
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

function flushQueue() {
  if (isFlushing) return;
  var q = getQueue();
  if (!q.length || typeof SCRIPT_URL !== "string" || SCRIPT_URL.indexOf("http") !== 0) return;

  isFlushing = true;
  var job = q[0];
  fetch(SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(job),
    keepalive: true
  })
  .then(function() {
    var rest = getQueue().filter(function(x) { return x.batchId !== job.batchId; });
    setQueue(rest);
    isFlushing = false;
    if (rest.length > 0) flushQueue();
  })
  .catch(function() {
    isFlushing = false;
  });
}

function submitPhoneOrder() {
  var custInput = document.getElementById("customerInput");
  var custErr = document.getElementById("customerErrorBox");
  var subErr = document.getElementById("submitErrorBox");
  var okBanner = document.getElementById("submitSuccessBanner");

  custErr.style.display = "none";
  subErr.style.display = "none";

  var customer = (custInput ? custInput.value : "").trim();
  if (!customer) {
    switchMobileTab("menu");
    custErr.style.display = "block";
    custErr.innerText = "กรุณาระบุชื่อลูกค้า หรือเบอร์โทรก่อนส่งเข้าครัว";
    if (custInput) custInput.focus();
    return;
  }

  if (billItems.length === 0) {
    subErr.style.display = "block";
    subErr.innerText = "ยังไม่มีรายการอาหารในบิล";
    return;
  }

  var now = new Date();
  var timeStr = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0") + " น.";
  var todayKey = getTodayStr();
  var batchId = "ph_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
  var itemsCopy = billItems.map(function(x) { return Object.assign({}, x); });
  var totalQty = itemsCopy.reduce(function(s, x) { return s + (x.qty || 1); }, 0);

  var payload = {
    batchId: batchId,
    deviceId: getDeviceId(),
    orderDate: todayKey,
    createdAt: Date.now(),
    time: timeStr,
    customer: customer,
    sourceChannel: "phone",
    telegramEnabled: Boolean(isTelegramOn),
    items: itemsCopy
  };

  if (typeof FIREBASE_DB_URL === "string" && FIREBASE_DB_URL.indexOf("http") === 0) {
    fetch(FIREBASE_DB_URL + "/orders/" + batchId + ".json", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true
    }).catch(function(e) { console.error(e); });
  }

  var q = getQueue();
  q.push(payload);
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
  var box = document.getElementById("sentCallsContainer");
  if (!box) return;
  var today = getTodayStr();
  var list = sentCalls.filter(function(x) { return x.orderDate === today; });

  if (list.length === 0) {
    box.innerHTML = '<div class="empty-bill-box">ยังไม่มีประวัติสายวันนี้</div>';
    return;
  }

  box.innerHTML = "";
  list.forEach(function(b, i) {
    var row = document.createElement("div");
    row.className = "sent-call-row";
    row.onclick = function() { openRepeatModal(i); };
    row.innerHTML =
      '<div>' +
        '<div class="sent-call-cust">' + b.customer + '</div>' +
        '<div class="sent-call-sub">' + b.time + ' · ' + b.totalQty + ' รายการ</div>' +
      '</div>' +
      '<span class="btn-repeat-tag">ทวนออเดอร์</span>';
    box.appendChild(row);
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

function initPhonePosApp() {
  loadPrefs();
  loadBill();
  loadSentCalls();
  renderMenuPanels();
  renderBill();
  renderSentCalls();
  flushQueue();
  switchMobileTab("menu");
  window.addEventListener("online", flushQueue);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPhonePosApp);
} else {
  initPhonePosApp();
}