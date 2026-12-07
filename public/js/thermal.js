/* Procesador de impresión para impresoras térmicas (58mm / 80mm con tramado) y tarjetas Polaroid */
(function (global) {
  "use strict";

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () { resolve(img); };
      img.onerror = function (err) { reject(err); };
      img.src = src;
    });
  }

  // Convierte una imagen en blanco y negro puro optimizado para papel térmico
  // mode: "atkinson" (súper nítido en piedra y texto), "floyd" (clásico), "threshold" (alto contraste puro)
  function applyThermalDither(ctx, w, h, mode, contrastBoost, brightnessShift) {
    var imgData = ctx.getImageData(0, 0, w, h);
    var d = imgData.data;
    var gray = new Float32Array(w * h);

    var contrast = typeof contrastBoost === "number" ? contrastBoost : 1.32;
    var brightness = typeof brightnessShift === "number" ? brightnessShift : 10;

    for (var i = 0; i < w * h; i++) {
      var idx = i * 4;
      var lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      lum = (lum - 128) * contrast + 128 + brightness;
      gray[i] = Math.max(0, Math.min(255, lum));
    }

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var pos = y * w + x;
        var oldVal = gray[pos];
        var newVal = oldVal < 128 ? 0 : 255;
        gray[pos] = newVal;
        var err = oldVal - newVal;

        if (mode === "atkinson") {
          var e = err / 8;
          if (x + 1 < w) gray[pos + 1] += e;
          if (x + 2 < w) gray[pos + 2] += e;
          if (y + 1 < h) {
            if (x > 0) gray[pos + w - 1] += e;
            gray[pos + w] += e;
            if (x + 1 < w) gray[pos + w + 1] += e;
          }
          if (y + 2 < h) gray[pos + w * 2] += e;
        } else if (mode === "floyd") {
          if (x + 1 < w) gray[pos + 1] += (err * 7) / 16;
          if (y + 1 < h) {
            if (x > 0) gray[pos + w - 1] += (err * 3) / 16;
            gray[pos + w] += (err * 5) / 16;
            if (x + 1 < w) gray[pos + w + 1] += err / 16;
          }
        }
      }
    }

    for (var j = 0; j < w * h; j++) {
      var v = gray[j] < 128 ? 0 : 255;
      var o = j * 4;
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v;
      d[o + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // Genera un lienzo listo para imprimir en ticket térmico (58mm = 384px, 80mm = 576px)
  async function renderThermalTicket(tombstone, opts) {
    opts = opts || {};
    var widthPx = opts.paperWidth === "80mm" ? 576 : 384;
    var showHeader = opts.showHeader !== false;
    var showCutLine = opts.showCutLine !== false;
    var ditherMode = opts.ditherMode || "atkinson";
    var contrast = opts.contrast !== undefined ? opts.contrast : 1.32;
    var brightness = opts.brightness !== undefined ? opts.brightness : 12;
    var partyTitle = opts.partyTitle || "EL CEMENTERIO DE LA FIESTA";
    var partyDate = opts.partyDate || "";

    var img = await loadImage(tombstone.imageUrl);
    var padX = Math.round(widthPx * 0.04);
    var imgW = widthPx - padX * 2;
    var imgH = Math.round((imgW * img.height) / img.width);

    var headerH = showHeader ? Math.round(widthPx * 0.22) : 16;
    var footerH = showCutLine ? Math.round(widthPx * 0.22) : 26;
    var totalH = headerH + imgH + footerH;

    var canvas = document.createElement("canvas");
    canvas.width = widthPx;
    canvas.height = totalH;
    var ctx = canvas.getContext("2d");

    // Crisp pure white thermal paper
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, widthPx, totalH);

    // Draw tombstone image first and dither ONLY the tombstone area so ticket text stays razor crisp
    var imgCanvas = document.createElement("canvas");
    imgCanvas.width = imgW;
    imgCanvas.height = imgH;
    var ictx = imgCanvas.getContext("2d");
    ictx.fillStyle = "#ffffff";
    ictx.fillRect(0, 0, imgW, imgH);
    ictx.drawImage(img, 0, 0, imgW, imgH);
    applyThermalDither(ictx, imgW, imgH, ditherMode, contrast, brightness);
    ctx.drawImage(imgCanvas, padX, headerH);

    ctx.fillStyle = "#000000";
    ctx.strokeStyle = "#000000";
    ctx.textAlign = "center";

    if (showHeader) {
      var titleFontSize = widthPx === 576 ? 22 : 15;
      ctx.font = "bold " + titleFontSize + "px Georgia, serif";
      ctx.fillText(partyTitle.toUpperCase(), widthPx / 2, Math.round(headerH * 0.42), widthPx - 24);

      ctx.font = (widthPx === 576 ? 15 : 11) + "px 'Courier New', monospace";
      var meta = "CERTIFICADO DE LÁPIDA #" + String(tombstone.number || 1).padStart(3, "0");
      if (partyDate) meta += " · " + partyDate;
      ctx.fillText(meta, widthPx / 2, Math.round(headerH * 0.72), widthPx - 24);

      // Decorative double rule
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, headerH - 12);
      ctx.lineTo(widthPx - padX, headerH - 12);
      ctx.stroke();
    }

    // Footer metadata + cut line
    var footTop = headerH + imgH + 18;
    ctx.font = "bold " + (widthPx === 576 ? 20 : 14) + "px Georgia, serif";
    var nameLabel = (tombstone.design && tombstone.design.name) || tombstone.author || "Sin nombre";
    ctx.fillText(nameLabel, widthPx / 2, footTop + 12, widthPx - 28);

    if (showCutLine) {
      var lineY = totalH - 22;
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, lineY);
      ctx.lineTo(widthPx - padX, lineY);
      ctx.stroke();
      ctx.restore();

      ctx.font = (widthPx === 576 ? 14 : 11) + "px 'Courier New', monospace";
      ctx.fillText("✂  RECORTAR AQUÍ  ✂", widthPx / 2, totalH - 5);
    }

    return canvas;
  }

  // Genera una tarjeta estilo Polaroid / Instax de alta resolución (900x1140)
  async function renderPolaroidCard(tombstone, opts) {
    opts = opts || {};
    var partyTitle = opts.partyTitle || "El Cementerio de la Fiesta";
    var partyDate = opts.partyDate || "";
    var img = await loadImage(tombstone.imageUrl);

    var cw = 900;
    var ch = 1140;
    var pad = 54;
    var photoW = cw - pad * 2;
    var photoH = 875;

    var canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    var ctx = canvas.getContext("2d");

    // Warm archival Polaroid paper frame
    ctx.fillStyle = "#faf8f4";
    ctx.fillRect(0, 0, cw, ch);

    // Subtle paper border for cutting guides
    ctx.strokeStyle = "#dfd9ce";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, cw - 4, ch - 4);

    // Dark recessed photo window
    ctx.fillStyle = "#16181d";
    ctx.fillRect(pad, pad, photoW, photoH);

    // Fit tombstone nicely inside photo window
    var scale = Math.min(photoW / img.width, photoH / img.height);
    var dw = img.width * scale;
    var dh = img.height * scale;
    ctx.drawImage(img, pad + (photoW - dw) / 2, pad + (photoH - dh) / 2, dw, dh);

    // Subtle inner frame edge
    ctx.strokeStyle = "rgba(0,0,0,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, photoW, photoH);

    // Polaroid bottom chin caption
    var nameLabel = (tombstone.design && tombstone.design.name) || tombstone.author || "Anónimo";
    ctx.fillStyle = "#262320";
    ctx.textAlign = "center";
    ctx.font = "italic 600 44px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText(nameLabel, cw / 2, pad + photoH + 88, cw - 120);

    ctx.fillStyle = "#7a7165";
    ctx.font = "500 22px 'Cinzel', Georgia, serif";
    var sub = partyTitle + (partyDate ? " · " + partyDate : "") + "  ·  #" + String(tombstone.number || 1).padStart(2, "0");
    ctx.fillText(sub.toUpperCase(), cw / 2, pad + photoH + 144, cw - 120);

    return canvas;
  }

  global.PrintProcessor = {
    renderThermalTicket: renderThermalTicket,
    renderPolaroidCard: renderPolaroidCard,
    applyThermalDither: applyThermalDither
  };
})(window);
