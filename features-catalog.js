window.CatalogFeature = (function () {
  var st = window.StudioState;
  var $ = function (id) { return document.getElementById(id); };

  function learnFromMemo(memo) {
    if (!memo || !Array.isArray(memo.items)) return;
    var client = String(memo.clientName || "Walk-in").trim();
    var date = String(memo.memoDate || "");
    memo.items.forEach(function (it) {
      var code = String(it.description || "").trim().toUpperCase();
      var rate = Number(it.rate) || 0;
      if (!code || rate <= 0) return;
      var prev = st.data.catalog[code] || {
        bearingCode: code, brand: "", dimensions: "", hsn: "8482",
        description: "", costPrice: 0, stockQty: 0, minStock: 2, shelfBin: ""
      };
      st.data.catalog[code] = Object.assign({}, prev, {
        bearingCode: code,
        brand: it.brand || prev.brand || "",
        lastRate: rate,
        lastClient: client,
        lastSoldDate: date,
        updatedAt: new Date().toISOString()
      });
    });
    st.persistLocal();
    refreshDatalist();
  }

  function deductStockForMemo(memo) {
    if (!memo || !Array.isArray(memo.items)) return;
    var changed = false;
    memo.items.forEach(function (it) {
      var code = String(it.description || "").trim().toUpperCase();
      var qty = Math.max(0, Number(it.qty) || 0);
      if (code && qty > 0 && st.data.catalog[code]) {
        st.data.catalog[code].stockQty = Math.max(0, (Number(st.data.catalog[code].stockQty) || 0) - qty);
        changed = true;
      }
    });
    if (changed) {
      st.persistLocal();
      renderCatalogWorkspace();
    }
  }

  function lookup(code) {
    var key = String(code || "").trim().toUpperCase();
    return key ? (st.data.catalog[key] || null) : null;
  }

  function refreshDatalist() {
    var dl = $("bearingDatalist");
    if (!dl) return;
    var entries = Object.values(st.data.catalog).sort(function (a, b) {
      return a.bearingCode.localeCompare(b.bearingCode);
    });
    dl.innerHTML = entries.map(function (c) {
      var label = c.bearingCode +
        (c.brand ? " [" + c.brand + "]" : "") +
        (c.dimensions ? " (" + c.dimensions + ")" : "") +
        (c.lastRate ? " — ₹" + st.money(c.lastRate) : "") +
        (Number(c.stockQty) > 0 ? " | Stock: " + c.stockQty : "");
      return '<option value="' + st.esc(c.bearingCode) + '">' + st.esc(label) + '</option>';
    }).join("");
  }

  function renderCatalogWorkspace() {
    var tbody = $("catalogTbody");
    if (!tbody) return;
    var q = ($("catalogSearchInput") ? $("catalogSearchInput").value : "").trim().toLowerCase();
    var lowOnly = $("catLowStockOnly") ? $("catLowStockOnly").checked : false;

    var all = Object.values(st.data.catalog);
    var totalStockVal = all.reduce(function (s, c) {
      return s + ((Number(c.stockQty) || 0) * (Number(c.costPrice || c.lastRate) || 0));
    }, 0);
    var lowStockCount = all.filter(function (c) {
      return (Number(c.minStock) || 0) > 0 && (Number(c.stockQty) || 0) <= (Number(c.minStock) || 0);
    }).length;

    if ($("catKpiStrip")) {
      $("catKpiStrip").innerHTML =
        '<div class="kpi-box"><div class="kpi-lbl">Catalog Bearings</div><div class="kpi-num">' + all.length + '</div><div class="kpi-sub">Saved Bearing Part Numbers</div></div>' +
        '<div class="kpi-box gold"><div class="kpi-lbl">Est. Inventory Value</div><div class="kpi-num">₹' + st.money(totalStockVal) + '</div><div class="kpi-sub">Based on Cost / Selling Rate</div></div>' +
        '<div class="kpi-box red"><div class="kpi-lbl">Low Stock Alerts</div><div class="kpi-num" style="color:#b91c1c">' + lowStockCount + ' Items</div><div class="kpi-sub">At or Below Min Stock</div></div>' +
        '<div class="kpi-box green"><div class="kpi-lbl">Auto-Rate Memory</div><div class="kpi-num" style="color:#15803d">Active</div><div class="kpi-sub">Recalls Last Price on Entry</div></div>';
    }

    var list = all.filter(function (c) {
      var isLow = (Number(c.minStock) || 0) > 0 && (Number(c.stockQty) || 0) <= (Number(c.minStock) || 0);
      if (lowOnly && !isLow) return false;
      if (!q) return true;
      return String(c.bearingCode || "").toLowerCase().indexOf(q) !== -1 ||
        String(c.brand || "").toLowerCase().indexOf(q) !== -1 ||
        String(c.dimensions || "").toLowerCase().indexOf(q) !== -1 ||
        String(c.shelfBin || "").toLowerCase().indexOf(q) !== -1 ||
        String(c.lastClient || "").toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) {
      return a.bearingCode.localeCompare(b.bearingCode);
    });

    if ($("catalogCountBadge")) $("catalogCountBadge").textContent = list.length + " Bearings";

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:#64748b">No bearings found in catalog.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (c) {
      var stock = Number(c.stockQty) || 0;
      var minS = Number(c.minStock) || 0;
      var isLow = minS > 0 && stock <= minS;
      var margin = (Number(c.lastRate) > 0 && Number(c.costPrice) > 0)
        ? Math.round(((Number(c.lastRate) - Number(c.costPrice)) / Number(c.lastRate)) * 100) + "%"
        : "—";

      return '<tr>' +
        '<td><strong>' + st.esc(c.bearingCode) + '</strong>' + (c.shelfBin ? '<div style="font-size:10.5px;color:#64748b">Rack: ' + st.esc(c.shelfBin) + '</div>' : '') + '</td>' +
        '<td>' + st.esc(c.brand || "—") + '</td>' +
        '<td>' + st.esc(c.dimensions || "—") + '<div style="font-size:10.5px;color:#64748b">HSN: ' + st.esc(c.hsn || "8482") + '</div></td>' +
        '<td>₹' + st.money(c.costPrice) + '</td>' +
        '<td style="font-weight:800;color:#081b33">₹' + st.money(c.lastRate) + '<div style="font-size:10.5px;color:#15803d">Margin: ' + margin + '</div></td>' +
        '<td><span class="status-chip ' + (isLow ? 'low' : 'ok') + '">' + stock + ' pcs</span></td>' +
        '<td style="font-size:12px">' + st.esc(c.lastClient || "—") + '</td>' +
        '<td style="text-align:right">' +
          '<div class="tbl-btn-group" style="justify-content:flex-end">' +
            '<button type="button" class="tbl-btn edit-cat-btn" data-code="' + st.esc(c.bearingCode) + '">Edit</button>' +
            '<button type="button" class="tbl-btn edit add-to-memo-btn" data-code="' + st.esc(c.bearingCode) + '" data-rate="' + (Number(c.lastRate) || 0) + '">+ Memo</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join("");

    tbody.querySelectorAll(".add-to-memo-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (window.MemoFeature) window.MemoFeature.addItemFromCatalog(btn.dataset.code, Number(btn.dataset.rate) || "");
      });
    });

    tbody.querySelectorAll(".edit-cat-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var c = st.data.catalog[btn.dataset.code];
        if (!c) return;
        $("catCodeInput").value = c.bearingCode;
        $("catBrandInput").value = c.brand || "";
        $("catDimInput").value = c.dimensions || "";
        $("catCostInput").value = c.costPrice || "";
        $("catRateInput").value = c.lastRate || "";
        $("catStockInput").value = c.stockQty || "";
        $("catMinStockInput").value = c.minStock || "";
        $("catShelfInput").value = c.shelfBin || "";
        $("catCodeInput").focus();
      });
    });
  }

  function init() {
    var addBtn = $("catSaveBtn");
    if (addBtn) {
      addBtn.addEventListener("click", function () {
        var code = ($("catCodeInput").value || "").trim().toUpperCase();
        if (!code) { alert("Please enter Bearing Code."); return; }

        var item = {
          bearingCode: code,
          brand: ($("catBrandInput").value || "").trim(),
          dimensions: ($("catDimInput").value || "").trim(),
          hsn: "8482",
          costPrice: Math.max(0, Number($("catCostInput").value) || 0),
          lastRate: Math.max(0, Number($("catRateInput").value) || 0),
          stockQty: Math.max(0, Number($("catStockInput").value) || 0),
          minStock: Math.max(0, Number($("catMinStockInput").value) || 0),
          shelfBin: ($("catShelfInput").value || "").trim(),
          updatedAt: new Date().toISOString()
        };

        st.data.catalog[code] = Object.assign({}, st.data.catalog[code] || {}, item);
        st.logActivity("CATALOG_SAVE", "Saved " + code + " @ ₹" + item.lastRate);
        st.persistLocal();
        refreshDatalist();
        renderCatalogWorkspace();

        ["catCodeInput", "catBrandInput", "catDimInput", "catCostInput", "catRateInput", "catStockInput", "catMinStockInput", "catShelfInput"].forEach(function (id) {
          if ($(id)) $(id).value = "";
        });

        if (window.StudioAPI.hasUrl() && window.StudioAPI.getPin()) {
          window.StudioAPI.call({ action: "saveCatalogItem", item: item }).catch(function () {});
        }
      });
    }

    if ($("catalogSearchInput")) $("catalogSearchInput").addEventListener("input", renderCatalogWorkspace);
    if ($("catLowStockOnly")) $("catLowStockOnly").addEventListener("change", renderCatalogWorkspace);
  }

  return {
    init: init,
    learnFromMemo: learnFromMemo,
    deductStockForMemo: deductStockForMemo,
    lookup: lookup,
    refreshDatalist: refreshDatalist,
    renderCatalogWorkspace: renderCatalogWorkspace
  };
})();
