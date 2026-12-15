window.AnalyticsFeature = (function () {
  var st = window.StudioState;
  var $ = function (id) { return document.getElementById(id); };
  var currentReadingMemoNo = "";
  var lastFilteredMemos = [];

  function parseMemoDateToTimestamp(dateStr, fallbackIso) {
    var s = String(dateStr || "").trim();
    var m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
    if (m) {
      var months = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
      var monIdx = months[m[2].toLowerCase()];
      if (monIdx !== undefined) return new Date(Number(m[3]), monIdx, Number(m[1])).getTime();
    }
    var parsed = Date.parse(s);
    if (!isNaN(parsed)) return parsed;
    var fb = Date.parse(String(fallbackIso || ""));
    return isNaN(fb) ? 0 : fb;
  }

  function extractMonthKey(dateStr) {
    var s = String(dateStr || "").trim();
    var m = s.match(/([A-Za-z]{3})\s+(\d{4})$/);
    return m ? (m[1] + " " + m[2]) : "";
  }

  function extractTrailingNumber(memoNo) {
    var m = String(memoNo || "").match(/(\d+)$/);
    return m ? Number(m[1]) : 0;
  }

  function populateMonthFilterDropdown() {
    var sel = $("ledgerMonthFilter");
    if (!sel) return;
    var prevVal = sel.value || "all";
    var monthMap = {};
    Object.values(st.data.memos).forEach(function (m) {
      var mk = extractMonthKey(m.memoDate);
      if (mk) monthMap[mk] = parseMemoDateToTimestamp("01 " + mk, m.updatedAt);
    });
    var sortedMonths = Object.keys(monthMap).sort(function (a, b) { return monthMap[b] - monthMap[a]; });
    sel.innerHTML = '<option value="all">All Months</option>' +
      sortedMonths.map(function (mk) { return '<option value="' + st.esc(mk) + '">' + st.esc(mk) + '</option>'; }).join("");
    if (prevVal === "all" || monthMap[prevVal]) sel.value = prevVal;
  }

  function renderMonthlyChart() {
    var container = $("swMonthlyChart");
    if (!container) return;
    var map = {};
    Object.values(st.data.memos).forEach(function (m) {
      var mk = extractMonthKey(m.memoDate) || "Other";
      if (!map[mk]) map[mk] = { label: mk, total: 0, ts: parseMemoDateToTimestamp("01 " + mk, m.updatedAt) };
      map[mk].total += Number(m.netTotal) || 0;
    });
    var cols = Object.values(map).sort(function (a, b) { return a.ts - b.ts; }).slice(-8);
    if (!cols.length) {
      container.innerHTML = '<div style="width:100%;text-align:center;color:#64748b;font-size:12px;align-self:center">No monthly sales data yet.</div>';
      return;
    }
    var maxVal = Math.max.apply(null, cols.map(function (c) { return c.total; })) || 1;
    container.innerHTML = cols.map(function (c) {
      var pct = Math.max(8, Math.round((c.total / maxVal) * 100));
      var shortVal = c.total >= 100000 ? "₹" + (c.total / 100000).toFixed(1) + "L" : "₹" + Math.round(c.total / 1000) + "k";
      return '<div class="chart-col">' +
        '<div class="chart-val">' + shortVal + '</div>' +
        '<div class="chart-bar" style="height:' + pct + '%" title="' + st.esc(c.label) + ': ₹' + st.money(c.total) + '"></div>' +
        '<div class="chart-lbl">' + st.esc(c.label) + '</div>' +
      '</div>';
    }).join("");
  }

  function openMemoQuickReader(memoNo) {
    var m = st.data.memos[memoNo];
    if (!m) return;
    currentReadingMemoNo = memoNo;
    $("swReaderPanel").hidden = false;
    $("readerMemoTitle").textContent = m.memoNo + " • " + (m.memoDate || "");

    var cleanItems = Array.isArray(m.items) ? m.items.filter(function (it) { return String(it.description || "").trim() !== ""; }) : [];
    var subTotal = cleanItems.reduce(function (acc, it) { return acc + (Math.max(0, Number(it.qty) || 0) * Math.max(0, Number(it.rate) || 0)); }, 0);
    var freight = Math.max(0, Number(m.freightCharge) || 0);
    var disc = Math.max(0, Number(m.discountAmount) || 0);
    var net = Number.isFinite(Number(m.netTotal)) ? Number(m.netTotal) : Math.max(0, subTotal + freight - disc);

    var rowsHtml = cleanItems.length
      ? cleanItems.map(function (it, idx) {
          var q = Math.max(0, Number(it.qty) || 0);
          var r = Math.max(0, Number(it.rate) || 0);
          return '<tr><td>' + (idx + 1) + '</td><td><strong>' + st.esc(it.description) + '</strong></td><td style="text-align:center">' + q + '</td><td style="text-align:right">₹' + st.money(r) + '</td><td style="text-align:right"><strong>₹' + st.money(q * r) + '</strong></td></tr>';
        }).join("")
      : '<tr><td colspan="5" style="text-align:center;color:#64748b">No items</td></tr>';

    $("readerMemoBody").innerHTML =
      '<div style="background:#f8fafc;border:1px solid #dbe4ef;border-radius:8px;padding:8px 10px;font-size:12.5px">' +
        '<div><strong>Type:</strong> ' + st.esc(m.docType || "CASH MEMO") + '</div>' +
        '<div><strong>Client:</strong> ' + st.esc((m.clientName || "").trim() || "Walk-in Client") + '</div>' +
        (m.location ? '<div><strong>Location:</strong> ' + st.esc(m.location) + '</div>' : '') +
        (m.clientMobile ? '<div><strong>Mobile:</strong> ' + st.esc(m.clientMobile) + '</div>' : '') +
        (m.transportInfo ? '<div><strong>Transport/LR:</strong> ' + st.esc(m.transportInfo) + '</div>' : '') +
        '<div style="margin-top:4px"><strong>Status:</strong> <span class="status-chip ' + st.esc(m.paymentStatus || "none") + '">' + st.esc((m.paymentStatus || "none").toUpperCase()) + '</span></div>' +
      '</div>' +
      '<table class="reader-items-tbl"><thead><tr><th>#</th><th>Bearing</th><th style="text-align:center">Qty</th><th style="text-align:right">Rate</th><th style="text-align:right">Amt</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '<div style="background:#f1f5f9;border-radius:8px;padding:8px 10px">' +
        '<div style="display:flex;justify-content:space-between;font-size:12px"><span>Subtotal:</span><strong>₹' + st.money(subTotal) + '</strong></div>' +
        '<div style="display:flex;justify-content:space-between;font-size:14px;color:#081b33;border-top:1px solid #cbd5e1;padding-top:5px;margin-top:5px"><strong>Net Total:</strong><strong>₹' + st.money(net) + '</strong></div>' +
      '</div>';
  }

  function renderSummaryWorkspace() {
    renderMonthlyChart();
    var q = ($("ledgerSearchInput").value || "").trim().toLowerCase();
    var monthFilter = $("ledgerMonthFilter").value || "all";
    var statusFilter = $("ledgerStatusFilter").value || "all";
    var sortBy = $("ledgerSortSelect").value || "date_desc";

    var filtered = Object.values(st.data.memos).filter(function (m) {
      if (!m || !m.memoNo) return false;
      if (monthFilter !== "all" && extractMonthKey(m.memoDate) !== monthFilter) return false;
      var status = m.paymentStatus || "none";
      if (statusFilter !== "all" && status !== statusFilter) return false;

      if (q) {
        var metaHit =
          String(m.memoNo || "").toLowerCase().indexOf(q) !== -1 ||
          String(m.clientName || "").toLowerCase().indexOf(q) !== -1 ||
          String(m.location || "").toLowerCase().indexOf(q) !== -1 ||
          String(m.clientMobile || "").toLowerCase().indexOf(q) !== -1 ||
          String(m.memoDate || "").toLowerCase().indexOf(q) !== -1;
        var itemHit = Array.isArray(m.items) && m.items.some(function (it) {
          return String(it.description || "").toLowerCase().indexOf(q) !== -1;
        });
        if (!metaHit && !itemHit) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (sortBy === "date_asc") return parseMemoDateToTimestamp(a.memoDate, a.updatedAt) - parseMemoDateToTimestamp(b.memoDate, b.updatedAt);
      if (sortBy === "memo_desc") return extractTrailingNumber(b.memoNo) - extractTrailingNumber(a.memoNo);
      if (sortBy === "memo_asc") return extractTrailingNumber(a.memoNo) - extractTrailingNumber(b.memoNo);
      if (sortBy === "amount_desc") return (Number(b.netTotal) || 0) - (Number(a.netTotal) || 0);
      if (sortBy === "amount_asc") return (Number(a.netTotal) || 0) - (Number(b.netTotal) || 0);
      return parseMemoDateToTimestamp(b.memoDate, b.updatedAt) - parseMemoDateToTimestamp(a.memoDate, a.updatedAt) ||
        extractTrailingNumber(b.memoNo) - extractTrailingNumber(a.memoNo);
    });

    lastFilteredMemos = filtered;

    var totalSales = 0, receivedTotal = 0, unpaidTotal = 0, totalQtySold = 0;
    var itemStats = {};

    filtered.forEach(function (m) {
      var net = Number(m.netTotal) || 0;
      totalSales += net;
      if (m.paymentStatus === "paid") receivedTotal += net;
      else if (m.paymentStatus === "unpaid") unpaidTotal += net;
      else if (m.paymentStatus === "partial") {
        var adv = Math.max(0, Number(m.advanceAmount) || 0);
        receivedTotal += Math.min(net, adv);
        if (net > adv) unpaidTotal += (net - adv);
      }

      if (Array.isArray(m.items)) {
        m.items.forEach(function (it) {
          var code = String(it.description || "").trim().toUpperCase();
          if (!code) return;
          var qty = Math.max(0, Number(it.qty) || 0);
          var rate = Math.max(0, Number(it.rate) || 0);
          totalQtySold += qty;
          if (!itemStats[code]) itemStats[code] = { code: code, qty: 0, amount: 0 };
          itemStats[code].qty += qty;
          itemStats[code].amount += qty * rate;
        });
      }
    });

    $("swKpiStrip").innerHTML =
      '<div class="kpi-box gold"><div class="kpi-lbl">Filtered Total Sales</div><div class="kpi-num">₹' + st.money(totalSales) + '</div><div class="kpi-sub">' + filtered.length + ' Documents</div></div>' +
      '<div class="kpi-box green"><div class="kpi-lbl">Paid / Received</div><div class="kpi-num" style="color:#15803d">₹' + st.money(receivedTotal) + '</div><div class="kpi-sub">Paid + Partial Received</div></div>' +
      '<div class="kpi-box red"><div class="kpi-lbl">Unpaid Receivable</div><div class="kpi-num" style="color:#b91c1c">₹' + st.money(unpaidTotal) + '</div><div class="kpi-sub">Pending Collection</div></div>' +
      '<div class="kpi-box"><div class="kpi-lbl">Bearings Sold</div><div class="kpi-num">' + totalQtySold + ' pcs</div><div class="kpi-sub">' + Object.keys(itemStats).length + ' Unique Codes</div></div>';

    $("swFilteredCountBadge").textContent = filtered.length + " Records";

    if (!filtered.length) {
      $("swLedgerTbody").innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:#64748b">No records match the selected filters.</td></tr>';
    } else {
      $("swLedgerTbody").innerHTML = filtered.map(function (m) {
        var validItems = Array.isArray(m.items) ? m.items.filter(function (it) { return String(it.description || "").trim() !== ""; }) : [];
        var itemsPreview = validItems.slice(0, 2).map(function (it) { return String(it.description).trim() + " ×" + (Number(it.qty) || 0); }).join(", ");
        if (validItems.length > 2) itemsPreview += " +" + (validItems.length - 2) + " more";
        var status = m.paymentStatus || "none";
        var stLabel = status === "none" ? "STANDARD" : status.toUpperCase();

        return '<tr>' +
          '<td><strong>' + st.esc(m.memoNo) + '</strong><div style="font-size:10px;color:#64748b">' + st.esc(m.docType || "CASH MEMO") + '</div></td>' +
          '<td style="white-space:nowrap">' + st.esc(m.memoDate || "") + '</td>' +
          '<td><div style="font-weight:700;color:#081b33">' + st.esc((m.clientName || "").trim() || "Walk-in Client") + '</div>' + (m.location ? '<div style="font-size:11px;color:#64748b">' + st.esc(m.location) + '</div>' : '') + '</td>' +
          '<td style="max-width:210px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#334155">' + st.esc(itemsPreview || "—") + '</td>' +
          '<td><span class="status-chip ' + st.esc(status) + '">' + st.esc(stLabel) + '</span></td>' +
          '<td style="text-align:right;font-weight:800;white-space:nowrap">₹' + st.money(m.netTotal) + '</td>' +
          '<td style="text-align:right"><div class="tbl-btn-group" style="justify-content:flex-end">' +
            '<button type="button" class="tbl-btn read-row-btn" data-no="' + st.esc(m.memoNo) + '">👁️</button>' +
            '<button type="button" class="tbl-btn dup dup-row-btn" data-no="' + st.esc(m.memoNo) + '" title="Duplicate as New Memo">📋</button>' +
            '<button type="button" class="tbl-btn edit edit-row-btn" data-no="' + st.esc(m.memoNo) + '">✏️ Edit</button>' +
          '</div></td>' +
        '</tr>';
      }).join("");

      $("swLedgerTbody").querySelectorAll(".read-row-btn").forEach(function (b) {
        b.addEventListener("click", function () { openMemoQuickReader(b.dataset.no); });
      });
      $("swLedgerTbody").querySelectorAll(".dup-row-btn").forEach(function (b) {
        b.addEventListener("click", function () {
          if (window.MemoFeature) window.MemoFeature.duplicateSavedMemo(b.dataset.no);
        });
      });
      $("swLedgerTbody").querySelectorAll(".edit-row-btn").forEach(function (b) {
        b.addEventListener("click", function () {
          if (window.MemoFeature) window.MemoFeature.loadSavedMemo(b.dataset.no);
        });
      });
    }

    var sortedItems = Object.values(itemStats).sort(function (a, b) { return b.qty - a.qty || b.amount - a.amount; });
    $("swUniqueItemsBadge").textContent = sortedItems.length + " Codes";
    $("swTopItemsList").innerHTML = sortedItems.length
      ? sortedItems.slice(0, 12).map(function (it) {
          return '<div class="top-item-row" data-code="' + st.esc(it.code) + '"><strong>' + st.esc(it.code) + '</strong><span>' + it.qty + ' pcs • <strong>₹' + st.money(it.amount) + '</strong></span></div>';
        }).join("")
      : '<div class="saved-empty">No items in this filter range.</div>';

    $("swTopItemsList").querySelectorAll(".top-item-row").forEach(function (row) {
      row.addEventListener("click", function () {
        $("ledgerSearchInput").value = row.dataset.code;
        renderSummaryWorkspace();
      });
    });
  }

  function exportFilteredCsv() {
    if (!lastFilteredMemos.length) { alert("No filtered memos to export."); return; }
    var rows = [["MemoNo", "DocType", "Date", "ClientName", "GSTIN", "Location", "Mobile", "Items", "GSTTotal", "Freight", "Discount", "NetTotal", "Status", "Received"]];
    lastFilteredMemos.forEach(function (m) {
      var itemsStr = (Array.isArray(m.items) ? m.items : [])
        .filter(function (it) { return String(it.description || "").trim() !== ""; })
        .map(function (it) { return it.description + " x" + it.qty + "@" + it.rate; })
        .join("; ");
      rows.push([
        m.memoNo, m.docType || "CASH MEMO", m.memoDate, m.clientName, m.clientGstin || "", m.location, m.clientMobile,
        itemsStr, m.gstTotal || 0, m.freightCharge || 0, m.discountAmount || 0, m.netTotal || 0, m.paymentStatus || "none", m.advanceAmount || 0
      ]);
    });
    var csv = rows.map(function (r) {
      return r.map(function (cell) { return '"' + String(cell == null ? "" : cell).replace(/"/g, '""') + '"'; }).join(",");
    }).join("\n");

    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "Bastawala_Ledger_" + new Date().toISOString().slice(0, 10) + ".csv";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function init() {
    ["ledgerSearchInput", "ledgerMonthFilter", "ledgerStatusFilter", "ledgerSortSelect"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener(id === "ledgerSearchInput" ? "input" : "change", renderSummaryWorkspace);
    });
    if ($("closeReaderBtn")) $("closeReaderBtn").addEventListener("click", function () { $("swReaderPanel").hidden = true; });
    if ($("readerCloseBottomBtn")) $("readerCloseBottomBtn").addEventListener("click", function () { $("swReaderPanel").hidden = true; });
    if ($("readerEditBtn")) $("readerEditBtn").addEventListener("click", function () {
      if (currentReadingMemoNo && window.MemoFeature) window.MemoFeature.loadSavedMemo(currentReadingMemoNo);
    });
    if ($("exportCsvBtn")) $("exportCsvBtn").addEventListener("click", exportFilteredCsv);
  }

  return {
    init: init,
    populateMonthFilterDropdown: populateMonthFilterDropdown,
    renderSummaryWorkspace: renderSummaryWorkspace
  };
})();
