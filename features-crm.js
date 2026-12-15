window.CRMFeature = (function () {
  var st = window.StudioState;
  var $ = function (id) { return document.getElementById(id); };

  function buildCustomerSummary() {
    var map = {};
    Object.values(st.data.memos).forEach(function (m) {
      var name = String(m.clientName || "").trim();
      if (!name) return;
      var key = name.toUpperCase();
      var net = Number(m.netTotal) || 0;
      var status = m.paymentStatus || "none";
      var adv = Math.max(0, Number(m.advanceAmount) || 0);
      var received = status === "paid" ? net : (status === "partial" ? Math.min(net, adv) : 0);
      var pending = status === "unpaid" ? net : (status === "partial" ? Math.max(0, net - adv) : 0);

      if (!map[key]) {
        map[key] = {
          key: key,
          clientName: name,
          gstin: String(m.clientGstin || "").trim(),
          location: String(m.location || "").trim(),
          mobile: String(m.clientMobile || "").trim(),
          memos: 0,
          billed: 0,
          received: 0,
          pending: 0,
          lastDate: String(m.memoDate || "")
        };
      }
      map[key].memos += 1;
      map[key].billed += net;
      map[key].received += received;
      map[key].pending += pending;
      if (m.clientGstin) map[key].gstin = String(m.clientGstin).trim();
      if (m.location) map[key].location = String(m.location).trim();
      if (m.clientMobile) map[key].mobile = String(m.clientMobile).trim();
      if (m.memoDate) map[key].lastDate = String(m.memoDate);
    });
    return Object.values(map).sort(function (a, b) {
      return b.pending - a.pending || b.billed - a.billed;
    });
  }

  function refreshClientDatalist() {
    var dl = $("clientDatalist");
    if (!dl) return;
    var list = buildCustomerSummary();
    dl.innerHTML = list.map(function (c) {
      var meta = [c.location, c.mobile, c.gstin].filter(Boolean).join(" • ");
      return '<option value="' + st.esc(c.clientName) + '">' + st.esc(meta) + '</option>';
    }).join("");
  }

  function autoFillClientDetails(clientName) {
    var q = String(clientName || "").trim().toUpperCase();
    if (!q) return;
    var list = buildCustomerSummary();
    var match = list.find(function (c) { return c.key === q; });
    if (match) {
      if (match.location && !$("location").value.trim()) $("location").value = match.location;
      if (match.mobile && !$("clientMobile").value.trim()) $("clientMobile").value = match.mobile;
      if (match.gstin && $("clientGstin") && !$("clientGstin").value.trim()) $("clientGstin").value = match.gstin;
    }
  }

  function renderCRMWorkspace() {
    var tbody = $("crmTbody");
    if (!tbody) return;
    var q = ($("crmSearchInput") ? $("crmSearchInput").value : "").trim().toLowerCase();
    var onlyPending = $("crmPendingOnly") ? $("crmPendingOnly").checked : false;

    var list = buildCustomerSummary().filter(function (c) {
      if (onlyPending && c.pending <= 0) return false;
      if (!q) return true;
      return c.clientName.toLowerCase().indexOf(q) !== -1 ||
        c.location.toLowerCase().indexOf(q) !== -1 ||
        c.mobile.toLowerCase().indexOf(q) !== -1 ||
        c.gstin.toLowerCase().indexOf(q) !== -1;
    });

    var totalPending = list.reduce(function (s, c) { return s + c.pending; }, 0);
    var totalBilled = list.reduce(function (s, c) { return s + c.billed; }, 0);
    var totalReceived = list.reduce(function (s, c) { return s + c.received; }, 0);

    if ($("crmKpiStrip")) {
      $("crmKpiStrip").innerHTML =
        '<div class="kpi-box"><div class="kpi-lbl">Total Parties</div><div class="kpi-num">' + list.length + '</div><div class="kpi-sub">Active B2B / Retail Clients</div></div>' +
        '<div class="kpi-box gold"><div class="kpi-lbl">Total Party Billing</div><div class="kpi-num">₹' + st.money(totalBilled) + '</div><div class="kpi-sub">Across All Saved Memos</div></div>' +
        '<div class="kpi-box green"><div class="kpi-lbl">Total Collected</div><div class="kpi-num" style="color:#15803d">₹' + st.money(totalReceived) + '</div><div class="kpi-sub">Paid + Partial Received</div></div>' +
        '<div class="kpi-box red"><div class="kpi-lbl">Total Pending Udhaar</div><div class="kpi-num" style="color:#b91c1c">₹' + st.money(totalPending) + '</div><div class="kpi-sub">1-Click WhatsApp Reminder</div></div>';
    }

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:#64748b">No party records found.</td></tr>';
      return;
    }

    var upiId = st.data.settings.upiId || window.APP_CONFIG.DEFAULT_PROFILE.upiId;
    var payee = st.data.settings.upiPayee || window.APP_CONFIG.DEFAULT_PROFILE.upiPayee;

    tbody.innerHTML = list.map(function (c) {
      var digits = c.mobile.replace(/\D/g, "");
      var waNum = digits.length === 10 ? "91" + digits : (digits.length > 10 ? digits : "");
      var upiLink = "upi://pay?pa=" + encodeURIComponent(upiId) +
        "&pn=" + encodeURIComponent(payee) +
        "&am=" + c.pending.toFixed(2) + "&cu=INR";
      var msg = "*Bastawala Bearing Stores*\nNamaste *" + c.clientName + "*,\nAapka pending balance *₹" + st.money(c.pending) + "* due hai.\nUPI ID: *" + upiId + "*\nPay Link: " + upiLink;
      var waHref = waNum
        ? "https://wa.me/" + waNum + "?text=" + encodeURIComponent(msg)
        : "https://wa.me/?text=" + encodeURIComponent(msg);

      return '<tr>' +
        '<td><strong>' + st.esc(c.clientName) + '</strong>' + (c.gstin ? '<div style="font-size:10.5px;color:#64748b">GSTIN: ' + st.esc(c.gstin) + '</div>' : '') + '</td>' +
        '<td>' + st.esc(c.location || "—") + '</td>' +
        '<td>' + st.esc(c.mobile || "—") + '</td>' +
        '<td>' + c.memos + '</td>' +
        '<td style="font-weight:700">₹' + st.money(c.billed) + '</td>' +
        '<td style="font-weight:800;color:' + (c.pending > 0 ? '#b91c1c' : '#15803d') + '">₹' + st.money(c.pending) + '</td>' +
        '<td style="text-align:right">' +
          '<div class="tbl-btn-group" style="justify-content:flex-end">' +
            (c.pending > 0 ? '<a class="tbl-btn wa" href="' + waHref + '" target="_blank" rel="noopener" style="text-decoration:none">📲 Remind</a>' : '') +
            '<button type="button" class="tbl-btn edit new-memo-party-btn" data-name="' + st.esc(c.clientName) + '" data-loc="' + st.esc(c.location) + '" data-mob="' + st.esc(c.mobile) + '" data-gst="' + st.esc(c.gstin) + '">+ Memo</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join("");

    tbody.querySelectorAll(".new-memo-party-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (window.MemoFeature) {
          window.MemoFeature.startNewMemoForClient(btn.dataset.name, btn.dataset.loc, btn.dataset.mob, btn.dataset.gst);
        }
      });
    });
  }

  function init() {
    if ($("crmSearchInput")) $("crmSearchInput").addEventListener("input", renderCRMWorkspace);
    if ($("crmPendingOnly")) $("crmPendingOnly").addEventListener("change", renderCRMWorkspace);
  }

  return {
    init: init,
    refreshClientDatalist: refreshClientDatalist,
    autoFillClientDetails: autoFillClientDetails,
    renderCRMWorkspace: renderCRMWorkspace
  };
})();
