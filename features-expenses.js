window.ExpensesFeature = (function () {
  var st = window.StudioState;
  var $ = function (id) { return document.getElementById(id); };

  function renderExpensesWorkspace() {
    var tbody = $("expTbody");
    if (!tbody) return;
    var q = ($("expSearchInput") ? $("expSearchInput").value : "").trim().toLowerCase();

    var list = (st.data.expenses || []).filter(function (e) {
      if (!q) return true;
      return String(e.category || "").toLowerCase().indexOf(q) !== -1 ||
        String(e.description || "").toLowerCase().indexOf(q) !== -1 ||
        String(e.date || "").toLowerCase().indexOf(q) !== -1;
    });

    var totalExp = list.reduce(function (s, e) { return s + (Number(e.amount) || 0); }, 0);
    var totalSales = Object.values(st.data.memos).reduce(function (s, m) { return s + (Number(m.netTotal) || 0); }, 0);
    var netCashflow = totalSales - totalExp;

    if ($("expKpiStrip")) {
      $("expKpiStrip").innerHTML =
        '<div class="kpi-box gold"><div class="kpi-lbl">Gross Billing</div><div class="kpi-num">₹' + st.money(totalSales) + '</div><div class="kpi-sub">All Saved Documents</div></div>' +
        '<div class="kpi-box red"><div class="kpi-lbl">Total Expenses</div><div class="kpi-num" style="color:#b91c1c">₹' + st.money(totalExp) + '</div><div class="kpi-sub">' + list.length + ' Expense Entries</div></div>' +
        '<div class="kpi-box green"><div class="kpi-lbl">Net Surplus (Sales - Exp)</div><div class="kpi-num" style="color:#15803d">₹' + st.money(netCashflow) + '</div><div class="kpi-sub">Operating Cash Position</div></div>' +
        '<div class="kpi-box"><div class="kpi-lbl">Top Expense Head</div><div class="kpi-num">' + st.esc(getTopCategory(list)) + '</div><div class="kpi-sub">Highest Spend Category</div></div>';
    }

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748b">No expenses recorded yet. Add freight, packing, wooden crate, or shop expenses above.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (e) {
      return '<tr>' +
        '<td>' + st.esc(e.date || "") + '</td>' +
        '<td><strong>' + st.esc(e.category || "General") + '</strong></td>' +
        '<td>' + st.esc(e.description || "—") + '</td>' +
        '<td>' + st.esc(e.paymentMode || "Cash/UPI") + '</td>' +
        '<td style="text-align:right;font-weight:800;color:#b91c1c">₹' + st.money(e.amount) + '</td>' +
        '<td style="text-align:right"><button type="button" class="saved-del del-exp-btn" data-id="' + st.esc(e.expenseId) + '">Delete</button></td>' +
      '</tr>';
    }).join("");

    tbody.querySelectorAll(".del-exp-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.dataset.id;
        st.data.expenses = st.data.expenses.filter(function (x) { return x.expenseId !== id; });
        st.logActivity("EXPENSE_DEL", "Deleted expense " + id);
        st.persistLocal();
        renderExpensesWorkspace();
        if (window.StudioAPI.hasUrl() && window.StudioAPI.getPin()) {
          window.StudioAPI.call({ action: "deleteExpense", expenseId: id }).catch(function () {});
        }
      });
    });
  }

  function getTopCategory(list) {
    if (!list.length) return "—";
    var map = {};
    list.forEach(function (e) { map[e.category] = (map[e.category] || 0) + (Number(e.amount) || 0); });
    return Object.keys(map).sort(function (a, b) { return map[b] - map[a]; })[0] || "—";
  }

  function init() {
    if ($("expDateInput")) $("expDateInput").value = st.today();
    if ($("expSaveBtn")) {
      $("expSaveBtn").addEventListener("click", function () {
        var amt = Math.max(0, Number($("expAmountInput").value) || 0);
        if (!amt) { alert("Please enter expense amount."); return; }
        var exp = {
          expenseId: "EXP-" + Date.now(),
          date: ($("expDateInput").value || st.today()).trim(),
          category: $("expCatSelect").value || "Packing & Crate",
          description: ($("expDescInput").value || "").trim(),
          amount: amt,
          paymentMode: $("expModeSelect").value || "UPI / Bank",
          updatedAt: new Date().toISOString()
        };
        st.data.expenses.unshift(exp);
        st.logActivity("EXPENSE_ADD", exp.category + " — ₹" + exp.amount);
        st.persistLocal();
        renderExpensesWorkspace();
        $("expDescInput").value = "";
        $("expAmountInput").value = "";

        if (window.StudioAPI.hasUrl() && window.StudioAPI.getPin()) {
          window.StudioAPI.call({ action: "saveExpense", expense: exp }).catch(function () {});
        }
      });
    }
    if ($("expSearchInput")) $("expSearchInput").addEventListener("input", renderExpensesWorkspace);
  }

  return { init: init, renderExpensesWorkspace: renderExpensesWorkspace };
})();
