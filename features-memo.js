window.MemoFeature = (function () {
  var st = window.StudioState;
  var $ = function (id) { return document.getElementById(id); };
  var FULL_PAGE_ROWS = window.APP_CONFIG.FULL_PAGE_ROWS;

  var items = [{ description: "", qty: 1, rate: "", brand: "", unit: "PCS", itemDisc: 0 }];
  var qrOverrideEdited = false;
  var saveTimer = null;
  var lastContainerWidth = 0;

  var small = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  var tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function under(n) {
    var a = [];
    if (n >= 100) { a.push(small[Math.floor(n / 100)] + " Hundred"); n %= 100; }
    if (n >= 20) { a.push(tens[Math.floor(n / 10)]); if (n % 10) a.push(small[n % 10]); }
    else if (n > 0) a.push(small[n]);
    return a.join(" ");
  }

  function words(n) {
    n = Math.floor(Math.abs(n));
    if (!n) return "Zero";
    var a = [];
    var units = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"], [1, ""]];
    for (var i = 0; i < units.length; i++) {
      var v = units[i][0], l = units[i][1];
      if (n >= v) {
        var q = Math.floor(n / v);
        n %= v;
        a.push(under(q) + (l ? " " + l : ""));
      }
    }
    return a.join(" ").replace(/\s+/g, " ").trim();
  }

  function amountWords(v) {
    var totalPaise = Math.round(Math.max(0, Number(v) || 0) * 100);
    var r = Math.floor(totalPaise / 100);
    var p = totalPaise % 100;
    return "Rupees " + words(r) + (p ? " and " + words(p) + " Paise" : "") + " Only";
  }

  function formatItemLine(item) {
    var s = String(item.description || "").trim();
    if (!s) return "";
    var base = /^bearing\s*:/i.test(s) ? s : (/^[a-z0-9-]+$/i.test(s) ? "Bearing: " + s : s);
    if (item.brand && String(item.brand).trim()) {
      base += " (" + String(item.brand).trim().toUpperCase() + ")";
    }
    return base;
  }

  function lineNetAmount(x) {
    var q = Math.max(0, Number(x.qty) || 0);
    var r = Math.max(0, Number(x.rate) || 0);
    var dPct = Math.min(100, Math.max(0, Number(x.itemDisc) || 0));
    var gross = q * r;
    return gross - (gross * dPct / 100);
  }

  function defaultStartMemoNo() {
    return "MEMO-" + new Date().getFullYear() + "-01";
  }

  function incrementMemoNumber(str) {
    if (/(\d+)$/.test(str)) {
      return str.replace(/(\d+)$/, function (m) {
        return String(Number(m) + 1).padStart(m.length, "0");
      });
    }
    return str + "-1";
  }

  function getLatestSavedMemoNumber() {
    var entries = Object.values(st.data.memos).filter(function (m) { return m && m.memoNo; });
    if (!entries.length) return "";
    var currentYear = String(new Date().getFullYear());
    var yearEntries = entries.filter(function (m) { return String(m.memoNo).indexOf(currentYear) !== -1; });
    var pool = yearEntries.length ? yearEntries : entries;
    pool.sort(function (a, b) {
      var timeDiff = String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      if (timeDiff !== 0) return timeDiff;
      var numA = Number((String(a.memoNo).match(/(\d+)$/) || [0, 0])[1]);
      var numB = Number((String(b.memoNo).match(/(\d+)$/) || [0, 0])[1]);
      return numB - numA;
    });
    return String(pool[0].memoNo).trim();
  }

  function getNextAvailableMemoNumber(baseOverride) {
    var base = baseOverride || getLatestSavedMemoNumber() || $("memoNo").value.trim();
    if (!base) return defaultStartMemoNo();
    var candidate = incrementMemoNumber(base);
    var guard = 0;
    while (st.data.memos[candidate] && guard < 1000) {
      candidate = incrementMemoNumber(candidate);
      guard++;
    }
    return candidate;
  }

  function computeTotals() {
    var activeItems = items.filter(function (x) {
      return String(x.description || "").trim() !== "" || (x.rate !== "" && x.rate !== null && x.rate !== undefined);
    });
    var itemsSubtotal = activeItems.reduce(function (sum, x) {
      return sum + lineNetAmount(x);
    }, 0);

    var gstMode = $("gstModeSelect") ? $("gstModeSelect").value : "none";
    var gstRate = Math.max(0, Number($("gstRateSelect") ? $("gstRateSelect").value : 18) || 0);
    var gstTotal = gstMode !== "none" ? (itemsSubtotal * gstRate / 100) : 0;

    var freightVal = Math.max(0, Number($("freightCharge").value) || 0);
    var discountVal = Math.max(0, Number($("discountAmount").value) || 0);
    var grossTotal = itemsSubtotal + gstTotal + freightVal;
    var appliedDiscount = Math.min(discountVal, grossTotal);
    var rawNet = Math.max(0, grossTotal - appliedDiscount);

    var roundOffEnabled = $("autoRoundOff") ? $("autoRoundOff").checked : false;
    var netTotal = roundOffEnabled ? Math.round(rawNet) : rawNet;
    var roundOffDiff = netTotal - rawNet;

    var status = $("paymentStatus").value;
    var advanceVal = Math.max(0, Number($("advanceAmount").value) || 0);
    var isPartial = status === "partial";
    var isOverpaid = isPartial && advanceVal > netTotal;
    var jamaCredit = isOverpaid ? (advanceVal - netTotal) : 0;
    var balanceDue = status === "paid" ? 0 : (isPartial ? Math.max(0, netTotal - advanceVal) : netTotal);

    var extraFooterLines = (gstTotal > 0 ? 1 : 0) + (freightVal > 0 ? 1 : 0) + (discountVal > 0 ? 1 : 0) + (isPartial ? 1 : 0);
    var lastPageRowCapacity = extraFooterLines >= 3 ? 11 : (extraFooterLines > 0 ? 12 : FULL_PAGE_ROWS);

    return {
      activeItems: activeItems,
      itemsSubtotal: itemsSubtotal,
      gstMode: gstMode,
      gstRate: gstRate,
      gstTotal: gstTotal,
      freightVal: freightVal,
      discountVal: discountVal,
      appliedDiscount: appliedDiscount,
      roundOffDiff: roundOffDiff,
      netTotal: netTotal,
      status: status,
      advanceVal: advanceVal,
      isPartial: isPartial,
      isOverpaid: isOverpaid,
      jamaCredit: jamaCredit,
      balanceDue: balanceDue,
      lastPageRowCapacity: lastPageRowCapacity
    };
  }

  function buildPaginatedChunks(activeItems, lastPageCapacity) {
    if (activeItems.length === 0) return [{ items: [], capacity: lastPageCapacity }];
    var pages = [];
    var idx = 0;
    while (idx < activeItems.length) {
      var remaining = activeItems.length - idx;
      if (remaining <= lastPageCapacity) {
        pages.push({ items: activeItems.slice(idx), capacity: lastPageCapacity });
        idx = activeItems.length;
      } else {
        pages.push({ items: activeItems.slice(idx, idx + FULL_PAGE_ROWS), capacity: FULL_PAGE_ROWS });
        idx += FULL_PAGE_ROWS;
      }
    }
    var last = pages[pages.length - 1];
    if (last.capacity !== lastPageCapacity) {
      if (last.items.length > lastPageCapacity) {
        var overflow = last.items.splice(lastPageCapacity);
        pages.push({ items: overflow, capacity: lastPageCapacity });
      } else {
        last.capacity = lastPageCapacity;
      }
    }
    return pages;
  }

  function refreshSavedStatusBadge(state) {
    var badge = $("savedStatusBadge");
    if (!badge) return;
    var count = Object.keys(st.data.memos).length;
    badge.classList.remove("saved", "syncing", "offline", "locked");

    if (state === "locked") { badge.classList.add("locked"); badge.textContent = "PIN Locked"; return; }
    if (state === "syncing") { badge.classList.add("syncing"); badge.textContent = "Syncing Sheet…"; return; }
    if (state === "loading") { badge.classList.add("syncing"); badge.textContent = "Loading Sheet…"; return; }
    if (st.data.sheetConnected) {
      badge.classList.add("saved");
      badge.textContent = count > 0 ? "Sheet Synced (" + count + ")" : "Sheet Ready";
    } else {
      badge.classList.add("offline");
      badge.textContent = count > 0 ? "Local Saved (" + count + ")" : "Local Ready";
    }
  }

  function pushMemoToSheet(memoObj, oldKey) {
    if (!window.StudioAPI.hasUrl() || st.data.isSyncing || !window.StudioAPI.getPin()) return;
    refreshSavedStatusBadge("syncing");
    window.StudioAPI.call({ action: "save", memo: memoObj, oldKey: oldKey || "" }, window.AppMain.onUnauthorized)
      .then(function (res) {
        st.data.sheetConnected = Boolean(res && res.ok);
        st.data.pendingSync = false;
        refreshSavedStatusBadge("idle");
      })
      .catch(function () {
        st.data.sheetConnected = false;
        st.data.pendingSync = true;
        if (window.StudioAPI.getPin()) refreshSavedStatusBadge("idle");
      });
  }

  function captureCurrentMemoSnapshot(syncRemote) {
    var memoNo = $("memoNo").value.trim();
    if (!memoNo) return;
    var calc = computeTotals();
    var hasMeaningfulContent =
      calc.activeItems.length > 0 ||
      $("clientName").value.trim() !== "" ||
      $("location").value.trim() !== "" ||
      $("clientMobile").value.trim() !== "" ||
      calc.freightVal > 0 ||
      calc.discountVal > 0 ||
      calc.status !== "none";

    if (!hasMeaningfulContent && !st.data.memos[memoNo] && !st.data.activeSavedKey) return;

    var previousKey = st.data.activeSavedKey;
    var renamedFromKey = "";
    if (previousKey && previousKey !== memoNo && st.data.memos[previousKey] && !st.data.memos[memoNo]) {
      delete st.data.memos[previousKey];
      renamedFromKey = previousKey;
    }

    var isNewRecord = !st.data.memos[memoNo];

    var snapshot = {
      memoNo: memoNo,
      docType: $("docTypeSelect").value || "CASH MEMO",
      memoDate: $("memoDate").value,
      clientName: $("clientName").value,
      clientGstin: $("clientGstin") ? $("clientGstin").value : "",
      location: $("location").value,
      clientMobile: $("clientMobile").value,
      transportInfo: $("transportInfo") ? $("transportInfo").value : "",
      items: items.map(function (x) {
        return { description: x.description || "", qty: x.qty, rate: x.rate, brand: x.brand || "", unit: x.unit || "PCS", itemDisc: x.itemDisc || 0 };
      }),
      gstMode: calc.gstMode,
      gstRate: calc.gstRate,
      gstTotal: calc.gstTotal,
      freightCharge: $("freightCharge").value,
      discountAmount: $("discountAmount").value,
      roundOff: calc.roundOffDiff,
      paymentStatus: $("paymentStatus").value,
      advanceAmount: $("advanceAmount").value,
      lockQrAmount: $("lockQrAmount").checked,
      qrAmountOverride: qrOverrideEdited ? $("qrAmountOverride").value : "",
      netTotal: calc.netTotal,
      updatedAt: new Date().toISOString()
    };

    st.data.memos[memoNo] = snapshot;
    st.data.activeSavedKey = memoNo;
    st.data.hasUnsavedChanges = false;
    st.logActivity(isNewRecord ? "CREATE_DOC" : "UPDATE_DOC", memoNo + " — ₹" + st.money(calc.netTotal));
    st.persistLocal();

    if (window.CatalogFeature) {
      window.CatalogFeature.learnFromMemo(snapshot);
      if (isNewRecord && $("autoDeductStock") && $("autoDeductStock").checked) {
        window.CatalogFeature.deductStockForMemo(snapshot);
      }
    }
    if (window.CRMFeature) window.CRMFeature.refreshClientDatalist();
    renderSavedMemosList();

    if (syncRemote) pushMemoToSheet(snapshot, renamedFromKey);
    else refreshSavedStatusBadge("idle");
  }

  function scheduleAutoSave() {
    st.data.hasUnsavedChanges = true;
    refreshSavedStatusBadge("syncing");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { captureCurrentMemoSnapshot(true); }, 550);
  }

  function flushPendingSaveSync() {
    if (!st.data.hasUnsavedChanges) return;
    clearTimeout(saveTimer);
    captureCurrentMemoSnapshot(true);
  }

  function renderSavedMemosList() {
    var container = $("savedMemosList");
    var clearBtn = $("clearSearchBtn");
    if (!container) return;

    var rawQ = $("memoSearch").value || "";
    var q = rawQ.trim().toLowerCase();
    if (clearBtn) clearBtn.hidden = rawQ.length === 0;

    if (!q) { container.hidden = true; container.innerHTML = ""; return; }

    container.hidden = false;
    var currentNo = $("memoNo").value.trim();
    var results = [];

    Object.values(st.data.memos)
      .sort(function (a, b) { return String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")); })
      .forEach(function (m) {
        var metaMatch =
          String(m.memoNo || "").toLowerCase().indexOf(q) !== -1 ||
          String(m.clientName || "").toLowerCase().indexOf(q) !== -1 ||
          String(m.clientMobile || "").toLowerCase().indexOf(q) !== -1 ||
          String(m.location || "").toLowerCase().indexOf(q) !== -1;

        var matchedItems = Array.isArray(m.items)
          ? m.items.filter(function (it) { return String(it.description || "").toLowerCase().indexOf(q) !== -1; })
          : [];

        if (metaMatch || matchedItems.length > 0) results.push({ memo: m, matchedItems: matchedItems });
      });

    if (!results.length) {
      container.innerHTML = '<div class="saved-empty">No saved memo or item matching "' + st.esc(rawQ.trim()) + '".</div>';
      return;
    }

    container.innerHTML = results.map(function (entry) {
      var m = entry.memo;
      var isCurrent = String(m.memoNo || "").trim() === currentNo;
      var clientLabel = (m.clientName || "").trim() || "Walk-in Client";
      var mobilePart = (m.clientMobile || "").trim() ? " • " + m.clientMobile.trim() : "";
      var totalPart = Number.isFinite(Number(m.netTotal)) ? " • ₹" + st.money(m.netTotal) : "";

      var itemBadgeHtml = "";
      if (entry.matchedItems.length > 0) {
        var summaryStr = entry.matchedItems.map(function (it) {
          return String(it.description || "").trim() + " (Qty: " + (Number(it.qty) || 0) + (Number(it.rate) ? " @ ₹" + st.money(it.rate) : "") + ")";
        }).join(", ");
        itemBadgeHtml = '<div class="saved-match-tag">Item: ' + st.esc(summaryStr) + '</div>';
      }

      return '<div class="saved-item ' + (isCurrent ? "active" : "") + '" data-no="' + st.esc(m.memoNo) + '">' +
        '<div class="saved-meta"><div class="saved-title">' + st.esc(m.memoNo) + ' — ' + st.esc(clientLabel) + '</div>' +
        '<div class="saved-sub">' + st.esc(m.memoDate || "") + st.esc(mobilePart) + st.esc(totalPart) + '</div>' + itemBadgeHtml + '</div>' +
        '<div class="saved-actions"><button type="button" class="saved-open">Open</button><button type="button" class="saved-del">×</button></div>' +
      '</div>';
    }).join("");

    container.querySelectorAll(".saved-item").forEach(function (row) {
      var no = row.dataset.no;
      var loadFn = function () { loadSavedMemo(no); };
      row.querySelector(".saved-meta").addEventListener("click", loadFn);
      row.querySelector(".saved-open").addEventListener("click", loadFn);
      row.querySelector(".saved-del").addEventListener("click", function (e) {
        e.stopPropagation();
        clearTimeout(saveTimer);
        st.data.hasUnsavedChanges = false;
        if (st.data.activeSavedKey === no) st.data.activeSavedKey = "";
        delete st.data.memos[no];
        st.logActivity("DELETE_DOC", "Deleted " + no);
        st.persistLocal();
        renderSavedMemosList();
        if (window.StudioAPI.hasUrl() && window.StudioAPI.getPin()) {
          refreshSavedStatusBadge("syncing");
          window.StudioAPI.call({ action: "delete", memoNo: no }, window.AppMain.onUnauthorized)
            .then(function (res) { st.data.sheetConnected = Boolean(res && res.ok); refreshSavedStatusBadge("idle"); })
            .catch(function () { if (window.StudioAPI.getPin()) refreshSavedStatusBadge("idle"); });
        } else {
          refreshSavedStatusBadge("idle");
        }
      });
    });
  }

  function loadSavedMemo(memoNo) {
    var rec = st.data.memos[memoNo];
    if (!rec) return;
    flushPendingSaveSync();
    clearTimeout(saveTimer);
    var cleanKey = String(rec.memoNo || memoNo).trim();
    st.data.activeSavedKey = cleanKey;
    $("memoNo").value = cleanKey;
    $("docTypeSelect").value = rec.docType || "CASH MEMO";
    $("memoDate").value = rec.memoDate || st.today();
    $("clientName").value = rec.clientName || "";
    if ($("clientGstin")) $("clientGstin").value = rec.clientGstin || "";
    $("location").value = rec.location || "";
    $("clientMobile").value = rec.clientMobile || "";
    if ($("transportInfo")) $("transportInfo").value = rec.transportInfo || "";

    items = Array.isArray(rec.items) && rec.items.length
      ? rec.items.map(function (x) {
          return { description: x.description || "", qty: x.qty != null ? x.qty : 1, rate: x.rate != null ? x.rate : "", brand: x.brand || "", unit: x.unit || "PCS", itemDisc: x.itemDisc || 0 };
        })
      : [{ description: "", qty: 1, rate: "", brand: "", unit: "PCS", itemDisc: 0 }];

    if ($("gstModeSelect")) $("gstModeSelect").value = rec.gstMode || "none";
    if ($("gstRateSelect") && rec.gstRate) $("gstRateSelect").value = String(rec.gstRate);
    $("freightCharge").value = rec.freightCharge != null ? rec.freightCharge : "";
    $("discountAmount").value = rec.discountAmount != null ? rec.discountAmount : "";
    $("paymentStatus").value = rec.paymentStatus || "none";
    $("advanceAmount").value = rec.advanceAmount != null ? rec.advanceAmount : "";
    $("advanceWrap").hidden = $("paymentStatus").value !== "partial";
    $("lockQrAmount").checked = Boolean(rec.lockQrAmount);
    if (rec.qrAmountOverride !== undefined && String(rec.qrAmountOverride).trim() !== "") {
      qrOverrideEdited = true;
      $("qrAmountOverride").value = rec.qrAmountOverride;
    } else {
      qrOverrideEdited = false;
      $("qrAmountOverride").value = "";
    }
    $("memoSearch").value = "";
    renderEditors();
    renderAllPages(false);
    renderSavedMemosList();
    if (window.AppMain) window.AppMain.switchWorkspace("editor");
  }

  function duplicateSavedMemo(memoNo) {
    var rec = st.data.memos[memoNo];
    if (!rec) return;
    loadSavedMemo(memoNo);
    st.data.activeSavedKey = "";
    $("memoNo").value = getNextAvailableMemoNumber();
    $("memoDate").value = st.today();
    $("paymentStatus").value = "none";
    $("advanceAmount").value = "";
    $("advanceWrap").hidden = true;
    renderAllPages(true);
  }

  function startNewMemoForClient(name, loc, mob, gst) {
    clearTimeout(saveTimer);
    captureCurrentMemoSnapshot(true);
    st.data.activeSavedKey = "";
    $("memoNo").value = getNextAvailableMemoNumber($("memoNo").value.trim());
    $("docTypeSelect").value = "CASH MEMO";
    $("memoDate").value = st.today();
    $("clientName").value = name || "";
    if ($("clientGstin")) $("clientGstin").value = gst || "";
    $("location").value = loc || "";
    $("clientMobile").value = mob || "";
    if ($("transportInfo")) $("transportInfo").value = "";
    if ($("gstModeSelect")) $("gstModeSelect").value = "none";
    $("freightCharge").value = "";
    $("discountAmount").value = "";
    $("paymentStatus").value = "none";
    $("advanceAmount").value = "";
    $("advanceWrap").hidden = true;
    qrOverrideEdited = false;
    $("qrAmountOverride").value = "";
    items = [{ description: "", qty: 1, rate: "", brand: "", unit: "PCS", itemDisc: 0 }];
    renderEditors();
    renderAllPages(false);
    renderSavedMemosList();
    if (window.AppMain) window.AppMain.switchWorkspace("editor");
  }

  function addItemFromCatalog(code, rate) {
    var cat = window.CatalogFeature ? window.CatalogFeature.lookup(code) : null;
    var isSingleEmpty = items.length === 1 && !items[0].description.trim() && (items[0].rate === "" || !Number(items[0].rate));
    var newItem = { description: code, qty: 1, rate: rate || "", brand: cat ? cat.brand : "", unit: "PCS", itemDisc: 0 };
    items = isSingleEmpty ? [newItem] : items.concat([newItem]);
    renderEditors();
    renderAllPages(true);
    if (window.AppMain) window.AppMain.switchWorkspace("editor");
  }

  function updateRateSuggestionBanner(code) {
    var box = $("rateSuggestionBanner");
    if (!box) return;
    var match = window.CatalogFeature ? window.CatalogFeature.lookup(code) : null;
    if (!match || (!match.lastRate && !match.brand)) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.innerHTML = '<span><strong>' + st.esc(match.bearingCode) + '</strong>' +
      (match.brand ? ' [' + st.esc(match.brand) + ']' : '') +
      (match.lastRate ? ' • Last: ₹' + st.money(match.lastRate) : '') +
      (Number(match.stockQty) > 0 ? ' • Stock: ' + match.stockQty : '') + '</span>' +
      (match.lastRate ? '<button type="button" id="applyLastRateBtn">Apply ₹' + match.lastRate + '</button>' : '');

    if ($("applyLastRateBtn")) {
      $("applyLastRateBtn").addEventListener("click", function () {
        for (var i = items.length - 1; i >= 0; i--) {
          if (String(items[i].description || "").trim().toUpperCase() === match.bearingCode) {
            items[i].rate = match.lastRate;
            if (match.brand && !items[i].brand) items[i].brand = match.brand;
            break;
          }
        }
        box.hidden = true;
        renderEditors();
        renderAllPages(true);
      });
    }
  }

  function renderEditors() {
    $("itemEditors").innerHTML = items.map(function (x, i) {
      var rateVal = (x.rate === "" || x.rate === null || x.rate === undefined) ? "" : st.esc(x.rate);
      return '<div class="item-card-editor" data-i="' + i + '">' +
        '<div class="item-editor">' +
          '<input list="bearingDatalist" aria-label="Bearing number" data-f="description" placeholder="Bearing No" value="' + st.esc(x.description) + '">' +
          '<input aria-label="Quantity" data-f="qty" type="number" min="0" step="any" value="' + st.esc(x.qty) + '">' +
          '<input aria-label="Rate" data-f="rate" type="number" min="0" step="0.01" placeholder="Rate ₹" value="' + rateVal + '">' +
          '<button class="remove" type="button" aria-label="Remove item">×</button>' +
        '</div>' +
        '<div class="item-sub-row">' +
          '<input data-f="brand" placeholder="Brand (Timken/SKF)" value="' + st.esc(x.brand || "") + '">' +
          '<select data-f="unit"><option value="PCS"' + (x.unit === "PCS" ? " selected" : "") + '>PCS</option><option value="SET"' + (x.unit === "SET" ? " selected" : "") + '>SET</option><option value="PAIR"' + (x.unit === "PAIR" ? " selected" : "") + '>PAIR</option><option value="BOX"' + (x.unit === "BOX" ? " selected" : "") + '>BOX</option></select>' +
          '<input data-f="itemDisc" type="number" min="0" max="100" step="0.5" placeholder="Disc %" title="Item Discount %" value="' + (x.itemDisc ? st.esc(x.itemDisc) : "") + '">' +
          '<div class="move-btns"><button type="button" class="move-btn up-btn" title="Move Up">↑</button><button type="button" class="move-btn down-btn" title="Move Down">↓</button></div>' +
        '</div>' +
      '</div>';
    }).join("");

    $("itemEditors").querySelectorAll(".item-card-editor").forEach(function (card) {
      var i = Number(card.dataset.i);
      card.querySelectorAll("input, select").forEach(function (inp) {
        var ev = inp.tagName === "SELECT" ? "change" : "input";
        inp.addEventListener(ev, function () {
          var f = inp.dataset.f;
          if (f === "description") { items[i].description = inp.value; updateRateSuggestionBanner(inp.value); }
          else if (f === "brand") items[i].brand = inp.value;
          else if (f === "unit") items[i].unit = inp.value;
          else if (f === "itemDisc") items[i].itemDisc = inp.value === "" ? 0 : Math.min(100, Math.max(0, Number(inp.value) || 0));
          else if (f === "rate") items[i].rate = inp.value === "" ? "" : Math.max(0, Number(inp.value) || 0);
          else if (f === "qty") items[i].qty = inp.value === "" ? "" : Math.max(0, Number(inp.value) || 0);
          renderAllPages(true);
        });
      });

      card.querySelector(".remove").addEventListener("click", function () {
        items.splice(i, 1);
        if (!items.length) items = [{ description: "", qty: 1, rate: "", brand: "", unit: "PCS", itemDisc: 0 }];
        renderEditors();
        renderAllPages(true);
      });

      card.querySelector(".up-btn").addEventListener("click", function () {
        if (i <= 0) return;
        var tmp = items[i - 1]; items[i - 1] = items[i]; items[i] = tmp;
        renderEditors(); renderAllPages(true);
      });

      card.querySelector(".down-btn").addEventListener("click", function () {
        if (i >= items.length - 1) return;
        var tmp = items[i + 1]; items[i + 1] = items[i]; items[i] = tmp;
        renderEditors(); renderAllPages(true);
      });
    });
  }

  function fitPreviewSheets(force) {
    var container = $("pagesContainer");
    if (!container) return;
    var isThermal = container.classList.contains("thermal-mode");
    var targetW = isThermal ? 380 : 794;
    var availWidth = container.clientWidth || targetW;
    if (!force && availWidth === lastContainerWidth) return;
    lastContainerWidth = availWidth;
    var scale = Math.min(1, availWidth / targetW);
    container.querySelectorAll(".sheet-scaler").forEach(function (scaler) {
      var sheet = scaler.firstElementChild;
      scaler.style.width = Math.round(targetW * scale) + "px";
      scaler.style.height = isThermal ? "auto" : (Math.round(1058 * scale) + "px");
      if (sheet) sheet.style.transform = scale < 1 ? "scale(" + scale + ")" : "none";
    });
  }

  function renderAllPages(triggerSave) {
    var prof = st.data.settings || window.APP_CONFIG.DEFAULT_PROFILE;
    var memoNo = $("memoNo").value;
    var docType = $("docTypeSelect").value || "CASH MEMO";
    var memoDate = $("memoDate").value;
    var client = $("clientName").value.trim();
    var clientGstin = $("clientGstin") ? $("clientGstin").value.trim() : "";
    var loc = $("location").value.trim();
    var mobile = $("clientMobile").value.trim();
    var transport = $("transportInfo") ? $("transportInfo").value.trim() : "";

    var calc = computeTotals();
    var pages = buildPaginatedChunks(calc.activeItems, calc.lastPageRowCapacity);
    var totalPages = pages.length;

    $("itemCountBadge").textContent = calc.activeItems.length + " Item" + (calc.activeItems.length === 1 ? "" : "s") + " • " + totalPages + " Page" + (totalPages === 1 ? "" : "s");
    $("downloadBtn").textContent = totalPages > 1 ? "Download All " + totalPages + " Pages (PNG)" : "Download " + docType + " PNG (3× HD)";

    var pageSubtotals = pages.map(function (p) {
      return p.items.reduce(function (sum, x) { return sum + lineNetAmount(x); }, 0);
    });

    if (!qrOverrideEdited) $("qrAmountOverride").value = calc.balanceDue.toFixed(2);

    var qrSrc = window.ExportShareFeature.buildUpiQrDataUrl(memoNo, $("lockQrAmount").checked, $("qrAmountOverride").value, calc.balanceDue);
    var savedSignatureData = window.ExportShareFeature.getSignature();
    var runningPrevSubtotal = 0;
    var runningItemIndex = 0;

    var stampHtml = "";
    if (calc.status === "paid") stampHtml = '<div><span class="status-stamp paid">PAID</span></div>';
    else if (calc.status === "unpaid") stampHtml = '<div><span class="status-stamp unpaid">UNPAID</span></div>';
    else if (calc.status === "partial") stampHtml = '<div><span class="status-stamp ' + (calc.isOverpaid ? "paid" : "partial") + '">' + (calc.isOverpaid ? "JAMA / RECEIVED" : "PARTIAL RECEIVED") + '</span></div>';

    var extraClientHtml = "";
    if (mobile) extraClientHtml += '<div class="cust-mobile">Mobile: ' + st.esc(mobile) + (clientGstin ? ' &nbsp;|&nbsp; GSTIN: ' + st.esc(clientGstin.toUpperCase()) : '') + '</div>';
    else if (clientGstin) extraClientHtml += '<div class="cust-mobile">GSTIN: ' + st.esc(clientGstin.toUpperCase()) + '</div>';
    if (transport) extraClientHtml += '<div class="cust-mobile">Transport / LR: ' + st.esc(transport) + '</div>';

    var brandMetaParts = [];
    if (prof.companyPhone) brandMetaParts.push("Ph: " + prof.companyPhone);
    if (prof.companyGstin) brandMetaParts.push("GSTIN: " + prof.companyGstin);
    var brandContactHtml = brandMetaParts.length ? '<div class="brand-contact">' + st.esc(brandMetaParts.join("  •  ")) + '</div>' : "";

    var docNoLabel = docType === "ESTIMATE" ? "Estimate No" : (docType === "DELIVERY CHALLAN" ? "Challan No" : (docType === "TAX INVOICE" ? "Invoice No" : "Memo No"));

    $("pagesContainer").innerHTML = pages.map(function (pageObj, pageIdx) {
      var isLastPage = pageIdx === totalPages - 1;
      var pageNum = pageIdx + 1;
      var chunk = pageObj.items;
      var rowSlots = pageObj.capacity;
      var startIndex = runningItemIndex;
      runningItemIndex += chunk.length;
      var currentSubtotal = pageSubtotals[pageIdx];
      var prevPagesTotal = runningPrevSubtotal;
      runningPrevSubtotal += currentSubtotal;

      var rowsHtml = "";
      for (var rIdx = 0; rIdx < rowSlots; rIdx++) {
        var item = chunk[rIdx];
        if (!item) {
          rowsHtml += "<tr><td></td><td></td><td></td><td></td><td></td></tr>";
        } else {
          var q = Math.max(0, Number(item.qty) || 0);
          var r = Math.max(0, Number(item.rate) || 0);
          var netLine = lineNetAmount(item);
          var qtyDisplay = q + (item.unit && item.unit !== "PCS" ? " " + item.unit : "");
          var descDisplay = formatItemLine(item) + (Number(item.itemDisc) > 0 ? " [-" + item.itemDisc + "%]" : "");
          rowsHtml += "<tr><td>" + (startIndex + rIdx + 1) + "</td><td>" + st.esc(descDisplay) + "</td><td>" + st.esc(qtyDisplay) + "</td><td>" + st.money(r) + "</td><td>" + st.money(netLine) + "</td></tr>";
        }
      }

      var tfootHtml = "";
      var footerRowCount = 2;

      if (!isLastPage) {
        tfootHtml =
          '<tr class="sum-sub"><td colspan="3" rowspan="2" class="words-cell"><span class="words-title">Continuation Note</span><span class="words-value">Items continued on Page ' + (pageNum + 1) + ' of ' + totalPages + '</span></td>' +
          '<td class="sum-label">PAGE ' + pageNum + ' SUBTOTAL:</td><td class="sum-val">₹' + st.money(currentSubtotal) + '</td></tr>' +
          '<tr class="sum-grand"><td colspan="2" class="sum-val" style="text-align:center;letter-spacing:.6px">TO BE CONTINUED…</td></tr>';
      } else {
        var summaryRows = [];
        if (totalPages === 1) {
          summaryRows.push({ cls: "sum-sub", label: "SUBTOTAL:", val: "₹" + st.money(calc.itemsSubtotal) });
        } else {
          var prevLabel = pageNum === 2 ? "PREV. PAGE (P1):" : "PREV. PAGES (1–" + (pageNum - 1) + "):";
          summaryRows.push({ cls: "sum-sub", label: "PAGE " + pageNum + " SUBTOTAL:", val: "₹" + st.money(currentSubtotal) });
          summaryRows.push({ cls: "sum-sub", label: prevLabel, val: "₹" + st.money(prevPagesTotal) });
        }
        if (calc.gstTotal > 0) {
          var gstLbl = calc.gstMode === "igst"
            ? "IGST (" + calc.gstRate + "%):"
            : "CGST+SGST (" + calc.gstRate + "%):";
          summaryRows.push({ cls: "sum-gst", label: gstLbl, val: "+ ₹" + st.money(calc.gstTotal) });
        }
        if (calc.freightVal > 0) summaryRows.push({ cls: "sum-freight", label: "FREIGHT & PACKING (+):", val: "+ ₹" + st.money(calc.freightVal) });
        if (calc.discountVal > 0) summaryRows.push({ cls: "sum-disc", label: "DISCOUNT (-):", val: "- ₹" + st.money(calc.appliedDiscount) });

        var wordsTitle = "Amount in Words";
        var wordsText = amountWords(calc.netTotal);

        if (calc.isPartial) {
          summaryRows.push({ cls: "sum-adv", label: "RECEIVED:", val: "- ₹" + st.money(calc.advanceVal) });
          if (calc.isOverpaid) {
            wordsTitle = "Jama Credit (In Words)";
            wordsText = amountWords(calc.jamaCredit);
            summaryRows.push({ cls: "sum-grand jama-row", label: "JAMA (CREDIT):", val: "+ ₹" + st.money(calc.jamaCredit) });
          } else {
            wordsTitle = "Balance Due (In Words)";
            wordsText = amountWords(calc.balanceDue);
            summaryRows.push({ cls: "sum-grand", label: "BALANCE DUE:", val: "₹" + st.money(calc.balanceDue) });
          }
        } else {
          summaryRows.push({ cls: "sum-grand", label: "TOTAL AMOUNT:", val: "₹" + st.money(calc.netTotal) });
        }

        footerRowCount = summaryRows.length;
        tfootHtml = summaryRows.map(function (r, idx) {
          if (idx === 0) {
            return '<tr class="' + r.cls + '"><td colspan="3" rowspan="' + footerRowCount + '" class="words-cell"><span class="words-title">' + wordsTitle + '</span><span class="words-value">' + wordsText + '</span></td>' +
              '<td class="sum-label">' + r.label + '</td><td class="sum-val">' + r.val + '</td></tr>';
          }
          return '<tr class="' + r.cls + '"><td class="sum-label">' + r.label + '</td><td class="sum-val">' + r.val + '</td></tr>';
        }).join("");
      }

      var useCompactFooter = isLastPage && footerRowCount >= 3;
      var rowClass = rowSlots === 12 ? "rows-12" : (rowSlots === 11 ? "rows-11" : "");
      var upiId = prof.upiId || "bastawala@kotakbank";
      var payee = prof.upiPayee || "MOHAMMAD ZAID BASTAWALA";

      var paymentBlockHtml = isLastPage
        ? '<div class="payment"><div class="qr-frame">' + (qrSrc ? '<img src="' + qrSrc + '" width="76" height="76" alt="UPI QR">' : '') + '</div>' +
            '<div class="payment-copy"><div class="pay-title"><span>SCAN &amp; PAY VIA UPI</span></div>' +
            '<div class="pay-sub">Scan with GPay, PhonePe, Paytm or any UPI app</div>' +
            '<div class="upi-id">UPI ID: ' + st.esc(upiId) + '</div>' +
            '<div class="account-name">' + st.esc(payee) + '</div></div></div>'
        : '<div class="payment cont-note-box"><div class="payment-copy"><div class="pay-title"><span>CONTINUED ON PAGE ' + (pageNum + 1) + ' OF ' + totalPages + '</span></div>' +
            '<div class="pay-sub">Grand total &amp; UPI payment QR provided on final page</div>' +
            '<div class="account-name" style="margin-top:4px">UPI ID: ' + st.esc(upiId) + '</div></div></div>';

      var sealHtml = "";
      if (isLastPage && calc.status === "paid") sealHtml = '<div class="status-seal paid">PAID</div>';
      else if (isLastPage && calc.status === "unpaid") sealHtml = '<div class="status-seal unpaid">UNPAID</div>';

      return '<div class="sheet-scaler"><section class="invoice-sheet" data-page="' + pageNum + '">' +
        '<div class="top-accent"><svg viewBox="0 0 794 30" preserveAspectRatio="none"><rect width="794" height="30" fill="#e2e9f2"/><polygon points="0,0 474,0 446,30 0,30" fill="#c59b27"/><polygon points="0,0 462,0 434,30 0,30" fill="#081b33"/></svg></div>' +
        '<div class="invoice-content">' +
          '<div class="header-block"><h1 class="brand">' + st.esc(prof.companyName || "BASTAWALA BEARING STORES") + '</h1>' +
            '<div class="brand-sub">' + st.esc(prof.companySub || "") + '</div>' + brandContactHtml +
            '<div class="subtitle-wrap"><span class="subtitle-line"></span><div class="subtitle">' + st.esc(docType) + '</div><span class="subtitle-line right"></span></div></div>' +
          '<div class="info-card"><div class="customer"><h3>BILL TO / CUSTOMER DETAILS</h3>' +
            '<div class="client">CLIENT: <span class="' + (client ? "" : "blank") + '">' + (client ? st.esc(client.toUpperCase()) : "----------------------") + '</span></div>' +
            '<div class="location">Location: <span class="' + (loc ? "" : "blank") + '">' + (loc ? st.esc(loc) : "----------------------") + '</span></div>' + extraClientHtml + '</div>' +
            '<div class="meta-box">' + (totalPages > 1 ? '<div><span class="page-pill">PAGE ' + pageNum + ' OF ' + totalPages + '</span></div>' : '') +
            '<div class="meta-row">' + docNoLabel + ': <strong>' + st.esc(memoNo) + '</strong></div>' +
            '<div class="meta-row">Date: <strong>' + st.esc(memoDate) + '</strong></div>' + stampHtml + '</div></div>' +
          '<div class="table-wrap"><table class="items ' + rowClass + ' ' + (useCompactFooter ? "multi-footer" : "") + '">' +
            '<colgroup><col><col><col><col><col></colgroup>' +
            '<thead><tr><th>S.NO.</th><th>ITEM CODE / DESCRIPTION</th><th>QTY</th><th>RATE (₹)</th><th>AMOUNT (₹)</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody><tfoot>' + tfootHtml + '</tfoot></table></div>' +
          paymentBlockHtml + sealHtml +
          '<div class="signature"><div class="signature-image">' + (savedSignatureData ? '<img src="' + savedSignatureData + '" alt="Sign">' : '') + '</div>' +
            '<div class="signature-line"></div><div class="sign-label">AUTHORIZED SIGNATORY</div><div class="sign-sub">For, ' + st.esc(prof.companyName || "Bastawala Bearing Stores") + '</div></div>' +
          '<div class="footer">' + st.esc(prof.footerNote || "Thank you for your business!") + '</div></div><div class="bottom-accent"></div></section></div>';
    }).join("");

    fitPreviewSheets(true);
    if (triggerSave) scheduleAutoSave();
  }

  function parseBulkLines() {
    var lines = $("bulkPaste").value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return [];
    return lines.map(function (line) {
      var cleaned = line.replace(/[₹@]/g, " ").replace(/\/-/g, " ").replace(/\s+[xX*×]\s+/g, " ");
      var parts = cleaned.split(/[\t,|]+|\s+/).filter(Boolean);
      if (parts.length >= 3) {
        var rawRate = parseFloat(parts[parts.length - 1].replace(/,/g, ""));
        var rawQty = parseFloat(parts[parts.length - 2].replace(/,/g, ""));
        if (Number.isFinite(rawRate) && Number.isFinite(rawQty)) {
          parts.pop(); parts.pop();
          var code = parts.join(" ");
          var cat = window.CatalogFeature ? window.CatalogFeature.lookup(code) : null;
          return { description: code, qty: Math.max(0, rawQty), rate: Math.max(0, rawRate), brand: cat ? cat.brand : "", unit: "PCS", itemDisc: 0 };
        }
      }
      return { description: line, qty: 1, rate: "", brand: "", unit: "PCS", itemDisc: 0 };
    });
  }

  function init() {
    $("memoDate").value = st.today();
    var latest = getLatestSavedMemoNumber();
    $("memoNo").value = latest ? getNextAvailableMemoNumber(latest) : defaultStartMemoNo();

    ["memoNo", "memoDate", "clientName", "clientGstin", "location", "clientMobile", "transportInfo", "freightCharge", "discountAmount", "advanceAmount"].forEach(function (id) {
      if (!$(id)) return;
      $(id).addEventListener("input", function () {
        if (id === "clientName" && window.CRMFeature) window.CRMFeature.autoFillClientDetails($("clientName").value);
        renderAllPages(true);
      });
    });

    $("docTypeSelect").addEventListener("change", function () { renderAllPages(true); });
    if ($("gstModeSelect")) $("gstModeSelect").addEventListener("change", function () { renderAllPages(true); });
    if ($("gstRateSelect")) $("gstRateSelect").addEventListener("change", function () { renderAllPages(true); });
    if ($("autoRoundOff")) $("autoRoundOff").addEventListener("change", function () { renderAllPages(true); });

    if ($("paperFormatSelect")) {
      $("paperFormatSelect").addEventListener("change", function () {
        var isThermal = $("paperFormatSelect").value === "thermal";
        $("pagesContainer").classList.toggle("thermal-mode", isThermal);
        fitPreviewSheets(true);
      });
    }

    $("paymentStatus").addEventListener("change", function () {
      $("advanceWrap").hidden = $("paymentStatus").value !== "partial";
      renderAllPages(true);
    });
    $("lockQrAmount").addEventListener("change", function () { renderAllPages(true); });
    $("qrAmountOverride").addEventListener("input", function () {
      qrOverrideEdited = $("qrAmountOverride").value.trim() !== "";
      renderAllPages(true);
    });
    $("memoSearch").addEventListener("input", renderSavedMemosList);
    $("clearSearchBtn").addEventListener("click", function () { $("memoSearch").value = ""; renderSavedMemosList(); });

    $("nextMemoBtn").addEventListener("click", function () {
      startNewMemoForClient("", "", "", "");
    });

    $("addItem").addEventListener("click", function () {
      items.push({ description: "", qty: 1, rate: "", brand: "", unit: "PCS", itemDisc: 0 });
      renderEditors();
      renderAllPages(true);
    });

    $("clearItems").addEventListener("click", function () {
      items = [{ description: "", qty: 1, rate: "", brand: "", unit: "PCS", itemDisc: 0 }];
      renderEditors();
      renderAllPages(true);
    });

    $("appendBulkBtn").addEventListener("click", function () {
      var parsed = parseBulkLines();
      if (!parsed.length) return;
      var isSingleEmpty = items.length === 1 && !items[0].description.trim() && (items[0].rate === "" || !Number(items[0].rate));
      items = isSingleEmpty ? parsed : items.concat(parsed);
      $("bulkPaste").value = "";
      renderEditors();
      renderAllPages(true);
    });

    $("replaceBulkBtn").addEventListener("click", function () {
      var parsed = parseBulkLines();
      if (!parsed.length) return;
      items = parsed;
      $("bulkPaste").value = "";
      renderEditors();
      renderAllPages(true);
    });

    window.addEventListener("resize", function () { fitPreviewSheets(false); });
    window.addEventListener("beforeunload", flushPendingSaveSync);
    window.addEventListener("pagehide", flushPendingSaveSync);

    renderEditors();
    renderAllPages(false);
    renderSavedMemosList();
  }

  return {
    init: init,
    renderAllPages: renderAllPages,
    fitPreviewSheets: fitPreviewSheets,
    flushPendingSaveSync: flushPendingSaveSync,
    captureCurrentMemoSnapshot: captureCurrentMemoSnapshot,
    refreshSavedStatusBadge: refreshSavedStatusBadge,
    renderSavedMemosList: renderSavedMemosList,
    loadSavedMemo: loadSavedMemo,
    duplicateSavedMemo: duplicateSavedMemo,
    startNewMemoForClient: startNewMemoForClient,
    addItemFromCatalog: addItemFromCatalog,
    getLatestSavedMemoNumber: getLatestSavedMemoNumber,
    getNextAvailableMemoNumber: getNextAvailableMemoNumber,
    defaultStartMemoNo: defaultStartMemoNo
  };
})();
