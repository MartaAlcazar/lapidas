/* Motor realista de renderizado de lápidas en piedra (Canvas 2D) */
(function (global) {
  "use strict";

  var W = 900;
  var H = 1260;

  var textureCache = {};

  // PRNG determinista (Mulberry32) para que vetas, musgo y grietas nunca parpadeen al editar
  function createRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getStoneConfig(stoneId) {
    var list = global.LAPIDAS_PRESETS.stones;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === stoneId) return list[i];
    }
    return list[0];
  }

  function getFontConfig(fontId) {
    var list = global.LAPIDAS_PRESETS.fonts;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === fontId) return list[i];
    }
    return list[0];
  }

  // Genera y cachea una textura realista de piedra de 900x1260
  function getStoneTexture(stoneId) {
    if (textureCache[stoneId]) return textureCache[stoneId];

    var cfg = getStoneConfig(stoneId);
    var c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    var ctx = c.getContext("2d");
    var rng = createRng(stoneId.split("").reduce(function (acc, ch) { return acc * 31 + ch.charCodeAt(0); }, 1337));

    // Base stone gradient (subtle vertical lighting & natural weathering towards bottom)
    var baseGrad = ctx.createLinearGradient(0, 0, W * 0.35, H);
    baseGrad.addColorStop(0, cfg.edgeLight);
    baseGrad.addColorStop(0.18, cfg.base);
    baseGrad.addColorStop(0.82, cfg.base);
    baseGrad.addColorStop(1, cfg.edgeDark);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    // Cloud/mineral mottling patches
    for (var m = 0; m < 45; m++) {
      var mx = rng() * W;
      var my = rng() * H;
      var mr = 80 + rng() * 240;
      var mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
      var dark = rng() > 0.45;
      if (cfg.isDark) {
        mg.addColorStop(0, dark ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.05)");
      } else {
        mg.addColorStop(0, dark ? "rgba(70,62,52,0.08)" : "rgba(255,255,255,0.12)");
      }
      mg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = mg;
      ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }

    // Material-specific realistic mineral features
    if (stoneId === "carrara" || stoneId === "rose_marble") {
      // Flowing marble veins
      var veinColor = stoneId === "carrara" ? "rgba(112, 118, 124, " : "rgba(130, 96, 86, ";
      var lightVein = stoneId === "carrara" ? "rgba(255, 255, 255, " : "rgba(255, 240, 232, ";
      for (var v = 0; v < 20; v++) {
        var x = rng() * W * 1.2 - W * 0.1;
        var y = rng() * H * 0.35;
        var angle = 0.65 + rng() * 0.9;
        var alpha = 0.06 + rng() * 0.14;
        ctx.beginPath();
        ctx.moveTo(x, y);
        var steps = 28;
        for (var s = 0; s < steps; s++) {
          angle += (rng() - 0.5) * 0.52;
          x += Math.cos(angle) * 44;
          y += Math.sin(angle) * 48;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = veinColor + alpha.toFixed(3) + ")";
        ctx.lineWidth = 1.5 + rng() * 6.5;
        ctx.lineCap = "round";
        ctx.stroke();

        // Fine inner mineral fracture along major veins
        if (v % 3 === 0) {
          ctx.strokeStyle = lightVein + (alpha * 0.9).toFixed(3) + ")";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    } else if (stoneId === "granite_dark" || stoneId === "granite_grey") {
      // Crystalline granite mineral flecks
      var count = stoneId === "granite_dark" ? 13000 : 15000;
      for (var g = 0; g < count; g++) {
        var gx = rng() * W;
        var gy = rng() * H;
        var gs = 1 + rng() * 2.6;
        var r = rng();
        if (stoneId === "granite_dark") {
          if (r < 0.45) ctx.fillStyle = "rgba(10, 12, 16, 0.52)";
          else if (r < 0.80) ctx.fillStyle = "rgba(92, 99, 110, 0.34)";
          else ctx.fillStyle = "rgba(215, 222, 232, 0.28)";
        } else {
          if (r < 0.42) ctx.fillStyle = "rgba(38, 42, 46, 0.35)";
          else if (r < 0.78) ctx.fillStyle = "rgba(245, 247, 250, 0.36)";
          else ctx.fillStyle = "rgba(95, 100, 106, 0.3)";
        }
        ctx.fillRect(gx, gy, gs, gs);
      }
    } else if (stoneId === "slate") {
      // Layered horizontal metamorphic slate striations
      for (var sl = 0; sl < 95; sl++) {
        var sy = rng() * H;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        for (var sx = 40; sx <= W; sx += 40) {
          ctx.lineTo(sx, sy + (rng() - 0.5) * 7);
        }
        ctx.strokeStyle = rng() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.12)";
        ctx.lineWidth = 1 + rng() * 3.5;
        ctx.stroke();
      }
    } else if (stoneId === "limestone") {
      // Warm sedimentary pores & subtle strata
      for (var p = 0; p < 5500; p++) {
        var px = rng() * W;
        var py = rng() * H;
        var pw = 1 + rng() * 3.5;
        var ph = 1 + rng() * 1.8;
        ctx.fillStyle = rng() > 0.4 ? "rgba(92, 78, 56, 0.16)" : "rgba(255, 248, 232, 0.18)";
        ctx.fillRect(px, py, pw, ph);
      }
    }

    // Subtle stone micro-grain across all materials
    for (var n = 0; n < 4200; n++) {
      var nx = rng() * W;
      var ny = rng() * H;
      ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.07)";
      ctx.fillRect(nx, ny, 1.5, 1.5);
    }

    // Gentle bottom earth dampness vignette
    var damp = ctx.createLinearGradient(0, H * 0.72, 0, H);
    damp.addColorStop(0, "rgba(0,0,0,0)");
    damp.addColorStop(1, cfg.isDark ? "rgba(0,0,0,0.34)" : "rgba(58,50,38,0.22)");
    ctx.fillStyle = damp;
    ctx.fillRect(0, H * 0.72, W, H * 0.28);

    textureCache[stoneId] = c;
    return c;
  }

  // Define la silueta de cada lápida (escala sobre 900x1260). inset > 0 crea el marco interior.
  function traceShapePath(ctx, shape, inset) {
    var pad = inset || 0;
    var left = 115 + pad;
    var right = W - 115 - pad;
    var bottom = 1095 - pad;
    var cx = W / 2;
    var w = right - left;

    ctx.beginPath();
    if (shape === "arch") {
      var archY = 365 + pad * 0.45;
      var r = w / 2;
      ctx.moveTo(left, bottom);
      ctx.lineTo(left, archY);
      ctx.arc(cx, archY, r, Math.PI, 0, false);
      ctx.lineTo(right, bottom);
      ctx.closePath();
    } else if (shape === "gothic") {
      var shoulderY = 470 + pad * 0.35;
      var peakY = 92 + pad * 1.15;
      ctx.moveTo(left, bottom);
      ctx.lineTo(left, shoulderY);
      ctx.quadraticCurveTo(left + w * 0.03, peakY + 135, cx, peakY);
      ctx.quadraticCurveTo(right - w * 0.03, peakY + 135, right, shoulderY);
      ctx.lineTo(right, bottom);
      ctx.closePath();
    } else if (shape === "baroque") {
      var topY = 105 + pad * 1.1;
      var shY = 335 + pad * 0.5;
      var stepIn = 46;
      ctx.moveTo(left, bottom);
      ctx.lineTo(left, shY + 50);
      ctx.bezierCurveTo(left, shY - 20, left + stepIn * 1.3, shY + 15, left + stepIn + 38, shY - 58);
      ctx.bezierCurveTo(left + w * 0.22, topY + 35, cx - w * 0.14, topY, cx, topY);
      ctx.bezierCurveTo(cx + w * 0.14, topY, right - w * 0.22, topY + 35, right - stepIn - 38, shY - 58);
      ctx.bezierCurveTo(right - stepIn * 1.3, shY + 15, right, shY - 20, right, shY + 50);
      ctx.lineTo(right, bottom);
      ctx.closePath();
    } else if (shape === "pediment") {
      var eavesY = 265 + pad * 0.7;
      var apexY = 108 + pad * 1.05;
      var overhang = pad > 0 ? 0 : 22;
      ctx.moveTo(left, bottom);
      ctx.lineTo(left, eavesY + 26);
      ctx.lineTo(left - overhang, eavesY + 26);
      ctx.lineTo(left - overhang, eavesY);
      ctx.lineTo(cx, apexY);
      ctx.lineTo(right + overhang, eavesY);
      ctx.lineTo(right + overhang, eavesY + 26);
      ctx.lineTo(right, eavesY + 26);
      ctx.lineTo(right, bottom);
      ctx.closePath();
    } else if (shape === "cross") {
      if (pad > 0) {
        // Inner carved tablet panel below the stone cross crown
        var pTop = 315 + pad * 0.4;
        ctx.moveTo(left, bottom);
        ctx.lineTo(left, pTop + 40);
        ctx.quadraticCurveTo(left, pTop, left + 40, pTop);
        ctx.lineTo(right - 40, pTop);
        ctx.quadraticCurveTo(right, pTop, right, pTop + 40);
        ctx.lineTo(right, bottom);
        ctx.closePath();
      } else {
        var armHalf = 105;
        var shaftHalf = 42;
        var crossTop = 76;
        var armTop = 148;
        var armBot = 224;
        var neckY = 296;
        ctx.moveTo(left, bottom);
        ctx.lineTo(left, neckY + 36);
        ctx.quadraticCurveTo(left, neckY, left + 36, neckY);
        ctx.lineTo(cx - shaftHalf, neckY);
        ctx.lineTo(cx - shaftHalf, armBot);
        ctx.lineTo(cx - armHalf, armBot);
        ctx.lineTo(cx - armHalf, armTop);
        ctx.lineTo(cx - shaftHalf, armTop);
        ctx.lineTo(cx - shaftHalf, crossTop);
        ctx.lineTo(cx + shaftHalf, crossTop);
        ctx.lineTo(cx + shaftHalf, armTop);
        ctx.lineTo(cx + armHalf, armTop);
        ctx.lineTo(cx + armHalf, armBot);
        ctx.lineTo(cx + shaftHalf, armBot);
        ctx.lineTo(cx + shaftHalf, neckY);
        ctx.lineTo(right - 36, neckY);
        ctx.quadraticCurveTo(right, neckY, right, neckY + 36);
        ctx.lineTo(right, bottom);
        ctx.closePath();
      }
    } else if (shape === "obelisk") {
      var topInset = 76;
      var capY = 248 + pad * 0.7;
      var tipY = 88 + pad * 1.15;
      ctx.moveTo(left, bottom);
      ctx.lineTo(left + topInset, capY);
      ctx.lineTo(cx, tipY);
      ctx.lineTo(right - topInset, capY);
      ctx.lineTo(right, bottom);
      ctx.closePath();
    } else if (shape === "heart") {
      var hTop = 215 + pad * 0.8;
      var hBot = 1058 - pad * 0.9;
      var hL = 88 + pad;
      var hR = W - 88 - pad;
      var hw = hR - hL;
      ctx.moveTo(cx, hBot);
      ctx.bezierCurveTo(hL + hw * 0.04, hBot - 220, hL - 10, hTop + 260, hL + hw * 0.05, hTop + 145);
      ctx.bezierCurveTo(hL + hw * 0.11, hTop - 75, cx - hw * 0.07, hTop - 70, cx, hTop + 105);
      ctx.bezierCurveTo(cx + hw * 0.07, hTop - 70, hR - hw * 0.11, hTop - 75, hR - hw * 0.05, hTop + 145);
      ctx.bezierCurveTo(hR + 10, hTop + 260, hR - hw * 0.04, hBot - 220, cx, hBot);
      ctx.closePath();
    } else {
      ctx.rect(left, 160 + pad, w, bottom - (160 + pad));
    }
  }

  // Dibuja el pedestal de piedra bajo la lápida
  function drawPlinth(ctx, stoneCfg, tex, shape) {
    var topY = shape === "heart" ? 1020 : 1085;
    var p1X = 76, p1W = W - 152, p1H = 56;
    var p2X = 48, p2W = W - 96, p2H = 52;

    function stoneBlock(x, y, w, h, bevel) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + bevel, y);
      ctx.lineTo(x + w - bevel, y);
      ctx.lineTo(x + w, y + bevel);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + bevel);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(tex, 0, 0);

      // Top lit face
      ctx.fillStyle = stoneCfg.isDark ? "rgba(255,255,255,0.11)" : "rgba(255,255,255,0.28)";
      ctx.fillRect(x, y, w, bevel + 4);
      // Lower shadow
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(x, y + h - 10, w, 10);
      // Right side 3D shade
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(x + w - 18, y, 18, h);
      ctx.restore();

      ctx.strokeStyle = "rgba(0,0,0,0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + bevel, y);
      ctx.lineTo(x + w - bevel, y);
      ctx.lineTo(x + w, y + bevel);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + bevel);
      ctx.closePath();
      ctx.stroke();
    }

    stoneBlock(p1X, topY, p1W, p1H, 12);
    stoneBlock(p2X, topY + p1H - 2, p2W, p2H, 10);
  }

  // Dibuja el musgo orgánico pegado a los bordes superiores y base
  function drawMoss(ctx, shape, amount) {
    if (!amount || amount <= 0) return;
    var rng = createRng(90421 + shape.length * 17);
    var intensity = amount / 100;

    ctx.save();
    traceShapePath(ctx, shape, 0);
    ctx.clip();

    var clusters = Math.floor(14 + intensity * 42);
    for (var i = 0; i < clusters; i++) {
      // Concentrate moss along top arch, left edge, and bottom corners
      var zone = rng();
      var cx, cy;
      if (zone < 0.55) {
        cx = 115 + rng() * (W - 230);
        cy = 90 + rng() * 250;
      } else if (zone < 0.82) {
        cx = 105 + rng() * (W - 210);
        cy = 960 + rng() * 145;
      } else {
        cx = rng() > 0.5 ? 115 + rng() * 65 : W - 180 + rng() * 65;
        cy = 340 + rng() * 620;
      }

      var puffs = 6 + Math.floor(rng() * 12);
      for (var p = 0; p < puffs; p++) {
        var px = cx + (rng() - 0.5) * (42 + intensity * 45);
        var py = cy + (rng() - 0.5) * (28 + intensity * 35);
        var pr = 5 + rng() * (14 + intensity * 12);
        var grad = ctx.createRadialGradient(px, py, 1, px, py, pr);
        var shade = rng();
        if (shade < 0.45) {
          grad.addColorStop(0, "rgba(44, 62, 34, " + (0.48 * intensity + 0.14).toFixed(2) + ")");
        } else if (shade < 0.8) {
          grad.addColorStop(0, "rgba(78, 96, 52, " + (0.42 * intensity + 0.12).toFixed(2) + ")");
        } else {
          grad.addColorStop(0, "rgba(112, 122, 76, " + (0.34 * intensity + 0.1).toFixed(2) + ")");
        }
        grad.addColorStop(1, "rgba(44, 62, 34, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Dibuja grietas finas y desgaste natural en la piedra
  function drawCracks(ctx, shape, stoneCfg, amount) {
    if (!amount || amount <= 0) return;
    var rng = createRng(55213 + shape.length * 31);
    var intensity = amount / 100;

    ctx.save();
    traceShapePath(ctx, shape, 0);
    ctx.clip();

    var crackCount = Math.max(1, Math.floor(1 + intensity * 6));
    for (var c = 0; c < crackCount; c++) {
      var side = c % 3;
      var x, y, angle;
      if (side === 0) {
        x = 115;
        y = 320 + rng() * 620;
        angle = -0.35 + rng() * 0.7;
      } else if (side === 1) {
        x = W - 115;
        y = 320 + rng() * 620;
        angle = Math.PI - 0.35 + rng() * 0.7;
      } else {
        x = 240 + rng() * (W - 480);
        y = 110 + rng() * 140;
        angle = Math.PI * 0.5 + (rng() - 0.5) * 0.65;
      }

      var pts = [[x, y]];
      var segs = 7 + Math.floor(intensity * 10);
      for (var s = 0; s < segs; s++) {
        angle += (rng() - 0.5) * 0.75;
        var len = 14 + rng() * 24;
        x += Math.cos(angle) * len;
        y += Math.sin(angle) * len;
        pts.push([x, y]);
      }

      // Light edge highlight (chipped stone catch-light)
      ctx.beginPath();
      ctx.moveTo(pts[0][0] + 1.5, pts[0][1] + 1.5);
      for (var p1 = 1; p1 < pts.length; p1++) ctx.lineTo(pts[p1][0] + 1.5, pts[p1][1] + 1.5);
      ctx.strokeStyle = stoneCfg.isDark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.48)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Dark fracture fissure
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var p2 = 1; p2 < pts.length; p2++) ctx.lineTo(pts[p2][0], pts[p2][1]);
      ctx.strokeStyle = "rgba(18, 16, 14, " + (0.35 + intensity * 0.4).toFixed(2) + ")";
      ctx.lineWidth = 1.2 + intensity * 1.4;
      ctx.stroke();
    }

    // Subtle vertical rain staining streaks
    if (intensity > 0.25) {
      for (var r = 0; r < 10; r++) {
        var rx = 160 + rng() * (W - 320);
        var ry = 140 + rng() * 260;
        var rh = 200 + rng() * 480;
        var rg = ctx.createLinearGradient(rx, ry, rx, ry + rh);
        rg.addColorStop(0, "rgba(25, 22, 18, " + (0.09 * intensity).toFixed(3) + ")");
        rg.addColorStop(1, "rgba(25, 22, 18, 0)");
        ctx.fillStyle = rg;
        ctx.fillRect(rx, ry, 4 + rng() * 14, rh);
      }
    }

    ctx.restore();
  }

  // Devuelve paleta de grabado según material + estilo de grabado elegido
  function getEngravingStyle(ctx, stoneCfg, engravingMode, yTop, yBot) {
    if (engravingMode === "gold") {
      var goldGrad = ctx.createLinearGradient(250, yTop || 200, 650, yBot || 1000);
      goldGrad.addColorStop(0, "#f2dc94");
      goldGrad.addColorStop(0.35, "#c99f42");
      goldGrad.addColorStop(0.68, "#ebd182");
      goldGrad.addColorStop(1, "#9b7424");
      return {
        fill: goldGrad,
        stroke: "#c99f42",
        shadow: "rgba(20, 14, 4, 0.72)",
        highlight: "rgba(255, 248, 214, 0.42)",
        shadowOffset: -1.8,
        hlOffset: 1.6
      };
    }
    if (engravingMode === "ink") {
      return {
        fill: stoneCfg.isDark ? "#0d0f12" : "#221f1c",
        stroke: stoneCfg.isDark ? "#0d0f12" : "#221f1c",
        shadow: "rgba(0, 0, 0, 0.5)",
        highlight: stoneCfg.isDark ? "rgba(220,225,235,0.22)" : "rgba(255,255,255,0.6)",
        shadowOffset: -1.5,
        hlOffset: 1.5
      };
    }
    if (engravingMode === "chalk") {
      return {
        fill: "#f1ede4",
        stroke: "#f1ede4",
        shadow: "rgba(0, 0, 0, 0.55)",
        highlight: "rgba(255, 255, 255, 0.4)",
        shadowOffset: -1.8,
        hlOffset: 1.2
      };
    }
    // Default: "chiseled" natural stone relief
    if (stoneCfg.isDark) {
      return {
        fill: "#cfd5de",
        stroke: "#cfd5de",
        shadow: "rgba(0, 0, 0, 0.85)",
        highlight: "rgba(255, 255, 255, 0.25)",
        shadowOffset: -2,
        hlOffset: 1.6
      };
    }
    return {
      fill: stoneCfg.textDark,
      stroke: stoneCfg.textDark,
      shadow: "rgba(25, 20, 15, 0.45)",
      highlight: stoneCfg.highlight,
      shadowOffset: -1.8,
      hlOffset: 2
    };
  }

  // Renderiza texto con efecto real de cincelado en piedra (sombra interior + bisel de luz + cuerpo)
  function drawChiseledText(ctx, text, x, y, eng, maxWidth) {
    if (!text) return;
    ctx.save();
    // Bottom-right catch-light bevel
    ctx.fillStyle = eng.highlight;
    if (maxWidth) ctx.fillText(text, x + eng.hlOffset, y + eng.hlOffset, maxWidth);
    else ctx.fillText(text, x + eng.hlOffset, y + eng.hlOffset);

    // Top-left recessed groove shadow
    ctx.fillStyle = eng.shadow;
    if (maxWidth) ctx.fillText(text, x + eng.shadowOffset, y + eng.shadowOffset, maxWidth);
    else ctx.fillText(text, x + eng.shadowOffset, y + eng.shadowOffset);

    // Main carved letter body
    ctx.fillStyle = eng.fill;
    if (maxWidth) ctx.fillText(text, x, y, maxWidth);
    else ctx.fillText(text, x, y);
    ctx.restore();
  }

  // Dibuja el marco arquitectónico grabado dentro de la lápida
  function drawBorder(ctx, shape, borderStyle, eng) {
    if (!borderStyle || borderStyle === "none") return;

    function strokeEngraved(inset, lineWidth) {
      // Catch-light offset
      ctx.save();
      ctx.translate(1.5, 1.5);
      traceShapePath(ctx, shape, inset);
      ctx.strokeStyle = eng.highlight;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
      ctx.restore();

      // Main groove
      ctx.save();
      traceShapePath(ctx, shape, inset);
      ctx.strokeStyle = eng.stroke;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
      ctx.restore();
    }

    if (borderStyle === "simple") {
      strokeEngraved(34, 3);
    } else if (borderStyle === "double") {
      strokeEngraved(30, 3.5);
      strokeEngraved(44, 1.8);
    } else if (borderStyle === "victorian") {
      strokeEngraved(28, 3.2);
      strokeEngraved(42, 1.5);
      // Corner rosettes near base corners
      if (shape !== "heart") {
        var corners = [
          [175, 1020],
          [W - 175, 1020]
        ];
        ctx.save();
        for (var i = 0; i < corners.length; i++) {
          var cx = corners[i][0];
          var cy = corners[i][1];
          ctx.strokeStyle = eng.stroke;
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, cy, 5, 0, Math.PI * 2);
          ctx.fillStyle = eng.fill;
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // Dibuja divisores ornamentales grabados
  function drawDivider(ctx, cx, y, halfWidth, eng) {
    function renderLine(dx, dy, color, alpha) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.2;

      ctx.beginPath();
      ctx.moveTo(cx - halfWidth, y);
      ctx.lineTo(cx - 22, y);
      ctx.moveTo(cx + 22, y);
      ctx.lineTo(cx + halfWidth, y);
      ctx.stroke();

      // Central diamond fleuron
      ctx.beginPath();
      ctx.moveTo(cx, y - 8);
      ctx.lineTo(cx + 12, y);
      ctx.lineTo(cx, y + 8);
      ctx.lineTo(cx - 12, y);
      ctx.closePath();
      ctx.fill();

      // End dots
      ctx.beginPath();
      ctx.arc(cx - halfWidth - 6, y, 3, 0, Math.PI * 2);
      ctx.arc(cx + halfWidth + 6, y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    renderLine(1.5, 1.5, eng.highlight, 0.75);
    renderLine(0, 0, eng.stroke, 0.8);
  }

  // Dibuja símbolos vectoriales clásicos grabados en piedra
  function drawOrnament(ctx, ornamentId, cx, cy, scale, eng) {
    if (!ornamentId || ornamentId === "none") return;

    function renderPass(dx, dy, color, alpha) {
      ctx.save();
      ctx.translate(cx + dx, cy + dy);
      ctx.scale(scale, scale);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (ornamentId === "cross") {
        // Ornate trefoil / fleury stone cross
        ctx.beginPath();
        ctx.moveTo(0, -44);
        ctx.lineTo(0, 46);
        ctx.moveTo(-30, -14);
        ctx.lineTo(30, -14);
        ctx.lineWidth = 6;
        ctx.stroke();
        // End caps & inner diamond
        var pts = [[0, -44], [0, 46], [-30, -14], [30, -14]];
        for (var i = 0; i < pts.length; i++) {
          ctx.beginPath();
          ctx.arc(pts[i][0], pts[i][1], 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -14, 13, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ornamentId === "skull") {
        // Classical Memento Mori engraved skull
        ctx.beginPath();
        ctx.arc(0, -8, 28, Math.PI * 0.85, Math.PI * 0.15, false);
        ctx.quadraticCurveTo(28, 12, 18, 18);
        ctx.lineTo(15, 32);
        ctx.lineTo(-15, 32);
        ctx.lineTo(-18, 18);
        ctx.quadraticCurveTo(-28, 12, -25, 4);
        ctx.closePath();
        ctx.stroke();
        // Eye sockets
        ctx.beginPath();
        ctx.arc(-11, -3, 7, 0, Math.PI * 2);
        ctx.arc(11, -3, 7, 0, Math.PI * 2);
        ctx.fill();
        // Nasal cavity
        ctx.beginPath();
        ctx.moveTo(0, 6);
        ctx.lineTo(-4, 15);
        ctx.lineTo(4, 15);
        ctx.closePath();
        ctx.fill();
        // Teeth ticks
        ctx.beginPath();
        ctx.moveTo(-10, 23); ctx.lineTo(-10, 32);
        ctx.moveTo(-3, 23); ctx.lineTo(-3, 32);
        ctx.moveTo(4, 23); ctx.lineTo(4, 32);
        ctx.moveTo(10, 23); ctx.lineTo(10, 32);
        ctx.stroke();
      } else if (ornamentId === "laurel") {
        // Classical symmetrical laurel wreath
        for (var dir = -1; dir <= 1; dir += 2) {
          ctx.save();
          ctx.scale(dir, 1);
          ctx.beginPath();
          ctx.arc(0, 4, 36, Math.PI * 0.55, Math.PI * 1.38, false);
          ctx.stroke();
          for (var a = 0; a < 6; a++) {
            var ang = Math.PI * (0.64 + a * 0.13);
            var lx = Math.cos(ang) * 36;
            var ly = 4 + Math.sin(ang) * 36;
            ctx.save();
            ctx.translate(lx, ly);
            ctx.rotate(ang + 0.5);
            ctx.beginPath();
            ctx.ellipse(0, -8, 4.5, 10, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        }
        // Center star
        ctx.beginPath();
        ctx.moveTo(0, -14); ctx.lineTo(4, -3); ctx.lineTo(14, 0); ctx.lineTo(4, 3);
        ctx.lineTo(0, 14); ctx.lineTo(-4, 3); ctx.lineTo(-14, 0); ctx.lineTo(-4, -3);
        ctx.closePath();
        ctx.fill();
      } else if (ornamentId === "rose") {
        // Sculpted classical rose with stem & leaves
        ctx.beginPath();
        ctx.arc(0, -10, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -10, 11, 0.3, Math.PI * 1.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -10, 5, 0, Math.PI * 1.6);
        ctx.stroke();
        // Stem
        ctx.beginPath();
        ctx.moveTo(0, 8);
        ctx.quadraticCurveTo(-4, 24, 2, 42);
        ctx.stroke();
        // Leaves
        ctx.beginPath();
        ctx.ellipse(-13, 24, 11, 5, -0.45, 0, Math.PI * 2);
        ctx.ellipse(13, 20, 11, 5, 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (ornamentId === "hourglass") {
        // Winged hourglass (Tempus Fugit)
        ctx.beginPath();
        ctx.moveTo(-20, -34); ctx.lineTo(20, -34);
        ctx.moveTo(-20, 34); ctx.lineTo(20, 34);
        ctx.moveTo(-16, -34); ctx.lineTo(16, 34);
        ctx.moveTo(16, -34); ctx.lineTo(-16, 34);
        ctx.stroke();
        // Sand cone
        ctx.beginPath();
        ctx.moveTo(0, 14); ctx.lineTo(-12, 32); ctx.lineTo(12, 32);
        ctx.closePath();
        ctx.fill();
        // Wings
        for (var wd = -1; wd <= 1; wd += 2) {
          ctx.save();
          ctx.scale(wd, 1);
          ctx.beginPath();
          ctx.moveTo(16, -4);
          ctx.quadraticCurveTo(42, -26, 56, -12);
          ctx.quadraticCurveTo(44, 0, 22, 6);
          ctx.moveTo(20, 2);
          ctx.quadraticCurveTo(42, 4, 48, 12);
          ctx.stroke();
          ctx.restore();
        }
      } else if (ornamentId === "chalice") {
        // Classical wine chalice / toast
        ctx.beginPath();
        ctx.moveTo(-22, -34);
        ctx.lineTo(22, -34);
        ctx.quadraticCurveTo(22, 4, 0, 8);
        ctx.quadraticCurveTo(-22, 4, -22, -34);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 8); ctx.lineTo(0, 34);
        ctx.moveTo(-18, 34); ctx.lineTo(18, 34);
        ctx.stroke();
        // Wine level & sparkle
        ctx.beginPath();
        ctx.moveTo(-17, -14);
        ctx.quadraticCurveTo(0, -8, 17, -14);
        ctx.quadraticCurveTo(14, 2, 0, 5);
        ctx.quadraticCurveTo(-14, 2, -17, -14);
        ctx.fill();
      } else if (ornamentId === "moon") {
        // Crescent moon & stars
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0.45, Math.PI * 1.65, false);
        ctx.arc(12, -5, 24, Math.PI * 1.48, 0.62, true);
        ctx.closePath();
        ctx.fill();
        var stars = [[26, -18, 8], [32, 6, 5], [14, 22, 6]];
        for (var st = 0; st < stars.length; st++) {
          var sx = stars[st][0], sy = stars[st][1], sr = stars[st][2];
          ctx.beginPath();
          ctx.moveTo(sx, sy - sr); ctx.lineTo(sx + sr * 0.3, sy - sr * 0.3);
          ctx.lineTo(sx + sr, sy); ctx.lineTo(sx + sr * 0.3, sy + sr * 0.3);
          ctx.lineTo(sx, sy + sr); ctx.lineTo(sx - sr * 0.3, sy + sr * 0.3);
          ctx.lineTo(sx - sr, sy); ctx.lineTo(sx - sr * 0.3, sy - sr * 0.3);
          ctx.closePath();
          ctx.fill();
        }
      } else if (ornamentId === "angel") {
        // Querubín / angelito clásico esculpido con aureola, alas emplumadas y nube
        // Aureola ovalada flotante
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, -37, 13, 4.2, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Cabeza del angelito y rizos sutiles
        ctx.beginPath();
        ctx.arc(0, -18, 12.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-10, -21, 4.2, 0, Math.PI * 2);
        ctx.arc(10, -21, 4.2, 0, Math.PI * 2);
        ctx.arc(-7, -27, 4, 0, Math.PI * 2);
        ctx.arc(7, -27, 4, 0, Math.PI * 2);
        ctx.fill();

        // Túnica clásica acampanada
        ctx.beginPath();
        ctx.moveTo(-7, -6);
        ctx.quadraticCurveTo(-15, 10, -18, 25);
        ctx.quadraticCurveTo(0, 29, 18, 25);
        ctx.quadraticCurveTo(15, 10, 7, -6);
        ctx.closePath();
        ctx.fill();

        // Alas simétricas desplegadas con plumas grabadas
        for (var angDir = -1; angDir <= 1; angDir += 2) {
          ctx.save();
          ctx.scale(angDir, 1);
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(9, -4);
          ctx.bezierCurveTo(22, -26, 48, -32, 58, -14);
          ctx.bezierCurveTo(52, -1, 36, 5, 18, 8);
          ctx.moveTo(15, 4);
          ctx.bezierCurveTo(32, 3, 46, 5, 50, 15);
          ctx.bezierCurveTo(38, 21, 24, 19, 13, 14);
          ctx.stroke();
          // Detalle interior de pluma
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(18, -5);
          ctx.quadraticCurveTo(35, -17, 49, -12);
          ctx.moveTo(17, 1);
          ctx.quadraticCurveTo(33, -6, 43, -1);
          ctx.stroke();
          ctx.restore();
        }

        // Nubecita clásica bajo el angelito
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-28, 34);
        ctx.quadraticCurveTo(-32, 26, -21, 26);
        ctx.quadraticCurveTo(-15, 20, -6, 25);
        ctx.quadraticCurveTo(0, 19, 8, 25);
        ctx.quadraticCurveTo(17, 20, 22, 26);
        ctx.quadraticCurveTo(32, 26, 28, 34);
        ctx.quadraticCurveTo(0, 38, -28, 34);
        ctx.stroke();
      } else if (ornamentId === "dove") {
        // Sculpted angel wings
        for (var ad = -1; ad <= 1; ad += 2) {
          ctx.save();
          ctx.scale(ad, 1);
          ctx.beginPath();
          ctx.moveTo(6, 12);
          ctx.bezierCurveTo(16, -24, 48, -36, 62, -16);
          ctx.bezierCurveTo(54, -2, 34, 4, 18, 10);
          ctx.moveTo(14, 10);
          ctx.bezierCurveTo(32, 4, 48, 4, 54, 14);
          ctx.bezierCurveTo(40, 22, 24, 22, 10, 18);
          ctx.stroke();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 10, 7, 0, Math.PI * 2);
        ctx.fill();
      } else if (ornamentId === "cat") {
        // Sitting guardian cat silhouette
        ctx.beginPath();
        ctx.arc(0, -18, 13, 0, Math.PI * 2);
        ctx.fill();
        // Ears
        ctx.beginPath();
        ctx.moveTo(-12, -24); ctx.lineTo(-10, -38); ctx.lineTo(-2, -29);
        ctx.moveTo(12, -24); ctx.lineTo(10, -38); ctx.lineTo(2, -29);
        ctx.fill();
        // Body
        ctx.beginPath();
        ctx.moveTo(-10, -8);
        ctx.quadraticCurveTo(-20, 18, -14, 34);
        ctx.lineTo(14, 34);
        ctx.quadraticCurveTo(20, 18, 10, -8);
        ctx.closePath();
        ctx.fill();
        // Tail
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(12, 30);
        ctx.bezierCurveTo(34, 30, 38, 6, 24, 4);
        ctx.stroke();
      } else if (ornamentId === "star") {
        // 8-point classical compass / cemetery star
        ctx.beginPath();
        for (var k = 0; k < 16; k++) {
          var r = k % 2 === 0 ? (k % 4 === 0 ? 36 : 22) : 9;
          var a2 = (k * Math.PI) / 8 - Math.PI / 2;
          var px = Math.cos(a2) * r;
          var py = Math.sin(a2) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    renderPass(1.8, 1.8, eng.highlight, 0.72);
    renderPass(-1.4, -1.4, eng.shadow, 0.52);
    renderPass(0, 0, eng.fill, 0.88);
  }

  // Dibuja la foto del invitado en un medallón ovalado de porcelana incrustado en piedra
  function drawPhotoCameo(ctx, photoImg, cx, cy, rx, ry, design) {
    if (!photoImg) return;
    var zoom = Number(design.photoZoom || 100) / 100;
    var offsetY = Number(design.photoOffsetY || 0);
    var filterMode = design.photoFilter || "sepia";

    ctx.save();
    // Recessed carved stone socket shadow
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, rx + 11, ry + 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.fill();

    // Antique brass / porcelain outer frame rim
    var rimGrad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    rimGrad.addColorStop(0, "#e5cf94");
    rimGrad.addColorStop(0.45, "#9c7c3e");
    rimGrad.addColorStop(0.75, "#d8bd7c");
    rimGrad.addColorStop(1, "#5c461c");
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 9, ry + 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    // Inner ivory porcelain bevel
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 4, ry + 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#ece5d6";
    ctx.fill();

    // Clip to oval portrait window
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    // Cover-fit image with user zoom & Y offset
    var iw = photoImg.naturalWidth || photoImg.width;
    var ih = photoImg.naturalHeight || photoImg.height;
    var boxW = rx * 2;
    var boxH = ry * 2;
    var baseScale = Math.max(boxW / iw, boxH / ih);
    var scale = baseScale * zoom;
    var dw = iw * scale;
    var dh = ih * scale;
    var dx = cx - dw / 2;
    var dy = cy - dh / 2 + (offsetY / 100) * ry;

    // Apply portrait filter
    if (filterMode === "sepia") {
      ctx.filter = "grayscale(100%) sepia(48%) contrast(108%) brightness(98%)";
    } else if (filterMode === "bw") {
      ctx.filter = "grayscale(100%) contrast(118%) brightness(100%)";
    } else if (filterMode === "stone") {
      ctx.filter = "grayscale(100%) contrast(135%) brightness(106%)";
    } else {
      ctx.filter = "sepia(18%) saturate(85%) contrast(105%)";
    }
    ctx.drawImage(photoImg, dx, dy, dw, dh);
    ctx.filter = "none";

    // Subtle oval vignette + porcelain dome glass reflection
    var vig = ctx.createRadialGradient(cx, cy, rx * 0.45, cx, cy, ry * 1.05);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(25,18,12,0.42)");
    ctx.fillStyle = vig;
    ctx.fillRect(cx - rx, cy - ry, boxW, boxH);

    var sheen = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx * 0.5, cy + ry * 0.4);
    sheen.addColorStop(0, "rgba(255,255,255,0.28)");
    sheen.addColorStop(0.38, "rgba(255,255,255,0.04)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(cx - rx, cy - ry, boxW, boxH);

    ctx.restore();
    ctx.restore();
  }

  // Envuelve texto limpiamente en líneas sin romper palabras largas
  function wrapLines(ctx, text, maxWidth, maxLines) {
    if (!text) return [];
    var paragraphs = String(text).split(/\r?\n/);
    var lines = [];
    for (var p = 0; p < paragraphs.length; p++) {
      var words = paragraphs[p].trim().split(/\s+/);
      var current = "";
      for (var i = 0; i < words.length; i++) {
        var word = words[i];
        if (!word) continue;
        var test = current ? current + " " + word : word;
        if (ctx.measureText(test).width <= maxWidth) {
          current = test;
        } else {
          if (current) lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
    }
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "…");
    }
    return lines;
  }

  // Render principal de la lápida completa
  function renderTombstone(canvas, design, photoImg, opts) {
    opts = opts || {};
    var transparentBg = Boolean(opts.transparentBg);

    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }

    var ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, W, H);

    var shape = design.shape || "arch";
    var stoneId = design.stone || "carrara";
    var stoneCfg = getStoneConfig(stoneId);
    var fontCfg = getFontConfig(design.font || "cinzel");
    var tex = getStoneTexture(stoneId);

    // Optional studio backdrop (for standalone PNG / gallery viewing)
    if (!transparentBg) {
      var bgGrad = ctx.createRadialGradient(W / 2, H * 0.36, 60, W / 2, H * 0.5, H * 0.65);
      if (opts.lightBackdrop) {
        bgGrad.addColorStop(0, "#ffffff");
        bgGrad.addColorStop(1, "#f2efe9");
      } else {
        bgGrad.addColorStop(0, "#24272e");
        bgGrad.addColorStop(0.65, "#15171c");
        bgGrad.addColorStop(1, "#0d0e12");
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);
    }

    // 1. Subtle carved 3D stone thickness rim (sin sombra difuminada debajo)
    ctx.save();
    ctx.translate(8, 6);
    traceShapePath(ctx, shape, 0);
    ctx.fillStyle = stoneCfg.isDark ? "#1a1d22" : stoneCfg.edgeDark;
    ctx.fill();
    ctx.restore();

    // 2. Main stone slab filled with procedural mineral texture
    ctx.save();
    traceShapePath(ctx, shape, 0);
    ctx.clip();
    ctx.drawImage(tex, 0, 0);

    // Soft architectural directional lighting across stone face
    var faceLight = ctx.createLinearGradient(80, 80, W - 80, H - 100);
    faceLight.addColorStop(0, "rgba(255,255,255,0.12)");
    faceLight.addColorStop(0.45, "rgba(255,255,255,0)");
    faceLight.addColorStop(1, "rgba(0,0,0,0.18)");
    ctx.fillStyle = faceLight;
    ctx.fillRect(0, 0, W, H);

    // Chiseled edge bevel inside silhouette
    traceShapePath(ctx, shape, 0);
    ctx.strokeStyle = stoneCfg.isDark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.62)";
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.translate(-3, -3);
    traceShapePath(ctx, shape, 0);
    ctx.strokeStyle = "rgba(0,0,0,0.24)";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();

    // Outer crisp stone outline
    ctx.save();
    traceShapePath(ctx, shape, 0);
    ctx.strokeStyle = "rgba(0,0,0,0.34)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // 3. Weathering layers (cracks & moss)
    drawCracks(ctx, shape, stoneCfg, design.cracks);
    drawMoss(ctx, shape, design.moss);

    // 4. Classical plinth base
    drawPlinth(ctx, stoneCfg, tex, shape);

    // 5. Engraved border
    var eng = getEngravingStyle(ctx, stoneCfg, design.engraving || "chiseled", 180, 1060);
    drawBorder(ctx, shape, design.border || "double", eng);

    // 6. Content layout (adapts cleanly to shape geometry + presence of photo)
    var hasPhoto = Boolean(photoImg);
    var safeWidth = shape === "obelisk" ? 410 : shape === "heart" ? 450 : 510;
    var cursorY = shape === "cross" ? 395 : shape === "heart" ? 355 : shape === "obelisk" ? 315 : 270;

    // Top Ornament OR Photo Cameo
    if (hasPhoto) {
      var rx = 82;
      var ry = 102;
      var photoY = cursorY + 70;
      if (shape === "arch" || shape === "gothic" || shape === "baroque" || shape === "pediment") {
        photoY = 322;
      } else if (shape === "obelisk") {
        photoY = 365;
      } else if (shape === "cross") {
        photoY = 460;
      } else if (shape === "heart") {
        photoY = 410;
      }
      drawPhotoCameo(ctx, photoImg, W / 2, photoY, rx, ry, design);
      cursorY = photoY + ry + 68;
    } else if (design.ornament && design.ornament !== "none") {
      var ornY = shape === "cross" ? 388 : shape === "heart" ? 345 : shape === "obelisk" ? 316 : 266;
      drawOrnament(ctx, design.ornament, W / 2, ornY, 1.08, eng);
      cursorY = ornY + 126;
    } else {
      cursorY += 38;
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Helper: texto cincelado con interletrado (tracking) SIN distorsión horizontal
    function measureSpacedWidth(text, tracking) {
      if (!text) return 0;
      if (!tracking || tracking <= 0) return ctx.measureText(text).width;
      var chars = Array.from(String(text));
      var sum = 0;
      for (var i = 0; i < chars.length; i++) sum += ctx.measureText(chars[i]).width;
      return sum + tracking * Math.max(0, chars.length - 1);
    }

    function drawSpacedChiseledText(text, cx, cy, tracking, maxW) {
      if (!text) return;
      var totalW = measureSpacedWidth(text, tracking);
      var uniformScale = maxW && totalW > maxW ? maxW / totalW : 1;

      if (!tracking || tracking <= 0) {
        if (uniformScale < 1) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(uniformScale, uniformScale);
          drawChiseledText(ctx, text, 0, 0, eng);
          ctx.restore();
        } else {
          drawChiseledText(ctx, text, cx, cy, eng);
        }
        return;
      }

      var chars = Array.from(String(text));
      var widths = chars.map(function (ch) { return ctx.measureText(ch).width; });
      ctx.save();
      ctx.translate(cx, cy);
      if (uniformScale < 1) ctx.scale(uniformScale, uniformScale);
      var x = -totalW / 2;
      for (var i = 0; i < chars.length; i++) {
        var cw = widths[i];
        drawChiseledText(ctx, chars[i], x + cw / 2, 0, eng);
        x += cw + tracking;
      }
      ctx.restore();
    }

    // Helper: cartela/placa grabada en piedra para el modo "plaque"
    function drawCarvedPlaque(cx, topY, pw, ph) {
      var x = cx - pw / 2;
      ctx.save();
      ctx.fillStyle = stoneCfg.isDark ? "rgba(0,0,0,0.22)" : "rgba(40,35,28,0.06)";
      ctx.fillRect(x, topY, pw, ph);
      // Outer highlight bevel
      ctx.strokeStyle = eng.highlight;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1.5, topY + 1.5, pw, ph);
      // Main carved groove
      ctx.strokeStyle = eng.stroke;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x, topY, pw, ph);
      ctx.lineWidth = 1.1;
      ctx.strokeRect(x + 7, topY + 7, pw - 14, ph - 14);
      ctx.restore();
    }

    // Hierarchy & quick size multipliers
    var hierarchy = design.hierarchy || "monumental";
    var nameSizeMap = { sm: 0.78, md: 1.0, lg: 1.2, xl: 1.38 };
    var epSizeMap = { sm: 0.84, md: 1.0, lg: 1.24 };
    var nameMult = nameSizeMap[design.nameSize || "md"] || 1.0;
    var epMult = epSizeMap[design.epitaphSize || "md"] || 1.0;
    var caseMode = design.caseMode || "auto";

    var titleWeight = fontCfg.titleWeight || "700";
    var headerText = (design.header || "").trim();
    var rawName = (design.name || "Tu Nombre").trim();
    var displayName =
      caseMode === "upper" ? rawName.toUpperCase() :
      caseMode === "normal" ? rawName :
      (fontCfg.uppercaseTitle ? rawName.toUpperCase() : rawName);
    var datesText = (design.dates || "").trim();
    var epitaph = (design.epitaph || "").trim();
    var causeText = (design.cause || "").trim();

    // Presets de jerarquía tipográfica
    var hHeaderSize = 34;
    var hHeaderTrack = 2;
    var hNameBase = 64;
    var hNameTrack = 0;
    var hDateSize = 36;
    var hEpBase = epitaph.length > 105 ? 30 : epitaph.length > 65 ? 34 : 38;
    var hEpMaxLines = 5;
    var hUseDateRules = false;
    var hShowDivider = true;
    var hPlaqueCause = false;

    if (hierarchy === "epitaph") {
      // Epitafio protagonista: frase gigante en el centro, nombre y fechas discretos como firma
      hHeaderSize = 24;
      hHeaderTrack = 4;
      hNameBase = 44;
      hDateSize = 28;
      hEpBase = epitaph.length > 110 ? 40 : epitaph.length > 65 ? 48 : 56;
      hEpMaxLines = 5;
    } else if (hierarchy === "theatrical") {
      // Cabecera teatral: R.I.P. / AQUÍ YACE grande arriba, fechas enmarcadas entre filetes
      hHeaderSize = 56;
      hHeaderTrack = 5;
      hNameBase = 56;
      hDateSize = 34;
      hEpBase = epitaph.length > 105 ? 28 : epitaph.length > 65 ? 32 : 36;
      hUseDateRules = true;
      hShowDivider = false;
    } else if (hierarchy === "minimal") {
      // Minimal con mucho aire e interletrado amplio
      hHeaderSize = 22;
      hHeaderTrack = 9;
      hNameBase = 48;
      hNameTrack = 6;
      hDateSize = 30;
      hEpBase = epitaph.length > 105 ? 27 : epitaph.length > 65 ? 30 : 33;
      cursorY += 26;
    } else if (hierarchy === "plaque") {
      // Cartela: causa grabada en placa destacada al pie
      hHeaderSize = 30;
      hHeaderTrack = 3;
      hNameBase = 58;
      hDateSize = 34;
      hEpBase = epitaph.length > 105 ? 28 : epitaph.length > 65 ? 32 : 35;
      hPlaqueCause = true;
    }

    // Pre-calculate deceased name size so header-to-name spacing is always generous across all compositions
    var nameSize = Math.round(hNameBase * nameMult);
    nameSize = Math.max(30, Math.min(92, nameSize));
    ctx.font = titleWeight + " " + nameSize + "px " + fontCfg.titleFamily;
    while (nameSize > 32 && ctx.measureText(displayName).width > safeWidth * 1.55) {
      nameSize -= 3;
      ctx.font = titleWeight + " " + nameSize + "px " + fontCfg.titleFamily;
    }

    // 1) Header (auto-escala proporcionalmente sin distorsionar jamás las letras)
    if (headerText) {
      var displayHeader = caseMode === "normal" ? headerText : headerText.toUpperCase();
      var actualHeaderSize = hHeaderSize;
      var actualHeaderTrack = hHeaderTrack;
      ctx.font = titleWeight + " " + actualHeaderSize + "px " + fontCfg.titleFamily;
      while (actualHeaderSize > 22 && measureSpacedWidth(displayHeader, actualHeaderTrack) > safeWidth) {
        actualHeaderSize -= 2;
        actualHeaderTrack = Math.max(1, actualHeaderTrack * 0.92);
        ctx.font = titleWeight + " " + actualHeaderSize + "px " + fontCfg.titleFamily;
      }
      drawSpacedChiseledText(displayHeader, W / 2, cursorY, actualHeaderTrack, safeWidth);
      var headerGap = Math.round(actualHeaderSize * 0.55 + Math.max(46, nameSize * 0.66) + 26);
      cursorY += headerGap;
    }

    // 2) Deceased Name (auto-scales with quick S/M/L/XL multiplier)
    ctx.font = titleWeight + " " + nameSize + "px " + fontCfg.titleFamily;
    var nameLines = wrapLines(ctx, displayName, hNameTrack > 0 ? safeWidth * 0.85 : safeWidth, 2);
    for (var nl = 0; nl < nameLines.length; nl++) {
      drawSpacedChiseledText(nameLines[nl], W / 2, cursorY, hNameTrack, safeWidth);
      cursorY += nameSize * (hierarchy === "minimal" ? 1.24 : 1.12);
    }

    // 3) Dates (with optional fine flanking rules in theatrical mode)
    if (datesText) {
      cursorY += hierarchy === "minimal" ? 14 : 8;
      ctx.font = "600 " + hDateSize + "px " + fontCfg.bodyFamily;
      if (hUseDateRules) {
        var dW = Math.min(safeWidth - 110, ctx.measureText(datesText).width);
        var ruleHalf = Math.min(220, safeWidth * 0.44);
        var gap = dW / 2 + 18;
        if (ruleHalf > gap + 12) {
          ctx.save();
          ctx.strokeStyle = eng.stroke;
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(W / 2 - ruleHalf, cursorY);
          ctx.lineTo(W / 2 - gap, cursorY);
          ctx.moveTo(W / 2 + gap, cursorY);
          ctx.lineTo(W / 2 + ruleHalf, cursorY);
          ctx.stroke();
          ctx.restore();
        }
      }
      drawSpacedChiseledText(datesText, W / 2, cursorY, hierarchy === "minimal" ? 4 : 0, safeWidth);
      cursorY += hDateSize + (hierarchy === "epitaph" ? 26 : 14);
    }

    // 4) Divider
    if (hShowDivider) {
      drawDivider(ctx, W / 2, cursorY, Math.min(185, safeWidth * 0.34), eng);
      cursorY += hierarchy === "epitaph" ? 72 : hierarchy === "minimal" ? 56 : 46;
    } else {
      cursorY += 24;
    }

    // 5) Epitaph (scaled with S/M/L multiplier)
    if (epitaph) {
      var epSize = Math.round(hEpBase * epMult);
      epSize = Math.max(24, Math.min(68, epSize));
      var epStyle = fontCfg.italicBody === false ? "700 " : "italic 600 ";
      ctx.font = epStyle + epSize + "px " + fontCfg.bodyFamily;
      var epMaxW = shape === "heart" ? safeWidth - 40 : safeWidth - 10;
      var epLines = wrapLines(ctx, epitaph, epMaxW, hEpMaxLines);
      var lineH = epSize * 1.26;
      for (var el = 0; el < epLines.length; el++) {
        drawChiseledText(ctx, epLines[el], W / 2, cursorY, eng, epMaxW);
        cursorY += lineH;
      }
    }

    // 6) Cause of death (plain or inside carved cartouche plaque)
    if (causeText) {
      var causeMaxW = hPlaqueCause ? Math.min(440, safeWidth - 52) : (shape === "heart" ? 310 : safeWidth - 40);
      var causeFontSize = hPlaqueCause ? 26 : 24;
      ctx.font = "600 " + causeFontSize + "px " + fontCfg.bodyFamily;
      var cLines = wrapLines(ctx, causeText, causeMaxW, 2);

      if (hPlaqueCause) {
        var plaqueH = cLines.length === 2 ? 98 : 68;
        var plaqueW = Math.min(safeWidth - 14, causeMaxW + 52);
        var plaqueTop = Math.max(cursorY + 20, 912);
        if (plaqueTop + plaqueH > 1025) plaqueTop = 1025 - plaqueH;
        drawCarvedPlaque(W / 2, plaqueTop, plaqueW, plaqueH);
        var textStartY = plaqueTop + plaqueH / 2 - ((cLines.length - 1) * 16);
        for (var pcl = 0; pcl < cLines.length; pcl++) {
          drawChiseledText(ctx, cLines[pcl], W / 2, textStartY + pcl * 32, eng, causeMaxW);
        }
      } else {
        var causeY = Math.max(cursorY + 24, shape === "heart" ? 865 : 935);
        if (causeY > 975) causeY = 975;
        for (var cl = 0; cl < cLines.length; cl++) {
          drawChiseledText(ctx, cLines[cl], W / 2, causeY + cl * 30, eng, causeMaxW);
        }
      }
    }

    // If user has a photo AND also chose an ornament, place a delicate small ornament at bottom
    if (hasPhoto && design.ornament && design.ornament !== "none") {
      var footY = shape === "heart" ? 950 : 1018;
      drawOrnament(ctx, design.ornament, W / 2, footY, 0.56, eng);
    }

    // 7. Esculturas y decoraciones físicas de la piedra (Paso 3)
    var decos = Array.isArray(design.decorations) ? design.decorations : [];
    if (decos.length > 0) {
      drawStoneDecorations(ctx, shape, stoneCfg, tex, decos);
    }

    return canvas;
  }

  // Helper para rellenar una escultura con la textura real de la piedra + volumen 3D
  function fillStoneSculpture(ctx, stoneCfg, tex, x, y, r, traceFn) {
    ctx.save();
    traceFn();
    ctx.clip();
    ctx.drawImage(tex, 0, 0);

    // Volumen escultórico direccional (luz arriba-izquierda, sombra abajo-derecha)
    var vol = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    vol.addColorStop(0, stoneCfg.isDark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.42)");
    vol.addColorStop(0.45, "rgba(255,255,255,0)");
    vol.addColorStop(1, stoneCfg.isDark ? "rgba(0,0,0,0.48)" : "rgba(35,30,22,0.34)");
    ctx.fillStyle = vol;
    ctx.fillRect(x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
    ctx.restore();

    // Contorno arquitectónico cincelado
    ctx.save();
    traceFn();
    ctx.strokeStyle = stoneCfg.isDark ? "rgba(10,12,15,0.85)" : "rgba(42,36,28,0.52)";
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  }

  function drawStoneDecorations(ctx, shape, stoneCfg, tex, decos) {
    var has = function (id) { return decos.indexOf(id) !== -1; };
    var detailStroke = stoneCfg.isDark ? "rgba(220,226,235,0.38)" : "rgba(46,40,32,0.48)";
    var highlightStroke = stoneCfg.isDark ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.62)";

    // Coordenadas exactas de apoyo sobre cada silueta para que ninguna escultura flote
    var anchors = {
      arch:     { angel: [450, 96],  owl: [208, 146], raven: [692, 146] },
      gothic:   { angel: [450, 122], owl: [214, 248], raven: [686, 248] },
      baroque:  { angel: [450, 126], owl: [184, 286], raven: [716, 286] },
      pediment: { angel: [450, 128], owl: [164, 265], raven: [736, 265] },
      cross:    { angel: [has("owl") ? 318 : 226, 298], owl: [184, 298], raven: [692, 298] },
      obelisk:  { angel: [450, 124], owl: [202, 248], raven: [698, 248] },
      heart:    { angel: [450, 210], owl: [200, 224], raven: [700, 224] }
    };
    var pos = anchors[shape] || anchors.arch;

    // 1. BÚHO ESCULPIDO EN PIEDRA (posado a la izquierda)
    if (has("owl")) {
      (function () {
        var ox = pos.owl[0], oy = pos.owl[1];
        // Sombra de apoyo sobre la cornisa
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.32)";
        ctx.beginPath();
        ctx.ellipse(ox, oy + 2, 34, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        fillStoneSculpture(ctx, stoneCfg, tex, ox, oy - 54, 72, function () {
          ctx.beginPath();
          // Cuerpo ovalado + cabeza con penachos de búho
          ctx.moveTo(ox - 24, oy);
          ctx.bezierCurveTo(ox - 42, oy - 24, ox - 38, oy - 64, ox - 25, oy - 82);
          ctx.lineTo(ox - 30, oy - 104); // oreja izq
          ctx.quadraticCurveTo(ox - 14, oy - 96, ox - 6, oy - 94);
          ctx.quadraticCurveTo(ox, oy - 96, ox + 6, oy - 94);
          ctx.quadraticCurveTo(ox + 14, oy - 96, ox + 30, oy - 104); // oreja der
          ctx.lineTo(ox + 25, oy - 82);
          ctx.bezierCurveTo(ox + 38, oy - 64, ox + 42, oy - 24, ox + 24, oy);
          ctx.closePath();
        });

        // Rasgos tallados del búho (disco facial, ojos, pico, plumas, garras)
        ctx.save();
        ctx.strokeStyle = detailStroke;
        ctx.fillStyle = detailStroke;
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        // Discos oculares
        ctx.beginPath();
        ctx.arc(ox - 11, oy - 75, 10, 0, Math.PI * 2);
        ctx.arc(ox + 11, oy - 75, 10, 0, Math.PI * 2);
        ctx.stroke();
        // Pupilas
        ctx.beginPath();
        ctx.arc(ox - 11, oy - 75, 4, 0, Math.PI * 2);
        ctx.arc(ox + 11, oy - 75, 4, 0, Math.PI * 2);
        ctx.fill();
        // Pico
        ctx.beginPath();
        ctx.moveTo(ox - 4, oy - 66);
        ctx.lineTo(ox + 4, oy - 66);
        ctx.lineTo(ox, oy - 57);
        ctx.closePath();
        ctx.fill();
        // Alas plegadas laterales
        ctx.beginPath();
        ctx.moveTo(ox - 24, oy - 54);
        ctx.quadraticCurveTo(ox - 14, oy - 30, ox - 18, oy - 6);
        ctx.moveTo(ox + 24, oy - 54);
        ctx.quadraticCurveTo(ox + 14, oy - 30, ox + 18, oy - 6);
        ctx.stroke();
        // Plumas en el pecho (escamas suaves)
        ctx.lineWidth = 1.6;
        for (var row = 0; row < 3; row++) {
          var py = oy - 44 + row * 12;
          for (var col = -1; col <= 1; col++) {
            var px = ox + col * 9 + (row % 2 === 1 ? 4 : 0);
            if (Math.abs(px - ox) < 15) {
              ctx.beginPath();
              ctx.arc(px, py, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
              ctx.stroke();
            }
          }
        }
        // Garras apoyadas
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(ox - 13, oy - 2); ctx.lineTo(ox - 16, oy + 5);
        ctx.moveTo(ox - 9, oy - 2);  ctx.lineTo(ox - 9, oy + 6);
        ctx.moveTo(ox + 9, oy - 2);  ctx.lineTo(ox + 9, oy + 6);
        ctx.moveTo(ox + 13, oy - 2); ctx.lineTo(ox + 16, oy + 5);
        ctx.stroke();
        ctx.restore();
      })();
    }

    // 2. CUERVO ESCULPIDO EN PIEDRA (posado a la derecha, mirando hacia el monumento)
    if (has("raven")) {
      (function () {
        var rx = pos.raven[0], ry = pos.raven[1];
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.32)";
        ctx.beginPath();
        ctx.ellipse(rx, ry + 2, 34, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        fillStoneSculpture(ctx, stoneCfg, tex, rx, ry - 48, 86, function () {
          ctx.beginPath();
          // Cola caída hacia abajo-derecha, espalda elegante, cabeza y pico hacia la izquierda
          ctx.moveTo(rx + 46, ry + 24);
          ctx.lineTo(rx + 60, ry + 14);
          ctx.bezierCurveTo(rx + 44, ry - 18, rx + 26, ry - 52, rx + 2, ry - 70);
          // Cabeza del cuervo
          ctx.bezierCurveTo(rx - 4, ry - 86, rx - 22, ry - 92, rx - 34, ry - 84);
          // Pico afilado hacia la izquierda
          ctx.lineTo(rx - 58, ry - 75);
          ctx.lineTo(rx - 36, ry - 68);
          // Garganta y pecho
          ctx.bezierCurveTo(rx - 34, ry - 48, rx - 24, ry - 18, rx - 6, ry - 4);
          ctx.lineTo(rx + 18, ry - 2);
          ctx.closePath();
        });

        // Detalles tallados del cuervo (ala plegada, ojo, patas y garras)
        ctx.save();
        ctx.strokeStyle = detailStroke;
        ctx.fillStyle = detailStroke;
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        // Ojo
        ctx.beginPath();
        ctx.arc(rx - 23, ry - 76, 3.2, 0, Math.PI * 2);
        ctx.fill();
        // Línea del pico
        ctx.beginPath();
        ctx.moveTo(rx - 55, ry - 75);
        ctx.lineTo(rx - 36, ry - 72);
        ctx.stroke();
        // Plumas del ala
        ctx.beginPath();
        ctx.moveTo(rx - 10, ry - 52);
        ctx.quadraticCurveTo(rx + 16, ry - 36, rx + 36, ry - 4);
        ctx.moveTo(rx - 2, ry - 42);
        ctx.quadraticCurveTo(rx + 16, ry - 26, rx + 30, ry + 2);
        ctx.moveTo(rx + 6, ry - 30);
        ctx.quadraticCurveTo(rx + 20, ry - 16, rx + 26, ry + 6);
        ctx.stroke();
        // Patas agarrando la piedra
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(rx - 4, ry - 4); ctx.lineTo(rx - 8, ry + 6);
        ctx.moveTo(rx + 8, ry - 2); ctx.lineTo(rx + 6, ry + 6);
        ctx.stroke();
        ctx.restore();
      })();
    }

    // 3. ANGELITO / QUERUBÍN ESCULPIDO EN PIEDRA (coronando la lápida)
    if (has("angel_statue")) {
      (function () {
        var ax = pos.angel[0], ay = pos.angel[1];
        // Sombra suave de contacto sobre el remate
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.beginPath();
        ctx.ellipse(ax, ay + 4, 62, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Alas desplegadas de piedra (detrás del cuerpo)
        for (var dir = -1; dir <= 1; dir += 2) {
          fillStoneSculpture(ctx, stoneCfg, tex, ax + dir * 48, ay - 38, 66, function () {
            ctx.beginPath();
            ctx.moveTo(ax + dir * 10, ay - 22);
            ctx.bezierCurveTo(ax + dir * 32, ay - 84, ax + dir * 82, ay - 92, ax + dir * 94, ay - 52);
            ctx.bezierCurveTo(ax + dir * 92, ay - 26, ax + dir * 68, ay - 10, ax + dir * 22, ay - 4);
            ctx.closePath();
          });
          // Plumas grabadas en cada ala
          ctx.save();
          ctx.strokeStyle = detailStroke;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(ax + dir * 24, ay - 36);
          ctx.quadraticCurveTo(ax + dir * 56, ay - 62, ax + dir * 82, ay - 50);
          ctx.moveTo(ax + dir * 24, ay - 24);
          ctx.quadraticCurveTo(ax + dir * 54, ay - 40, ax + dir * 76, ay - 32);
          ctx.moveTo(ax + dir * 22, ay - 14);
          ctx.quadraticCurveTo(ax + dir * 46, ay - 22, ax + dir * 62, ay - 18);
          ctx.stroke();
          ctx.restore();
        }

        // Nubecita y túnica esculpida apoyada en la cornisa
        fillStoneSculpture(ctx, stoneCfg, tex, ax, ay - 18, 68, function () {
          ctx.beginPath();
          ctx.moveTo(ax - 56, ay + 4);
          ctx.quadraticCurveTo(ax - 62, ay - 14, ax - 38, ay - 16);
          ctx.quadraticCurveTo(ax - 24, ay - 38, ax - 14, ay - 44);
          ctx.lineTo(ax + 14, ay - 44);
          ctx.quadraticCurveTo(ax + 24, ay - 38, ax + 38, ay - 16);
          ctx.quadraticCurveTo(ax + 62, ay - 14, ax + 56, ay + 4);
          ctx.quadraticCurveTo(ax, ay + 12, ax - 56, ay + 4);
          ctx.closePath();
        });

        // Cabeza del querubín con rizos tallados
        fillStoneSculpture(ctx, stoneCfg, tex, ax, ay - 58, 30, function () {
          ctx.beginPath();
          ctx.arc(ax, ay - 56, 20, 0, Math.PI * 2);
        });

        // Rizos, halo y manitas juntas en reposo
        ctx.save();
        ctx.strokeStyle = detailStroke;
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        // Aureola flotante grabada
        ctx.beginPath();
        ctx.ellipse(ax, ay - 84, 19, 5.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = highlightStroke;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(ax, ay - 85, 19, 5.5, 0, Math.PI, Math.PI * 2);
        ctx.stroke();

        // Carita serena dormida / clásica
        ctx.strokeStyle = detailStroke;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(ax - 6.5, ay - 56, 3.2, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ax + 6.5, ay - 56, 3.2, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
        // Pliegues de túnica y brazos descansando
        ctx.beginPath();
        ctx.moveTo(ax - 22, ay - 16);
        ctx.quadraticCurveTo(ax, ay - 26, ax + 22, ay - 16);
        ctx.moveTo(ax - 12, ay - 10);
        ctx.quadraticCurveTo(ax, ay - 4, ax + 12, ay - 10);
        ctx.stroke();
        ctx.restore();
      })();
    }

    // 4. RAMO DE FLORES DE PIEDRA TALLADO EN EL PEDESTAL (abajo a la izquierda)
    if (has("stone_bouquet")) {
      (function () {
        var bx = 186, by = 1094;
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.beginPath();
        ctx.ellipse(bx + 8, by + 6, 86, 14, -0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Hojas esculpidas radiando desde el ramo
        var leaves = [
          [-56, -24, -0.75], [-32, -48, -0.45], [8, -56, 0.15],
          [48, -36, 0.65], [64, -8, 1.05], [-64, 4, -1.2]
        ];
        for (var l = 0; l < leaves.length; l++) {
          (function (lv) {
            fillStoneSculpture(ctx, stoneCfg, tex, bx + lv[0], by + lv[1], 34, function () {
              ctx.save();
              ctx.translate(bx + lv[0], by + lv[1]);
              ctx.rotate(lv[2]);
              ctx.beginPath();
              ctx.ellipse(0, 0, 26, 11, 0, 0, Math.PI * 2);
              ctx.restore();
            });
          })(leaves[l]);
        }

        // 3 rosas esculpidas en piedra (central grande + 2 laterales)
        var roses = [
          { x: bx - 30, y: by - 16, r: 22 },
          { x: bx + 26, y: by - 20, r: 21 },
          { x: bx - 2,  y: by - 36, r: 27 }
        ];
        for (var ri = 0; ri < roses.length; ri++) {
          (function (ro) {
            fillStoneSculpture(ctx, stoneCfg, tex, ro.x, ro.y, ro.r + 6, function () {
              ctx.beginPath();
              ctx.arc(ro.x, ro.y, ro.r, 0, Math.PI * 2);
            });
            // Espiral de pétalos tallados
            ctx.save();
            ctx.strokeStyle = detailStroke;
            ctx.lineWidth = 2.1;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(ro.x, ro.y, ro.r * 0.68, 0.2, Math.PI * 1.75);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(ro.x, ro.y, ro.r * 0.36, 0.8, Math.PI * 2.2);
            ctx.stroke();
            ctx.restore();
          })(roses[ri]);
        }

        // Lazo / cinta de piedra cayendo sobre el borde del pedestal
        fillStoneSculpture(ctx, stoneCfg, tex, bx + 4, by + 6, 48, function () {
          ctx.beginPath();
          ctx.moveTo(bx - 28, by - 4);
          ctx.quadraticCurveTo(bx, by + 12, bx + 34, by - 4);
          ctx.lineTo(bx + 48, by + 22);
          ctx.lineTo(bx + 22, by + 16);
          ctx.lineTo(bx + 4, by + 8);
          ctx.lineTo(bx - 16, by + 22);
          ctx.lineTo(bx - 36, by + 14);
          ctx.closePath();
        });
      })();
    }

    // 5. VELA FIJA EN LA BASE (abajo a la derecha, portavelas de piedra + vela encendida)
    if (has("stone_candle")) {
      (function () {
        var cx = 732, cy = 1094;
        // Resplandor cálido suave sobre la piedra
        ctx.save();
        var glow = ctx.createRadialGradient(cx, cy - 118, 6, cx, cy - 110, 118);
        glow.addColorStop(0, "rgba(255, 206, 115, 0.48)");
        glow.addColorStop(0.45, "rgba(255, 168, 64, 0.16)");
        glow.addColorStop(1, "rgba(255, 150, 40, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy - 110, 118, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Portavelas circular tallado en la misma piedra
        fillStoneSculpture(ctx, stoneCfg, tex, cx, cy - 4, 46, function () {
          ctx.beginPath();
          ctx.moveTo(cx - 42, cy - 2);
          ctx.quadraticCurveTo(cx, cy - 12, cx + 42, cy - 2);
          ctx.lineTo(cx + 36, cy + 12);
          ctx.quadraticCurveTo(cx, cy + 18, cx - 36, cy + 12);
          ctx.closePath();
        });

        // Cuerpo de cera marfil con sombreado cilíndrico y gotas derretidas
        ctx.save();
        var waxGrad = ctx.createLinearGradient(cx - 24, cy - 96, cx + 24, cy - 96);
        waxGrad.addColorStop(0, "#f5efe0");
        waxGrad.addColorStop(0.55, "#e7dec8");
        waxGrad.addColorStop(1, "#bdb196");
        ctx.fillStyle = waxGrad;
        ctx.strokeStyle = "rgba(50, 42, 30, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(cx - 24, cy - 98, 48, 96, 6) : ctx.rect(cx - 24, cy - 98, 48, 96);
        ctx.fill();
        ctx.stroke();

        // Cera derretida cayendo por el borde superior
        ctx.fillStyle = "#faf5e8";
        ctx.beginPath();
        ctx.moveTo(cx - 24, cy - 92);
        ctx.bezierCurveTo(cx - 16, cy - 72, cx - 8, cy - 64, cx - 6, cy - 86);
        ctx.bezierCurveTo(cx, cy - 78, cx + 8, cy - 56, cx + 12, cy - 84);
        ctx.bezierCurveTo(cx + 18, cy - 76, cx + 22, cy - 86, cx + 24, cy - 92);
        ctx.lineTo(cx + 24, cy - 98);
        ctx.lineTo(cx - 24, cy - 98);
        ctx.closePath();
        ctx.fill();

        // Mecha
        ctx.strokeStyle = "#2b2118";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 98);
        ctx.lineTo(cx, cy - 108);
        ctx.stroke();

        // Llama exterior dorada + núcleo blanco cálido
        var flameGrad = ctx.createLinearGradient(cx, cy - 144, cx, cy - 105);
        flameGrad.addColorStop(0, "#fff8d6");
        flameGrad.addColorStop(0.45, "#ffbd4a");
        flameGrad.addColorStop(1, "#e86e1c");
        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 144);
        ctx.bezierCurveTo(cx + 15, cy - 124, cx + 14, cy - 108, cx, cy - 105);
        ctx.bezierCurveTo(cx - 14, cy - 108, cx - 15, cy - 124, cx, cy - 144);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#fffdf0";
        ctx.beginPath();
        ctx.moveTo(cx, cy - 130);
        ctx.bezierCurveTo(cx + 6, cy - 120, cx + 5, cy - 110, cx, cy - 109);
        ctx.bezierCurveTo(cx - 5, cy - 110, cx - 6, cy - 120, cx, cy - 130);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      })();
    }
  }

  global.StoneEngine = {
    WIDTH: W,
    HEIGHT: H,
    renderTombstone: renderTombstone
  };
})(window);
