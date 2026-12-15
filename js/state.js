window.StudioState = (function () {
  var keys = window.APP_CONFIG.STORAGE_KEYS;

  var state = {
    memos: {},
    catalog: {},
    customers: [],
    expenses: [],
    logs: [],
    settings: Object.assign({}, window.APP_CONFIG.DEFAULT_PROFILE),
    sheetConnected: false,
    isSyncing: false,
    pendingSync: false,
    activeSavedKey: "",
    hasUnsavedChanges: false
  };

  function loadFromLocal() {
    try {
      var rawM = localStorage.getItem(keys.MEMOS);
      if (rawM) {
        var parsedM = JSON.parse(rawM);
        state.memos = (parsedM && parsedM.memos) ? parsedM.memos : (parsedM || {});
      }
      var rawC = localStorage.getItem(keys.CATALOG);
      if (rawC) state.catalog = JSON.parse(rawC) || {};
      var rawCust = localStorage.getItem(keys.CUSTOMERS);
      if (rawCust) state.customers = JSON.parse(rawCust) || [];
      var rawExp = localStorage.getItem(keys.EXPENSES);
      if (rawExp) state.expenses = JSON.parse(rawExp) || [];
      var rawLogs = localStorage.getItem(keys.LOGS);
      if (rawLogs) state.logs = JSON.parse(rawLogs) || [];

      var rawSet = localStorage.getItem(keys.SETTINGS) || localStorage.getItem("bastawalaStudioSettings_v3");
      if (rawSet) {
        var parsedSet = JSON.parse(rawSet);
        state.settings = Object.assign({}, window.APP_CONFIG.DEFAULT_PROFILE, parsedSet);
        if (parsedSet.companyGstin && !parsedSet.gstCompanyGstin) {
          state.settings.gstCompanyGstin = parsedSet.companyGstin;
        }
      }
    } catch (e) {}
  }

  function persistLocal() {
    try {
      localStorage.setItem(keys.MEMOS, JSON.stringify(state.memos));
      localStorage.setItem(keys.CATALOG, JSON.stringify(state.catalog));
      localStorage.setItem(keys.CUSTOMERS, JSON.stringify(state.customers));
      localStorage.setItem(keys.EXPENSES, JSON.stringify(state.expenses));
      localStorage.setItem(keys.LOGS, JSON.stringify(state.logs.slice(0, 120)));
      localStorage.setItem(keys.SETTINGS, JSON.stringify(state.settings));
    } catch (e) {}
  }

  function logActivity(action, details) {
    state.logs.unshift({
      timestamp: new Date().toISOString(),
      action: action,
      details: details
    });
    if (state.logs.length > 120) state.logs.length = 120;
    persistLocal();
  }

  function mergeRemoteData(res) {
    if (!res || typeof res !== "object") return;
    if (res.memos && typeof res.memos === "object") {
      Object.keys(res.memos).forEach(function (k) {
        var v = res.memos[k];
        if (v && typeof v === "object") {
          var loc = state.memos[k];
          if (!loc || String(v.updatedAt || "") >= String(loc.updatedAt || "")) {
            state.memos[k] = v;
          }
        }
      });
    }
    if (res.catalog && typeof res.catalog === "object") {
      state.catalog = Object.assign({}, state.catalog, res.catalog);
    }
    if (Array.isArray(res.customers)) state.customers = res.customers;
    if (Array.isArray(res.expenses)) state.expenses = res.expenses;
    if (Array.isArray(res.logs) && res.logs.length) state.logs = res.logs;
    if (res.settings && typeof res.settings === "object") {
      state.settings = Object.assign({}, state.settings, res.settings);
    }
    persistLocal();
  }

  function money(n) {
    return Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function today() {
    var d = new Date();
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return String(d.getDate()).padStart(2, "0") + " " + months[d.getMonth()] + " " + d.getFullYear();
  }

  return {
    data: state,
    loadFromLocal: loadFromLocal,
    persistLocal: persistLocal,
    logActivity: logActivity,
    mergeRemoteData: mergeRemoteData,
    money: money,
    esc: esc,
    today: today
  };
})();
