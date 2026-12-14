var PHONE_BILL_KEY = "yaytaem_phone_standalone_bill_v1";
var PHONE_CALLS_KEY = "yaytaem_phone_standalone_calls_v1";
var PHONE_QUEUE_KEY = "yaytaem_phone_standalone_queue_v1";
var PHONE_PREF_KEY = "yaytaem_phone_standalone_pref_v1";

var phoneCategory = "all";
var phoneSelectedMenu = null;
var phoneEditingIdx = -1;
var phoneSelectedIngIds = [];
var phoneSelectedNoodle = "";
var phoneSelectedSpicy = "เผ็ดปกติ";
var phoneSelectedKapraoVegs = [];
var phoneSelectedAddon = "";
var phoneSelectedSize = "ธรรมดา";
var phoneSelectedOrderType = "กลับบ้าน";
var phoneSelectedPack = "";
var phoneFormQty = 1;

var phoneBillItems = [];
var phoneSentBatches = [];
var phoneSoundOn = true;
var phoneTelegramOn = true;
var phoneAudioCtx = null;
var isFlushingPhoneQueue = false;

function getTodayStr() {
  var d = new Date();
  return d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0");
}

function getPhoneDeviceId() {
  var key = "yaytaem_phone_standalone_dev_v1";
  try {
    var existing = localStorage.getItem(key) || "";
    if (existing) return existing;
    var created = "ph_app_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 7);
    localStorage.setItem(key, created);
    return created;
  } catch (e) {
    return "ph_app_dev";
  }
}

function savePhonePrefs() {
  try {
    localStorage.setItem(PHONE_PREF_KEY, JSON.stringify({
      soundOn: phoneSoundOn,
      telegramOn: phoneTelegramOn
    }));
  } catch (e) {}
}

function loadPhonePrefs() {
  try {
    var raw = localStorage.getItem(PHONE_PREF_KEY);
    if (raw) {
      var p = JSON.parse(raw);
      if (typeof p.soundOn === "boolean") phoneSoundOn = p.soundOn;
      if (typeof p.telegramOn === "boolean") phoneTelegramOn = p.telegramOn;
    }
  } catch (e) {}
  updatePhoneTopButtons();
}

function updatePhoneTopButtons() {
  var sBtn = document.getElementById("phoneSoundBtn");
  if (sBtn) {
    sBtn.classList.toggle("is-on", phoneSoundOn);
    sBtn.innerText = phoneSoundOn ? "🔊" : "🔇";
  }
  var tgBtn = document.getElementById("phoneTgBtn");
  if (tgBtn) {
    tgBtn.innerText = phoneTelegramOn ? "TG: เปิด" : "TG: ปิด";
  }
}

function playPhoneBeep(freqs) {
  if (!phoneSoundOn) return;
  try {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!phoneAudioCtx || phoneAudioCtx.state === "closed") {
      phoneAudioCtx = new AudioCtx();
    }
    if (phoneAudioCtx.state === "suspended" && typeof phoneAudioCtx.resume === "function") {
      phoneAudioCtx.resume();
    }
    var now = phoneAudioCtx.currentTime + 0.01;
    (freqs || [660, 880]).forEach(function(hz, idx) {
      var osc = phoneAudioCtx.createOscillator();
      var gain = phoneAudioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.16);
      osc.connect(gain);
      gain.connect(phoneAudioCtx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.18);
    });
  } catch (e) {}
}

function togglePhoneSound() {
  phoneSoundOn = !phoneSoundOn;
  savePhonePrefs();
  updatePhoneTopButtons();
  if (phoneSoundOn) playPhoneBeep([784]);
}

function togglePhoneTelegram() {
  phoneTelegramOn = !phoneTelegramOn;
  savePhonePrefs();
  updatePhoneTopButtons();
  playPhoneBeep([660]);
}

function isMenuAvailableInStandalone(menuObj) {
  if (!menuObj) return false;
  if (Array.isArray(menuObj.allowedDays) && menuObj.allowedDays.length > 0) {
    return menuObj.allowedDays.indexOf(new Date().getDay()) !== -1;
  }
  return true;
}

function appendCustomerPrefix(prefix) {
  var inp = document.getElementById("phoneCustomerInput");
  if (!inp) return;
  var cur = inp.value.trim();
  if (!cur) {
    inp.value = prefix;
  } else if (cur.indexOf(prefix) !== 0) {
    inp.value = prefix + cur;
  }
  document.getElementById("phoneCustomerError").style.display = "none";
  inp.focus();
}

function clearPhoneCustomerInput() {
  var inp = document.getElementById("phoneCustomerInput");
  if (inp) {
    inp.value = "";
    inp.focus();
  }
  document.getElementById("phoneCustomerError").style.display = "none";
}

function clearPhoneSearch() {
  var s = document.getElementById("phoneMenuSearch");
  if (s) s.value = "";
  renderPhoneMenuGrid();
}

function setPhoneCategory(cat, btnEl) {
  phoneCategory = cat;
  document.querySelectorAll("#phoneCatTabs .cat-pill").forEach(function(b) {
    b.classList.remove("active");
  });
  if (btnEl) btnEl.classList.add("active");
  renderPhoneMenuGrid();
}

function getBillQtyForMenu(menuId) {
  var sum = 0;
  phoneBillItems.forEach(function(it) {
    if (it.options && it.options.menuId === menuId) sum += (it.qty || 1);
  });
  return sum;
}

function renderPhoneMenuGrid() {
  var grid = document.getElementById("phoneMenuGrid");
  if (!grid || typeof MENU_LIST === "undefined") return;
  var qEl = document.getElementById("phoneMenuSearch");
  var kw = (qEl ? qEl.value : "").trim().toLowerCase();

  grid.innerHTML = "";

  MENU_LIST.forEach(function(m) {
    var cleanName = m.name.replace(/\n/g, "");
    var matchCat = (phoneCategory === "all") ||
      (Array.isArray(m.cats) ? m.cats.indexOf(phoneCategory) !== -1 : m.cat === phoneCategory);
    if (!matchCat) return;

    var ingSearchText = Array.isArray(m.ingredients)
      ? m.ingredients.map(function(x) { return x.label + (x.fullLabel || ""); }).join(" ")
      : "";
    var hay = (cleanName + " " + ingSearchText).toLowerCase();
    if (kw && hay.indexOf(kw) === -1) return;

    var avail = isMenuAvailableInStandalone(m);
    var isSel = phoneSelectedMenu && phoneSelectedMenu.id === m.id;
    var inBill = getBillQtyForMenu(m.id);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "phone-menu-btn" +
      (isSel ? " is-selected" : "") +
      (!avail ? " is-disabled" : "");
    btn.disabled = !avail;

    var titleSpan = document.createElement("span");
    titleSpan.innerText = cleanName;
    btn.appendChild(titleSpan);

    if (!avail) {
      var tag = document.createElement("span");
      tag.className = "menu-tag-mini";
      tag.innerText = "เฉพาะวัน";
      btn.appendChild(tag);
    } else if (inBill > 0) {
      var bTag = document.createElement("span");
      bTag.className = "menu-tag-mini in-bill";
      bTag.innerText = "ในบิล ×" + inBill;
      btn.appendChild(bTag);
    }

    if (avail) {
      btn.onclick = function() { openPhoneMenu(m); };
    }

    grid.appendChild(btn);
  });
}

function openPhoneMenu(menuObj, editIdx) {
  phoneSelectedMenu = menuObj;
  phoneEditingIdx = (typeof editIdx === "number") ? editIdx : -1;
  phoneSelectedIngIds = [];
  phoneSelectedNoodle = "";
  phoneSelectedSpicy = "เผ็ดปกติ";
  phoneSelectedKapraoVegs = [];
  phoneSelectedAddon = "";
  phoneSelectedSize = "ธรรมดา";
  phoneSelectedOrderType = "กลับบ้าน";
  phoneSelectedPack = "";
  phoneFormQty = 1;

  document.getElementById("phoneNoteInput").value = "";
  document.getElementById("phoneFormQtyVal").innerText = "1";
  document.getElementById("phoneOptionError").style.display = "none";
  document.getElementById("phoneAddItemBtn").innerText = (phoneEditingIdx !== -1) ? "บันทึกการแก้ไข" : "+ เพิ่มลงบิลนี้";
  document.getElementById("phoneOptionPanel").style.display = "block";

  var ingBlock = document.getElementById("phoneIngBlock");
  var ingChips = document.getElementById("phoneIngChips");
  var ings = Array.isArray(menuObj.ingredients) ? menuObj.ingredients : [];
  if (ings.length > 0 && menuObj.maxMix !== 0) {
    ingBlock.style.display = "block";
    ingChips.innerHTML = "";
    ings.forEach(function(ing) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "opt-chip";
      b.innerText = ing.chipLabel || ing.label;
      b.onclick = function() { togglePhoneIngredient(ing, b); };
      ingChips.appendChild(b);
    });
  } else {
    ingBlock.style.display = "none";
  }

  var noodleBlock = document.getElementById("phoneNoodleBlock");
  var noodleChips = document.getElementById("phoneNoodleChips");
  if (menuObj.hasNoodle) {
    noodleBlock.style.display = "block";
    document.getElementById("phoneNoodleLabel").innerText = menuObj.noodleTitle || "เลือกเส้น";
    noodleChips.innerHTML = "";
    var nList = menuObj.noodleOptions || DEFAULT_NOODLES;
    nList.forEach(function(nVal) {
      var nb = document.createElement("button");
      nb.type = "button";
      nb.className = "opt-chip";
      nb.innerText = nVal;
      nb.onclick = function() {
        phoneSelectedNoodle = nVal;
        noodleChips.querySelectorAll(".opt-chip").forEach(function(x) { x.classList.remove("is-selected"); });
        nb.classList.add("is-selected");
        refreshPhoneSelectedTitle();
      };
      noodleChips.appendChild(nb);
    });
  } else {
    noodleBlock.style.display = "none";
  }

  var spicyBlock = document.getElementById("phoneSpicyBlock");
  var spicyChips = document.getElementById("phoneSpicyChips");
  if (menuObj.spicy) {
    spicyBlock.style.display = "block";
    spicyChips.innerHTML = "";
    ["เผ็ดปกติ", "เผ็ดมาก", "เผ็ดน้อย", "ไม่เผ็ด"].forEach(function(sp) {
      var sb = document.createElement("button");
      sb.type = "button";
      sb.className = "opt-chip" + (sp === "เผ็ดปกติ" ? " is-selected" : "");
      sb.innerText = sp.replace("เผ็ด", "");
      sb.onclick = function() {
        phoneSelectedSpicy = sp;
        spicyChips.querySelectorAll(".opt-chip").forEach(function(x) { x.classList.remove("is-selected"); });
        sb.classList.add("is-selected");
        refreshPhoneSelectedTitle();
      };
      spicyChips.appendChild(sb);
    });
  } else {
    spicyBlock.style.display = "none";
  }

  var kapBlock = document.getElementById("phoneKapraoBlock");
  var kapChips = document.getElementById("phoneKapraoChips");
  if (menuObj.isKaprao) {
    kapBlock.style.display = "block";
    kapChips.innerHTML = "";
    ["ใส่ถั่วฝักยาว", "ใส่หน่อไม้", "ไม่ใส่ใบกะเพรา"].forEach(function(kv) {
      var kb = document.createElement("button");
      kb.type = "button";
      kb.className = "opt-chip";
      kb.innerText = kv;
      kb.onclick = function() {
        var idx = phoneSelectedKapraoVegs.indexOf(kv);
        if (idx === -1) {
          phoneSelectedKapraoVegs.push(kv);
          kb.classList.add("is-selected");
        } else {
          phoneSelectedKapraoVegs.splice(idx, 1);
          kb.classList.remove("is-selected");
        }
        refreshPhoneSelectedTitle();
      };
      kapChips.appendChild(kb);
    });
  } else {
    kapBlock.style.display = "none";
  }

  var topBlock = document.getElementById("phoneToppingBlock");
  var topChips = document.getElementById("phoneToppingChips");
  if (menuObj.toppingType === "rice_egg") {
    topBlock.style.display = "block";
    topChips.innerHTML = "";
    ["ไข่ดาวสุก", "ไข่ดาวไม่สุก", "ไข่เจียว"].forEach(function(eg) {
      var eb = document.createElement("button");
      eb.type = "button";
      eb.className = "opt-chip";
      eb.innerText = eg;
      eb.onclick = function() {
        if (phoneSelectedAddon === eg) {
          phoneSelectedAddon = "";
          eb.classList.remove("is-selected");
        } else {
          phoneSelectedAddon = eg;
          topChips.querySelectorAll(".opt-chip").forEach(function(x) { x.classList.remove("is-selected"); });
          eb.classList.add("is-selected");
        }
        refreshPhoneSelectedTitle();
      };
      topChips.appendChild(eb);
    });
  } else {
    topBlock.style.display = "none";
  }

  document.getElementById("phoneSizeBlock").style.display = (menuObj.hasSize !== false) ? "block" : "none";
  document.querySelectorAll("#phoneSizeBlock .opt-chip").forEach(function(c) {
    c.classList.toggle("is-selected", c.getAttribute("data-size") === "ธรรมดา");
  });

  document.querySelectorAll("[data-otype]").forEach(function(c) {
    c.classList.toggle("is-selected", c.getAttribute("data-otype") === "กลับบ้าน");
  });
  updatePhonePackUI();
  refreshPhoneSelectedTitle();
  renderPhoneMenuGrid();
}

function togglePhoneIngredient(ing, btnEl) {
  if (!phoneSelectedMenu) return;
  var maxMix = phoneSelectedMenu.maxMix || 1;
  var idx = phoneSelectedIngIds.indexOf(ing.id);

  if (ing.isExtraSide) {
    if (idx === -1) {
      phoneSelectedIngIds.push(ing.id);
      btnEl.classList.add("is-selected");
    } else {
      phoneSelectedIngIds.splice(idx, 1);
      btnEl.classList.remove("is-selected");
    }
    refreshPhoneSelectedTitle();
    return;
  }

  var mainIds = phoneSelectedIngIds.filter(function(id) {
    var found = (phoneSelectedMenu.ingredients || []).find(function(x) { return x.id === id; });
    return found && !found.isExtraSide;
  });

  if (idx !== -1) {
    phoneSelectedIngIds.splice(idx, 1);
    btnEl.classList.remove("is-selected");
  } else {
    if (maxMix === 1 || ing.singleSelect) {
      mainIds.forEach(function(mid) {
        var p = phoneSelectedIngIds.indexOf(mid);
        if (p !== -1) phoneSelectedIngIds.splice(p, 1);
      });
      phoneSelectedIngIds.push(ing.id);
    } else {
      if (mainIds.length >= maxMix) {
        var oldest = mainIds.shift();
        var op = phoneSelectedIngIds.indexOf(oldest);
        if (op !== -1) phoneSelectedIngIds.splice(op, 1);
      }
      if (ing.requires && phoneSelectedIngIds.indexOf(ing.requires) === -1) {
        phoneSelectedIngIds.push(ing.requires);
      }
      phoneSelectedIngIds.push(ing.id);
    }

    document.querySelectorAll("#phoneIngChips .opt-chip").forEach(function(chip, i) {
      var item = phoneSelectedMenu.ingredients[i];
      if (item) chip.classList.toggle("is-selected", phoneSelectedIngIds.indexOf(item.id) !== -1);
    });
  }
  refreshPhoneSelectedTitle();
}

function selectPhoneSize(sz, btnEl) {
  phoneSelectedSize = sz;
  document.querySelectorAll("#phoneSizeBlock .opt-chip").forEach(function(b) { b.classList.remove("is-selected"); });
  if (btnEl) btnEl.classList.add("is-selected");
  refreshPhoneSelectedTitle();
}

function selectPhoneOrderType(ot, btnEl) {
  phoneSelectedOrderType = ot;
  document.querySelectorAll("[data-otype]").forEach(function(b) { b.classList.remove("is-selected"); });
  if (btnEl) btnEl.classList.add("is-selected");
  updatePhonePackUI();
  refreshPhoneSelectedTitle();
}

function updatePhonePackUI() {
  var packBlock = document.getElementById("phonePackBlock");
  if (!packBlock) return;
  if (phoneSelectedMenu && phoneSelectedMenu.canAsDish && phoneSelectedOrderType === "กลับบ้าน") {
    packBlock.style.display = "block";
  } else {
    packBlock.style.display = "none";
    phoneSelectedPack = "";
    document.querySelectorAll("[data-pack]").forEach(function(b) { b.classList.remove("is-selected"); });
  }
}

function selectPhonePack(pk, btnEl) {
  phoneSelectedPack = (phoneSelectedPack === pk) ? "" : pk;
  document.querySelectorAll("[data-pack]").forEach(function(b) {
    b.classList.toggle("is-selected", b.getAttribute("data-pack") === phoneSelectedPack);
  });
  refreshPhoneSelectedTitle();
}

function addQuickNoteTag(tagText) {
  var inp = document.getElementById("phoneNoteInput");
  if (!inp) return;
  var cur = inp.value.trim();
  if (!cur) {
    inp.value = tagText;
  } else if (cur.indexOf(tagText) === -1) {
    inp.value = cur + ", " + tagText;
  }
}

function changePhoneFormQty(delta) {
  var next = phoneFormQty + delta;
  if (next < 1) return;
  phoneFormQty = next;
  document.getElementById("phoneFormQtyVal").innerText = String(phoneFormQty);
}

function closePhoneOptionPanel() {
  phoneSelectedMenu = null;
  phoneEditingIdx = -1;
  document.getElementById("phoneOptionPanel").style.display = "none";
  renderPhoneMenuGrid();
}

function composePhoneDishName() {
  if (!phoneSelectedMenu) return "";
  var base = phoneSelectedMenu.name.replace(/\n/g, "");
  var chosenIngs = phoneSelectedIngIds.map(function(id) {
    return (phoneSelectedMenu.ingredients || []).find(function(x) { return x.id === id; });
  }).filter(Boolean);

  if (chosenIngs.length === 0) return base;
  var mainIngs = chosenIngs.filter(function(x) { return !x.isExtraSide; });
  var sideIngs = chosenIngs.filter(function(x) { return x.isExtraSide; });
  var sideTxt = sideIngs.length ? (" + " + sideIngs.map(function(s) { return s.label; }).join(" + ")) : "";

  if (mainIngs.length === 0) return base + sideTxt;

  if (Array.isArray(phoneSelectedMenu.specialCombos) && mainIngs.length >= 2) {
    var mIds = mainIngs.map(function(x) { return x.id; });
    var combo = phoneSelectedMenu.specialCombos.find(function(c) {
      return c.ids.length === mIds.length && c.ids.every(function(id) { return mIds.indexOf(id) !== -1; });
    });
    if (combo && combo.label) {
      var lbl = combo.label.replace("{BASE}", phoneSelectedNoodle || "สุกี้");
      return lbl + sideTxt;
    }
  }

  if (mainIngs.length === 1 && mainIngs[0].fullLabel) return mainIngs[0].fullLabel + sideTxt;
  var ingTxt = mainIngs.map(function(x) { return x.label; }).join(" + ");
  if (phoneSelectedMenu.namePattern === "khao_garlic") return "ข้าว" + ingTxt + "กระเทียม" + sideTxt;
  if (phoneSelectedMenu.namePattern === "suki") return (phoneSelectedNoodle || "สุกี้") + ingTxt + sideTxt;
  if (phoneSelectedMenu.namePattern === "noodle_soup") return "ก๋วยเตี๋ยว" + ingTxt + (phoneSelectedMenu.soupSuffix || "") + sideTxt;
  return base + ingTxt + sideTxt;
}

function refreshPhoneSelectedTitle() {
  var el = document.getElementById("phoneSelectedTitle");
  if (!el || !phoneSelectedMenu) return;
  var name = composePhoneDishName();
  if (phoneSelectedMenu.hasNoodle && phoneSelectedMenu.id !== "suki" && phoneSelectedNoodle) {
    name += " (" + phoneSelectedNoodle + ")";
  }
  el.innerText = name;
}

function addPhoneItemToBill() {
  if (!phoneSelectedMenu) return;
  var errEl = document.getElementById("phoneOptionError");
  errEl.style.display = "none";

  var ings = Array.isArray(phoneSelectedMenu.ingredients) ? phoneSelectedMenu.ingredients : [];
  var mainIngs = ings.filter(function(x) { return !x.isExtraSide; });
  var chosenMain = phoneSelectedIngIds.filter(function(id) {
    var f = ings.find(function(x) { return x.id === id; });
    return f && !f.isExtraSide;
  });

  if (mainIngs.length > 0 && phoneSelectedMenu.maxMix !== 0 && !phoneSelectedMenu.optionalIngredient && chosenMain.length === 0) {
    errEl.style.display = "block";
    errEl.innerText = "กรุณาเลือกวัตถุดิบก่อนเพิ่มลงบิล";
    return;
  }

  if (phoneSelectedMenu.hasNoodle && !phoneSelectedNoodle) {
    errEl.style.display = "block";
    errEl.innerText = "กรุณาเลือกเส้น/รูปแบบก่อนเพิ่มลงบิล";
    return;
  }

  if (phoneSelectedMenu.canAsDish && phoneSelectedOrderType === "กลับบ้าน" && !phoneSelectedPack) {
    errEl.style.display = "block";
    errEl.innerText = "กรุณาเลือก ใส่กล่องราดข้าว หรือ สั่งเป็นกับข้าว";
    return;
  }

  var composedName = composePhoneDishName();
  var parts = [composedName];
  if (phoneSelectedNoodle && phoneSelectedMenu.id !== "suki") parts.push("(" + phoneSelectedNoodle + ")");
  if (phoneSelectedKapraoVegs.length) parts.push(phoneSelectedKapraoVegs.join(" "));
  if (phoneSelectedMenu.spicy) parts.push(phoneSelectedSpicy);
  if (phoneSelectedAddon) parts.push("+ " + phoneSelectedAddon);
  if (phoneSelectedPack) parts.push("(" + phoneSelectedPack + ")");
  if (phoneSelectedMenu.hasSize !== false) parts.push("(" + phoneSelectedSize + ")");

  var menuLabel = parts.join(" ") + " · " + phoneSelectedOrderType;
  var noteText = (document.getElementById("phoneNoteInput").value || "").trim() || "-";
  var unitWord = "จาน";
  if (phoneSelectedOrderType === "กลับบ้าน") {
    unitWord = (phoneSelectedPack === "สั่งเป็นกับข้าว" || phoneSelectedMenu.cat === "noodle" || phoneSelectedMenu.id === "radna" || phoneSelectedMenu.id === "rice") ? "ถุง" : "กล่อง";
  } else if (phoneSelectedMenu.cat === "noodle" && phoneSelectedMenu.id !== "rice") {
    unitWord = "ชาม";
  }

  var itemObj = {
    signature: menuLabel + "||" + noteText,
    baseMenu: composedName,
    dishCoreLabel: parts.join(" "),
    orderTypeSuffix: phoneSelectedOrderType,
    cat: phoneSelectedMenu.cat,
    cook: phoneSelectedMenu.cook || (phoneSelectedMenu.cat === "noodle" ? "cook1" : "cook2"),
    qty: phoneFormQty,
    unitWord: unitWord,
    menuLabel: menuLabel,
    menu: menuLabel,
    note: noteText,
    options: {
      menuId: phoneSelectedMenu.id,
      composedMenuName: composedName,
      ingredientIds: phoneSelectedIngIds.slice(),
      noodleType: phoneSelectedNoodle,
      kapraoVegs: phoneSelectedKapraoVegs.slice(),
      hasSpicy: Boolean(phoneSelectedMenu.spicy),
      spicy: phoneSelectedSpicy,
      addons: phoneSelectedAddon ? [phoneSelectedAddon] : [],
      packType: phoneSelectedPack,
      hasSize: phoneSelectedMenu.hasSize !== false,
      portionSize: phoneSelectedSize,
      orderType: phoneSelectedOrderType,
      takeawayExtras: []
    }
  };

  if (phoneEditingIdx !== -1 && phoneBillItems[phoneEditingIdx]) {
    phoneBillItems[phoneEditingIdx] = itemObj;
  } else {
    phoneBillItems.push(itemObj);
  }

  savePhoneBill();
  renderPhoneBill();
  closePhoneOptionPanel();
  playPhoneBeep([784]);
}

function savePhoneBill() {
  try { localStorage.setItem(PHONE_BILL_KEY, JSON.stringify(phoneBillItems)); } catch (e) {}
}

function loadPhoneBill() {
  try {
    var raw = localStorage.getItem(PHONE_BILL_KEY);
    if (raw) phoneBillItems = JSON.parse(raw) || [];
  } catch (e) {}
}

function renderPhoneBill() {
  var listEl = document.getElementById("phoneBillList");
  var countEl = document.getElementById("phoneBillCount");
  var clearBtn = document.getElementById("phoneClearBillBtn");
  var sendBtn = document.getElementById("phoneSendOrderBtn");
  if (!listEl || !countEl || !sendBtn) return;

  var totalQty = phoneBillItems.reduce(function(acc, it) { return acc + (it.qty || 1); }, 0);
  countEl.innerText = String(totalQty);
  if (clearBtn) clearBtn.style.display = phoneBillItems.length > 0 ? "inline-block" : "none";
  sendBtn.disabled = phoneBillItems.length === 0;

  if (phoneBillItems.length === 0) {
    listEl.innerHTML = '<div class="empty-bill">ยังไม่มีรายการในบิล — กดเลือกเมนูด้านซ้ายได้เลย</div>';
    renderPhoneMenuGrid();
    return;
  }

  listEl.innerHTML = "";
  phoneBillItems.forEach(function(it, idx) {
    var div = document.createElement("div");
    div.className = "bill-item";
    var noteHtml = (it.note && it.note !== "-") ? '<div class="bill-item-note">หมายเหตุ: ' + it.note + '</div>' : "";
    div.innerHTML =
      '<div class="bill-item-main">' + (idx + 1) + '. ' + it.menuLabel + '</div>' +
      noteHtml +
      '<div class="bill-item-foot">' +
        '<span class="bill-item-qty">' + (it.qty || 1) + ' ' + (it.unitWord || "รายการ") + '</span>' +
        '<div class="bill-item-btns">' +
          '<button type="button" class="mini-act-btn" onclick="stepPhoneBillQty(' + idx + ', -1)">−</button>' +
          '<button type="button" class="mini-act-btn" onclick="stepPhoneBillQty(' + idx + ', 1)">+</button>' +
          '<button type="button" class="mini-act-btn del" onclick="removePhoneBillItem(' + idx + ')">ลบ</button>' +
        '</div>' +
      '</div>';
    listEl.appendChild(div);
  });

  renderPhoneMenuGrid();
}

function stepPhoneBillQty(idx, delta) {
  if (!phoneBillItems[idx]) return;
  var next = (phoneBillItems[idx].qty || 1) + delta;
  if (next < 1) return;
  phoneBillItems[idx].qty = next;
  savePhoneBill();
  renderPhoneBill();
}

function removePhoneBillItem(idx) {
  phoneBillItems.splice(idx, 1);
  savePhoneBill();
  renderPhoneBill();
}

function clearPhoneBill() {
  phoneBillItems = [];
  savePhoneBill();
  renderPhoneBill();
}

function getPhoneQueue() {
  try {
    var raw = localStorage.getItem(PHONE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

function setPhoneQueue(q) {
  try { localStorage.setItem(PHONE_QUEUE_KEY, JSON.stringify(q)); } catch (e) {}
}

function flushPhoneQueue() {
  if (isFlushingPhoneQueue) return;
  var q = getPhoneQueue();
  if (!q.length || typeof SCRIPT_URL !== "string" || SCRIPT_URL.indexOf("http") !== 0) return;

  isFlushingPhoneQueue = true;
  var job = q[0];
  fetch(SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(job),
    keepalive: true
  })
  .then(function() {
    var rest = getPhoneQueue().filter(function(x) { return x.batchId !== job.batchId; });
    setPhoneQueue(rest);
    isFlushingPhoneQueue = false;
    if (rest.length > 0) flushPhoneQueue();
  })
  .catch(function() {
    isFlushingPhoneQueue = false;
  });
}

function submitPhoneOrderDirect() {
  var custInput = document.getElementById("phoneCustomerInput");
  var errEl = document.getElementById("phoneSubmitError");
  var custErrEl = document.getElementById("phoneCustomerError");
  var statusEl = document.getElementById("phoneSendStatus");

  errEl.style.display = "none";
  custErrEl.style.display = "none";

  var customer = (custInput ? custInput.value : "").trim();
  if (!customer) {
    custErrEl.style.display = "block";
    custErrEl.innerText = "กรุณาระบุชื่อลูกค้า หรือเบอร์โทรก่อนส่งเข้าครัว";
    if (custInput) custInput.focus();
    return;
  }

  if (phoneBillItems.length === 0) {
    errEl.style.display = "block";
    errEl.innerText = "ยังไม่มีรายการอาหารในบิล";
    return;
  }

  var now = new Date();
  var timeStr = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0") + " น.";
  var todayKey = getTodayStr();
  var batchId = "ph_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
  var itemsCopy = phoneBillItems.map(function(x) { return Object.assign({}, x); });
  var totalQty = itemsCopy.reduce(function(s, x) { return s + (x.qty || 1); }, 0);

  var payload = {
    batchId: batchId,
    deviceId: getPhoneDeviceId(),
    orderDate: todayKey,
    createdAt: Date.now(),
    time: timeStr,
    customer: customer,
    sourceChannel: "phone",
    telegramEnabled: Boolean(phoneTelegramOn),
    items: itemsCopy
  };

  if (typeof FIREBASE_DB_URL === "string" && FIREBASE_DB_URL.indexOf("http") === 0) {
    fetch(FIREBASE_DB_URL + "/orders/" + batchId + ".json", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true
    }).catch(function(err) { console.error(err); });
  }

  var q = getPhoneQueue();
  q.push(payload);
  setPhoneQueue(q);
  flushPhoneQueue();

  phoneSentBatches.unshift({
    batchId: batchId,
    orderDate: todayKey,
    time: timeStr,
    customer: customer,
    totalQty: totalQty,
    items: itemsCopy
  });
  savePhoneSentBatches();
  renderPhoneSentBatches();

  phoneBillItems = [];
  savePhoneBill();
  renderPhoneBill();
  closePhoneOptionPanel();
  if (custInput) {
    custInput.value = "";
    custInput.focus();
  }

  playPhoneBeep([587.33, 880, 1046.5]);
  if (statusEl) {
    statusEl.style.display = "block";
    statusEl.innerText = "✓ ส่งของ " + customer + " (" + totalQty + " รายการ) เข้าครัวแล้ว พร้อมรับสายถัดไป";
    setTimeout(function() {
      statusEl.style.display = "none";
    }, 3500);
  }
}

function savePhoneSentBatches() {
  try { localStorage.setItem(PHONE_CALLS_KEY, JSON.stringify(phoneSentBatches.slice(0, 30))); } catch (e) {}
}

function loadPhoneSentBatches() {
  try {
    var raw = localStorage.getItem(PHONE_CALLS_KEY);
    if (raw) phoneSentBatches = JSON.parse(raw) || [];
  } catch (e) {}
}

function renderPhoneSentBatches() {
  var listEl = document.getElementById("phoneRecentCallsList");
  if (!listEl) return;
  var today = getTodayStr();
  var todayList = phoneSentBatches.filter(function(b) { return b.orderDate === today; });

  if (todayList.length === 0) {
    listEl.innerHTML = '<div class="empty-bill">ยังไม่มีประวัติสายวันนี้</div>';
    return;
  }

  listEl.innerHTML = "";
  todayList.forEach(function(b, i) {
    var card = document.createElement("div");
    card.className = "recent-call-card";
    card.innerHTML =
      '<div class="recent-call-top">' +
        '<span>' + b.customer + '</span>' +
        '<span>' + b.time + '</span>' +
      '</div>' +
      '<div class="recent-call-meta">รวม ' + b.totalQty + ' รายการ</div>' +
      '<button type="button" class="repeat-btn" onclick="openRepeatOrderModal(' + i + ')">ทวนออเดอร์</button>';
    listEl.appendChild(card);
  });
}

function openRepeatOrderModal(todayIdx) {
  var today = getTodayStr();
  var todayList = phoneSentBatches.filter(function(b) { return b.orderDate === today; });
  var b = todayList[todayIdx];
  if (!b) return;

  document.getElementById("repeatModalTitle").innerText = "ทวนออเดอร์: " + b.customer + " (" + b.time + ")";
  var lines = (b.items || []).map(function(it, idx) {
    var txt = (idx + 1) + ". " + (it.menuLabel || it.menu || "") + " (" + (it.qty || 1) + " " + (it.unitWord || "รายการ") + ")";
    if (it.note && it.note !== "-") {
      txt += "\n    หมายเหตุ: " + it.note;
    }
    return txt;
  });

  document.getElementById("repeatModalBody").innerText = lines.join("\n");
  document.getElementById("repeatOrderModal").style.display = "flex";
}

function closeRepeatOrderModal() {
  document.getElementById("repeatOrderModal").style.display = "none";
}

function initStandalonePhoneApp() {
  loadPhonePrefs();
  loadPhoneBill();
  loadPhoneSentBatches();
  renderPhoneMenuGrid();
  renderPhoneBill();
  renderPhoneSentBatches();
  flushPhoneQueue();

  window.addEventListener("online", flushPhoneQueue);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStandalonePhoneApp);
} else {
  initStandalonePhoneApp();
}
