/* Generador de códigos QR 100% offline (ISO/IEC 18004, Byte Mode, ECC Level M, Versiones 1-10) */
(function (global) {
  "use strict";

  // Galois Field GF(256) tables with primitive polynomial 0x11D
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) {
      EXP[j] = EXP[j - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      var factor = EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    var gen = rsGeneratorPoly(ecLen);
    var res = data.slice();
    for (var i = 0; i < ecLen; i++) res.push(0);
    for (var j = 0; j < data.length; j++) {
      var coef = res[j];
      if (coef !== 0) {
        for (var k = 0; k < gen.length; k++) {
          res[j + k] ^= gfMul(gen[k], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Version tables for ECC Level M (versions 1..10):
  // [totalCodewords, ecPerBlock, [[numBlocks, dataCodewordsPerBlock], ...], alignmentCenters]
  var VERSION_M = {
    1:  [26,  10, [[1, 16]], []],
    2:  [44,  16, [[1, 28]], [6, 18]],
    3:  [70,  26, [[1, 44]], [6, 22]],
    4:  [100, 18, [[2, 32]], [6, 26]],
    5:  [134, 24, [[2, 43]], [6, 30]],
    6:  [172, 16, [[4, 27]], [6, 34]],
    7:  [196, 18, [[4, 31]], [6, 22, 38]],
    8:  [242, 22, [[2, 38], [2, 39]], [6, 24, 42]],
    9:  [292, 22, [[3, 36], [2, 37]], [6, 26, 46]],
    10: [346, 26, [[4, 43], [1, 44]], [6, 28, 50]]
  };

  // Precomputed 15-bit format info for ECC Level M (00) + mask 0..7
  var FORMAT_INFO_M = [
    0x5412, 0x5125, 0x5e7c, 0x5b4b,
    0x45f9, 0x40ce, 0x4f97, 0x4aa0
  ];

  // 18-bit version info for versions 7..10
  var VERSION_INFO = {
    7: 0x07c94,
    8: 0x085bc,
    9: 0x09a99,
    10: 0x0a4d3
  };

  function toUtf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function pickVersion(byteLen) {
    for (var v = 1; v <= 10; v++) {
      var spec = VERSION_M[v];
      var totalData = 0;
      for (var i = 0; i < spec[2].length; i++) {
        totalData += spec[2][i][0] * spec[2][i][1];
      }
      var countBits = v <= 9 ? 8 : 16;
      var capacityBits = totalData * 8;
      var neededBits = 4 + countBits + byteLen * 8;
      if (neededBits <= capacityBits) return v;
    }
    return 10;
  }

  function buildCodewords(bytes, version) {
    var spec = VERSION_M[version];
    var ecPerBlock = spec[1];
    var groups = spec[2];
    var totalData = 0;
    for (var g = 0; g < groups.length; g++) {
      totalData += groups[g][0] * groups[g][1];
    }

    // Build bitstream
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) {
        bits.push((val >> i) & 1);
      }
    }

    pushBits(0x4, 4); // Byte mode indicator
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }

    var capBits = totalData * 8;
    var term = Math.min(4, capBits - bits.length);
    for (var t = 0; t < term; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    var dataCodewords = [];
    for (var b = 0; b < bits.length; b += 8) {
      var val = 0;
      for (var k = 0; k < 8; k++) val = (val << 1) | bits[b + k];
      dataCodewords.push(val);
    }
    var padBytes = [0xec, 0x11];
    var pIdx = 0;
    while (dataCodewords.length < totalData) {
      dataCodewords.push(padBytes[pIdx & 1]);
      pIdx++;
    }

    // Split into blocks and compute RS ECC
    var dataBlocks = [];
    var ecBlocks = [];
    var offset = 0;
    for (var gr = 0; gr < groups.length; gr++) {
      var numBlocks = groups[gr][0];
      var dataLen = groups[gr][1];
      for (var nb = 0; nb < numBlocks; nb++) {
        var blk = dataCodewords.slice(offset, offset + dataLen);
        offset += dataLen;
        dataBlocks.push(blk);
        ecBlocks.push(rsRemainder(blk, ecPerBlock));
      }
    }

    // Interleave data codewords, then EC codewords
    var result = [];
    var maxDataLen = 0;
    for (var d = 0; d < dataBlocks.length; d++) {
      if (dataBlocks[d].length > maxDataLen) maxDataLen = dataBlocks[d].length;
    }
    for (var col = 0; col < maxDataLen; col++) {
      for (var r = 0; r < dataBlocks.length; r++) {
        if (col < dataBlocks[r].length) result.push(dataBlocks[r][col]);
      }
    }
    for (var ecCol = 0; ecCol < ecPerBlock; ecCol++) {
      for (var r2 = 0; r2 < ecBlocks.length; r2++) {
        result.push(ecBlocks[r2][ecCol]);
      }
    }
    return result;
  }

  function makeMatrix(version, codewords) {
    var size = version * 4 + 17;
    var mat = [];
    var isFunc = [];
    for (var y = 0; y < size; y++) {
      mat.push(new Array(size));
      isFunc.push(new Array(size));
      for (var x = 0; x < size; x++) {
        mat[y][x] = 0;
        isFunc[y][x] = false;
      }
    }

    function setFunc(r, c, dark) {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mat[r][c] = dark ? 1 : 0;
        isFunc[r][c] = true;
      }
    }

    function drawFinder(top, left) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var r = top + dr;
          var c = left + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          var dark =
            (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
            (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          setFunc(r, c, dark);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (var i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    var centers = VERSION_M[version][3];
    for (var a = 0; a < centers.length; a++) {
      for (var b = 0; b < centers.length; b++) {
        var cr = centers[a];
        var cc = centers[b];
        if (isFunc[cr][cc]) continue;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            var d = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(cr + dr, cc + dc, d !== 1);
          }
        }
      }
    }

    // Reserve format info areas & dark module
    for (var f = 0; f <= 8; f++) {
      if (!isFunc[8][f]) setFunc(8, f, false);
      if (!isFunc[f][8]) setFunc(f, 8, false);
    }
    for (var f2 = 0; f2 < 8; f2++) {
      setFunc(8, size - 1 - f2, false);
      setFunc(size - 1 - f2, 8, false);
    }
    setFunc(size - 8, 8, true); // dark module

    // Version info for >= 7
    if (version >= 7 && VERSION_INFO[version]) {
      var vBits = VERSION_INFO[version];
      for (var vb = 0; vb < 18; vb++) {
        var bit = ((vBits >> vb) & 1) === 1;
        var row = Math.floor(vb / 3);
        var col = size - 11 + (vb % 3);
        setFunc(row, col, bit);
        setFunc(col, row, bit);
      }
    }

    // Place data bits in upward/downward zig-zag
    var bitIdx = 0;
    var totalBits = codewords.length * 8;
    var upward = true;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var step = 0; step < size; step++) {
        var r = upward ? size - 1 - step : step;
        for (var dx = 0; dx < 2; dx++) {
          var c = right - dx;
          if (!isFunc[r][c]) {
            var darkBit = 0;
            if (bitIdx < totalBits) {
              darkBit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            mat[r][c] = darkBit;
          }
        }
      }
      upward = !upward;
    }

    // Evaluate masks 0..7 and pick lowest penalty
    var maskFns = [
      function (r, c) { return (r + c) % 2 === 0; },
      function (r, c) { return r % 2 === 0; },
      function (r, c) { return c % 3 === 0; },
      function (r, c) { return (r + c) % 3 === 0; },
      function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
      function (r, c) { return ((r * c) % 2) + ((r * c) % 3) === 0; },
      function (r, c) { return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; },
      function (r, c) { return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; }
    ];

    function applyFormat(grid, maskId) {
      var fmt = FORMAT_INFO_M[maskId];
      // Bits 0..5 -> (8,0..5), bit 6 -> (8,7), bit 7 -> (8,8), bit 8 -> (7,8), bits 9..14 -> (5..0, 8)
      var coords1 = [
        [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
        [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
      ];
      var coords2 = [
        [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8],
        [size - 5, 8], [size - 6, 8], [size - 7, 8],
        [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5],
        [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
      ];
      for (var b = 0; b < 15; b++) {
        var val = (fmt >> (14 - b)) & 1;
        grid[coords1[b][0]][coords1[b][1]] = val;
        grid[coords2[b][0]][coords2[b][1]] = val;
      }
    }

    function penalty(grid) {
      var p = 0;
      // Rule 1: consecutive modules in row/col
      for (var r = 0; r < size; r++) {
        var runR = 1, runC = 1;
        for (var c = 1; c < size; c++) {
          if (grid[r][c] === grid[r][c - 1]) {
            runR++;
            if (runR === 5) p += 3;
            else if (runR > 5) p += 1;
          } else runR = 1;
          if (grid[c][r] === grid[c - 1][r]) {
            runC++;
            if (runC === 5) p += 3;
            else if (runC > 5) p += 1;
          } else runC = 1;
        }
      }
      // Rule 2: 2x2 blocks
      for (var r2 = 0; r2 < size - 1; r2++) {
        for (var c2 = 0; c2 < size - 1; c2++) {
          var v = grid[r2][c2];
          if (v === grid[r2][c2 + 1] && v === grid[r2 + 1][c2] && v === grid[r2 + 1][c2 + 1]) {
            p += 3;
          }
        }
      }
      // Rule 4: dark ratio
      var dark = 0;
      for (var r3 = 0; r3 < size; r3++) {
        for (var c3 = 0; c3 < size; c3++) dark += grid[r3][c3];
      }
      var pct = Math.abs((dark * 100) / (size * size) - 50);
      p += Math.floor(pct / 5) * 10;
      return p;
    }

    var bestGrid = null;
    var bestScore = Infinity;
    for (var m = 0; m < 8; m++) {
      var candidate = [];
      for (var rr = 0; rr < size; rr++) {
        candidate.push(mat[rr].slice());
        for (var cc = 0; cc < size; cc++) {
          if (!isFunc[rr][cc] && maskFns[m](rr, cc)) {
            candidate[rr][cc] ^= 1;
          }
        }
      }
      applyFormat(candidate, m);
      var sc = penalty(candidate);
      if (sc < bestScore) {
        bestScore = sc;
        bestGrid = candidate;
      }
    }
    return bestGrid;
  }

  function generateMatrix(text) {
    var bytes = toUtf8Bytes(text || "http://localhost:8080");
    var version = pickVersion(bytes.length);
    var codewords = buildCodewords(bytes, version);
    return makeMatrix(version, codewords);
  }

  function renderToCanvas(canvas, text, opts) {
    opts = opts || {};
    var matrix = generateMatrix(text);
    var quiet = opts.quiet !== undefined ? opts.quiet : 4;
    var fg = opts.fg || "#141414";
    var bg = opts.bg || "#ffffff";
    var totalModules = matrix.length + quiet * 2;
    var targetSize = opts.size || 240;
    var scale = Math.max(2, Math.floor(targetSize / totalModules));
    var pxSize = totalModules * scale;

    canvas.width = pxSize;
    canvas.height = pxSize;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, pxSize, pxSize);
    ctx.fillStyle = fg;

    for (var r = 0; r < matrix.length; r++) {
      for (var c = 0; c < matrix.length; c++) {
        if (matrix[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return canvas;
  }

  global.OfflineQR = {
    generateMatrix: generateMatrix,
    renderToCanvas: renderToCanvas
  };
})(window);
