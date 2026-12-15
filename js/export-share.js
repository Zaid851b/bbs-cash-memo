window.ExportShareFeature = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var customQrData = "";
  var savedSignatureData = "";

  function getCustomQr() { return customQrData; }
  function getSignature() { return savedSignatureData; }

  function buildUpiQrDataUrl(memoNo, lockAmount, overrideVal, payableTotal, isGstMode) {
    if (customQrData) return customQrData;
    if (typeof window.qrcode !== "function") return "";

    var s = window.StudioState.data.settings || window.APP_CONFIG.DEFAULT_PROFILE;
    var activeUpi = isGstMode ? (s.gstUpiId || s.upiId || "bastawala@kotakbank") : (s.upiId || "bastawala@kotakbank");
    var activePayee = isGstMode ? (s.gstUpiPayee || s.upiPayee || "MOHAMMAD ZAID BASTAWALA") : (s.upiPayee || "MOHAMMAD ZAID BASTAWALA");
    var cleanNo = (String(memoNo || "MEMO").trim()).replace(/[^a-zA-Z0-9-]/g, "");
    var parts = [
      "pa=" + activeUpi,
      "pn=" + encodeURIComponent(activePayee),
      "tn=" + encodeURIComponent(cleanNo),
      "cu=INR"
    ];
    if (lockAmount) {
      var amount = overrideVal === "" ? payableTotal : Number(overrideVal);
      if (!Number.isFinite(amount) || amount < 0) amount = payableTotal;
      parts.push("am=" + amount.toFixed(2));
    }

    var qr = window.qrcode(0, "L");
    qr.addData("upi://pay?" + parts.join("&"));
    qr.make();

    var count = qr.getModuleCount();
    var scale = 12;
    var size = count * scale;
    var cvs = document.createElement("canvas");
    cvs.width = size;
    cvs.height = size;
    var ctx = cvs.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#081b33";
    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count; c++) {
        if (qr.isDark(r, c)) ctx.fillRect(c * scale, r * scale, scale, scale);
      }
    }
    return cvs.toDataURL("image/png");
  }

  function compressImageDataUrl(dataUrl, maxW, maxH, removePaperBg) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var ratio = Math.min(1, maxW / img.width, maxH / img.height);
          var w = Math.round(img.width * ratio);
          var h = Math.round(img.height * ratio);
          var cvs = document.createElement("canvas");
          cvs.width = w;
          cvs.height = h;
          var ctx = cvs.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);

          if (removePaperBg) {
            var imgData = ctx.getImageData(0, 0, w, h);
            var d = imgData.data;
            var bgSamples = [];
            for (var x = 0; x < w; x++) {
              for (var by = 0; by < 2; by++) {
                var py = by === 0 ? 0 : h - 1;
                var idx = (py * w + x) * 4;
                if (d[idx + 3] > 200) bgSamples.push((d[idx] + d[idx + 1] + d[idx + 2]) / 3);
              }
            }
            bgSamples.sort(function (a, b) { return a - b; });
            var paperLum = bgSamples.length ? bgSamples[Math.floor(bgSamples.length * 0.7)] : 240;
            var cutoff = Math.max(150, paperLum - 28);
            var solidInk = Math.max(85, cutoff - 65);

            for (var p = 0; p < d.length; p += 4) {
              var a = d[p + 3];
              if (a === 0) continue;
              var lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
              if (lum >= cutoff) {
                d[p + 3] = 0;
              } else {
                var alphaFactor = lum <= solidInk ? 1 : (cutoff - lum) / (cutoff - solidInk);
                d[p] = 10; d[p + 1] = 28; d[p + 2] = 62;
                d[p + 3] = Math.round(a * Math.min(1, alphaFactor * 1.35));
              }
            }
            ctx.putImageData(imgData, 0, 0);
          }
          resolve(cvs.toDataURL("image/png"));
        } catch (err) {
          resolve(dataUrl);
        }
      };
      img.onerror = function () { resolve(dataUrl); };
      img.src = dataUrl;
    });
  }

  function renderSheetsToFiles(onBeforeRender, onAfterRender) {
    if (onBeforeRender) onBeforeRender();
    if (typeof window.html2canvas !== "function") {
      return Promise.reject(new Error("Image export library is still loading. Try again in 2 seconds."));
    }
    var sheets = Array.prototype.slice.call(document.querySelectorAll(".invoice-sheet"));
    var readyPromise = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    var cleanNo = ($("memoNo").value || "memo").replace(/[^a-z0-9-_]/gi, "_");

    return readyPromise.then(function () {
      var files = [];
      var chain = Promise.resolve();
      sheets.forEach(function (sheet, i) {
        chain = chain.then(function () {
          var prevTransform = sheet.style.transform;
          sheet.style.transform = "none";
          var w = sheet.offsetWidth || 794;
          var h = sheet.offsetHeight || 1058;
          return new Promise(function (resolve) {
            requestAnimationFrame(function () { requestAnimationFrame(resolve); });
          }).then(function () {
            return window.html2canvas(sheet, {
              scale: 3, backgroundColor: "#ffffff", useCORS: true, allowTaint: false, logging: false,
              width: w, height: h, windowWidth: w, windowHeight: h, scrollX: 0, scrollY: 0
            });
          }).then(function (canvas) {
            sheet.style.transform = prevTransform;
            var fileName = sheets.length > 1 ? "Bastawala_" + cleanNo + "_Page_" + (i + 1) + ".png" : "Bastawala_" + cleanNo + ".png";
            return new Promise(function (res) {
              canvas.toBlob(function (blob) {
                files.push({
                  file: new File([blob], fileName, { type: "image/png" }),
                  dataUrl: canvas.toDataURL("image/png"),
                  fileName: fileName
                });
                res();
              }, "image/png");
            });
          });
        });
      });
      return chain.then(function () {
        if (onAfterRender) onAfterRender();
        return files;
      });
    });
  }

  function init(onRerenderNeeded, onFlushSave) {
    var keys = window.APP_CONFIG.STORAGE_KEYS;
    try {
      var savedQr = localStorage.getItem(keys.CUSTOM_QR);
      if (savedQr) { customQrData = savedQr; $("clearQrBtn").hidden = false; }
      var savedSig = localStorage.getItem(keys.SIGNATURE);
      if (savedSig) { savedSignatureData = savedSig; $("clearSigBtn").hidden = false; }
    } catch (e) {}

    $("qrUpload").addEventListener("change", function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        compressImageDataUrl(reader.result, 360, 360, false).then(function (opt) {
          customQrData = opt;
          try { localStorage.setItem(keys.CUSTOM_QR, opt); } catch (err) {}
          $("clearQrBtn").hidden = false;
          if (onRerenderNeeded) onRerenderNeeded();
        });
      };
      reader.readAsDataURL(f);
    });

    $("clearQrBtn").addEventListener("click", function () {
      try { localStorage.removeItem(keys.CUSTOM_QR); } catch (e) {}
      customQrData = ""; $("qrUpload").value = ""; $("clearQrBtn").hidden = true;
      if (onRerenderNeeded) onRerenderNeeded();
    });

    $("signatureUpload").addEventListener("change", function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        compressImageDataUrl(reader.result, 520, 210, true).then(function (opt) {
          savedSignatureData = opt;
          try { localStorage.setItem(keys.SIGNATURE, opt); } catch (err) {}
          $("clearSigBtn").hidden = false;
          if (onRerenderNeeded) onRerenderNeeded();
        });
      };
      reader.readAsDataURL(f);
    });

    $("clearSigBtn").addEventListener("click", function () {
      try { localStorage.removeItem(keys.SIGNATURE); } catch (e) {}
      savedSignatureData = ""; $("signatureUpload").value = ""; $("clearSigBtn").hidden = true;
      if (onRerenderNeeded) onRerenderNeeded();
    });

    $("printBtn").addEventListener("click", function () {
      if (onFlushSave) onFlushSave();
      window.print();
    });

    $("downloadBtn").addEventListener("click", function () {
      var btn = $("downloadBtn");
      var oldText = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Preparing PNG…";
      renderSheetsToFiles(onFlushSave, onRerenderNeeded).then(function (rendered) {
        rendered.forEach(function (item, idx) {
          setTimeout(function () {
            var a = document.createElement("a");
            a.download = item.fileName;
            a.href = item.dataUrl;
            a.click();
          }, idx * 250);
        });
      }).catch(function (err) {
        alert(err.message || "Unable to export PNG.");
      }).finally(function () {
        btn.disabled = false;
        btn.textContent = oldText;
      });
    });

    $("shareWhatsappBtn").addEventListener("click", function () {
      var btn = $("shareWhatsappBtn");
      var oldHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = "Preparing for WhatsApp…";
      renderSheetsToFiles(onFlushSave, onRerenderNeeded).then(function (rendered) {
        var rawFiles = rendered.map(function (x) { return x.file; });
        var memoNo = $("memoNo").value.trim() || "";
        var docType = $("docTypeSelect").value || "CASH MEMO";
        var digits = $("clientMobile").value.replace(/\D/g, "");
        var waNumber = digits.length === 10 ? "91" + digits : (digits.length > 10 ? digits : "");
        var shareText = "*Bastawala Bearing Stores*\n" + docType + " No: *" + memoNo + "*\nThank you for your business!";

        if (navigator.canShare && navigator.canShare({ files: rawFiles })) {
          return navigator.share({ files: rawFiles, title: docType + " " + memoNo, text: shareText });
        } else {
          rendered.forEach(function (item) {
            var a = document.createElement("a");
            a.download = item.fileName;
            a.href = item.dataUrl;
            a.click();
          });
          var waUrl = waNumber ? "https://wa.me/" + waNumber + "?text=" + encodeURIComponent(shareText) : "https://wa.me/?text=" + encodeURIComponent(shareText);
          window.open(waUrl, "_blank", "noopener,noreferrer");
        }
      }).catch(function (err) {
        if (err && err.name !== "AbortError") alert(err.message || "Unable to share.");
      }).finally(function () {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
      });
    });
  }

  return {
    init: init,
    getCustomQr: getCustomQr,
    getSignature: getSignature,
    buildUpiQrDataUrl: buildUpiQrDataUrl
  };
})();
