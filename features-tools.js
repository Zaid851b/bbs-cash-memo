window.ToolsFeature = (function () {
  var st = window.StudioState;
  var $ = function (id) { return document.getElementById(id); };

  function calcBearingWeight() {
    var d = Math.max(0, Number($("calcIdInput").value) || 0);
    var D = Math.max(0, Number($("calcOdInput").value) || 0);
    var B = Math.max(0, Number($("calcWidthInput").value) || 0);
    var qty = Math.max(1, Number($("calcQtyInput").value) || 1);
    var fillFactor = Number($("calcTypeSelect").value) || 0.42;

    if (!d || !D || !B || D <= d) {
      $("calcWeightResult").innerHTML = "Enter valid Inner Bore (d), Outer Diameter (D > d), and Width (B) in mm.";
      return;
    }

    var ringVol = (Math.PI / 4) * ((D * D) - (d * d)) * B;
    var unitKg = ringVol * fillFactor * 0.00000785;
    var totalKg = unitKg * qty;

    $("calcWeightResult").innerHTML =
      "<strong>Estimated Unit Weight:</strong> " + unitKg.toFixed(2) + " kg &nbsp;|&nbsp; " +
      "<strong>Total (" + qty + " pcs):</strong> " + totalKg.toFixed(2) + " kg";
  }

  function renderAuditLogs() {
    var box = $("auditLogList");
    if (!box) return;
    var logs = st.data.logs || [];
    if (!logs.length) {
      box.innerHTML = '<div class="saved-empty">No activity logs recorded yet.</div>';
      return;
    }
    box.innerHTML = logs.slice(0, 40).map(function (l) {
      var timeStr = String(l.timestamp || "").replace("T", " ").slice(0, 19);
      return '<div class="top-item-row" style="cursor:default">' +
        '<div><span class="badge-pill" style="margin-right:6px">' + st.esc(l.action) + '</span><span>' + st.esc(l.details) + '</span></div>' +
        '<span style="font-size:11px;color:#64748b;white-space:nowrap">' + st.esc(timeStr) + '</span>' +
      '</div>';
    }).join("");
  }

  function loadSettingsIntoForm() {
    var s = st.data.settings || {};
    // Cash Memo / Standard Header
    if ($("setCompanyName")) $("setCompanyName").value = s.companyName || "";
    if ($("setCompanySub")) $("setCompanySub").value = s.companySub || "";
    if ($("setCompanyPhone")) $("setCompanyPhone").value = s.companyPhone || "";
    if ($("setUpiId")) $("setUpiId").value = s.upiId || "";
    if ($("setUpiPayee")) $("setUpiPayee").value = s.upiPayee || "";
    if ($("setFooterNote")) $("setFooterNote").value = s.footerNote || "";

    // Separate GST Tax Invoice Header
    if ($("setGstCompanyName")) $("setGstCompanyName").value = s.gstCompanyName || s.companyName || "";
    if ($("setGstCompanySub")) $("setGstCompanySub").value = s.gstCompanySub || s.companySub || "";
    if ($("setGstCompanyAddress")) $("setGstCompanyAddress").value = s.gstCompanyAddress || "";
    if ($("setGstCompanyPhone")) $("setGstCompanyPhone").value = s.gstCompanyPhone || s.companyPhone || "";
    if ($("setGstCompanyGstin")) $("setGstCompanyGstin").value = s.gstCompanyGstin || "";
    if ($("setGstStateCode")) $("setGstStateCode").value = s.gstStateCode || "24-Gujarat";
    if ($("setGstBankDetails")) $("setGstBankDetails").value = s.gstBankDetails || "";
    if ($("setGstUpiId")) $("setGstUpiId").value = s.gstUpiId || s.upiId || "";
    if ($("setGstUpiPayee")) $("setGstUpiPayee").value = s.gstUpiPayee || s.upiPayee || "";
    if ($("setGstFooterNote")) $("setGstFooterNote").value = s.gstFooterNote || "Subject to Bhavnagar Jurisdiction • E. & O.E.";
  }

  function saveAllHeaderProfiles(msgText) {
    st.data.settings = Object.assign({}, st.data.settings, {
      // Cash Memo / Estimate / Challan Header
      companyName: ($("setCompanyName").value || "BASTAWALA BEARING STORES").trim(),
      companySub: ($("setCompanySub").value || "").trim(),
      companyPhone: ($("setCompanyPhone").value || "").trim(),
      upiId: ($("setUpiId").value || "bastawala@kotakbank").trim(),
      upiPayee: ($("setUpiPayee").value || "MOHAMMAD ZAID BASTAWALA").trim(),
      footerNote: ($("setFooterNote").value || "Thank you for your business!").trim(),

      // GST Tax Invoice Header
      gstCompanyName: ($("setGstCompanyName").value || $("setCompanyName").value || "BASTAWALA BEARING STORES").trim(),
      gstCompanySub: ($("setGstCompanySub").value || "").trim(),
      gstCompanyAddress: ($("setGstCompanyAddress").value || "").trim(),
      gstCompanyPhone: ($("setGstCompanyPhone").value || "").trim(),
      gstCompanyGstin: ($("setGstCompanyGstin").value || "").trim().toUpperCase(),
      gstStateCode: ($("setGstStateCode").value || "24-Gujarat").trim(),
      gstBankDetails: ($("setGstBankDetails").value || "").trim(),
      gstUpiId: ($("setGstUpiId").value || $("setUpiId").value || "bastawala@kotakbank").trim(),
      gstUpiPayee: ($("setGstUpiPayee").value || $("setUpiPayee").value || "MOHAMMAD ZAID BASTAWALA").trim(),
      gstFooterNote: ($("setGstFooterNote").value || "Subject to Bhavnagar Jurisdiction • E. & O.E.").trim()
    });

    st.logActivity("SETTINGS_SAVE", "Saved Cash Memo & GST Header Profiles");
    st.persistLocal();
    if (window.MemoFeature) window.MemoFeature.renderAllPages(false);
    if (window.StudioAPI.hasUrl() && window.StudioAPI.getPin()) {
      window.StudioAPI.call({ action: "saveSettings", settings: st.data.settings }).catch(function () {});
    }
    alert(msgText || "✅ Both Cash Memo & GST Headers saved and synced!");
  }

  function init() {
    loadSettingsIntoForm();

    ["calcIdInput", "calcOdInput", "calcWidthInput", "calcQtyInput", "calcTypeSelect"].forEach(function (id) {
      if ($(id)) $(id).addEventListener("input", calcBearingWeight);
    });

    if ($("saveMemoHeaderBtn")) {
      $("saveMemoHeaderBtn").addEventListener("click", function () {
        saveAllHeaderProfiles("✅ Cash Memo Header saved & synced!");
      });
    }
    if ($("saveGstHeaderBtn")) {
      $("saveGstHeaderBtn").addEventListener("click", function () {
        saveAllHeaderProfiles("✅ GST Tax Invoice Header saved & synced!");
      });
    }
    if ($("copyMemoToGstBtn")) {
      $("copyMemoToGstBtn").addEventListener("click", function () {
        $("setGstCompanyName").value = $("setCompanyName").value;
        $("setGstCompanySub").value = $("setCompanySub").value;
        $("setGstCompanyPhone").value = $("setCompanyPhone").value;
        $("setGstUpiId").value = $("setUpiId").value;
        $("setGstUpiPayee").value = $("setUpiPayee").value;
      });
    }
  }

  return { init: init, renderAuditLogs: renderAuditLogs, loadSettingsIntoForm: loadSettingsIntoForm };
})();
