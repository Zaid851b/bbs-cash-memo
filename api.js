window.StudioAPI = (function () {
  function getPin() {
    try { return localStorage.getItem(window.APP_CONFIG.STORAGE_KEYS.PIN) || ""; }
    catch (e) { return ""; }
  }

  function setPin(pin) {
    try {
      if (pin) localStorage.setItem(window.APP_CONFIG.STORAGE_KEYS.PIN, String(pin).trim());
      else localStorage.removeItem(window.APP_CONFIG.STORAGE_KEYS.PIN);
    } catch (e) {}
  }

  function hasUrl() {
    var url = (window.APP_CONFIG.APPS_SCRIPT_URL || "").trim();
    return url.indexOf("https://script.google.com/") === 0;
  }

  function call(payload, onUnauthorized) {
    if (!hasUrl()) return Promise.reject(new Error("Apps Script URL missing"));
    var pin = getPin();
    if (!pin) {
      if (onUnauthorized) onUnauthorized("Enter Secret PIN to connect.");
      return Promise.reject(new Error("PIN required"));
    }

    var body = Object.assign({}, payload, { pin: pin });
    return fetch(window.APP_CONFIG.APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data && data.unauthorized) {
          setPin("");
          if (onUnauthorized) onUnauthorized("Incorrect PIN. Please try again.");
          throw new Error("Unauthorized PIN");
        }
        return data;
      });
  }

  return { getPin: getPin, setPin: setPin, hasUrl: hasUrl, call: call };
})();
