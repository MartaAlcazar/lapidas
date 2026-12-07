/* Lógica principal de la aplicación: Editor, Cementerio en directo, Votaciones y Estudio de Impresión */
(function () {
  "use strict";

  var PRESETS = window.LAPIDAS_PRESETS;
  var Engine = window.StoneEngine;
  var Printer = window.PrintProcessor;
  var QR = window.OfflineQR;

  // ==================== ESTADO GLOBAL ====================
  var state = {
    view: "editor",
    projectorMode: false,
    serverInfo: {
      ips: ["127.0.0.1"],
      activeIp: "127.0.0.1",
      port: 8080,
      joinUrl: window.location.origin,
      settings: {
        partyTitle: "El Cementerio de la Fiesta",
        partySubtitle: "Diseña tu última morada con estilo",
        partyDate: String(new Date().getFullYear())
      }
    },
    tombstones: [],
    knownIds: {},
    firstLoadDone: false,

    // Estado del editor
    design: {
      header: "AQUÍ YACE",
      name: "",
      dates: "1992 — Todavía coleando",
      epitaph: "«Os dije que no me encontraba bien.»",
      cause: "",
      shape: "arch",
      stone: "carrara",
      font: "cinzel",
      engraving: "chiseled",
      border: "double",
      ornament: "laurel",
      moss: 22,
      cracks: 18,
      photoFilter: "sepia",
      photoZoom: 100,
      photoOffsetY: 0,
      hasPhoto: false
    },
    photoImg: null,
    inspireCat: "humor",

    // Estado del cementerio
    cemeterySort: "newest",
    showPodium: false,
    detailId: null,
    myVotes: loadMyVotes(),

    // Estado del taller de impresión
    printFilter: "all",
    printFormat: "thermal58",
    selectedIds: {},
    previewId: null,
    thermal: {
      ditherMode: "atkinson",
      contrast: 1.32,
      brightness: 12,
      showHeader: true,
      showCutLine: true
    }
  };

  function loadMyVotes() {
    try {
      return JSON.parse(localStorage.getItem("lapidas_my_votes_v1") || "{}");
    } catch (e) {
      return {};
    }
  }

  function saveMyVotes() {
    try {
      localStorage.setItem("lapidas_my_votes_v1", JSON.stringify(state.myVotes));
    } catch (e) {}
  }

  function hasVoted(id, kind) {
    return Boolean(state.myVotes[id + ":" + kind]);
  }

  function setVoted(id, kind, val) {
    if (val) state.myVotes[id + ":" + kind] = true;
    else delete state.myVotes[id + ":" + kind];
    saveMyVotes();
  }

  // ==================== UTILIDADES ====================
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function randomOf(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  var toastTimer = null;
  function showToast(msg, duration) {
    var el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.hidden = true;
    }, duration || 3000);
  }

  function downloadDataUrl(dataUrl, filename) {
    var a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // ==================== NAVEGACIÓN ====================
  function setView(viewName, pushUrl) {
    state.view = viewName;
    if (viewName !== "cemetery" && state.projectorMode) {
      toggleProjectorMode(false);
    }

    document.querySelectorAll(".view").forEach(function (v) {
      v.classList.toggle("active", v.id === "view-" + viewName);
    });
    document.querySelectorAll(".nav-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.view === viewName);
    });

    if (pushUrl !== false && window.history && window.history.replaceState) {
      var targetPath = viewName === "editor" ? "/" : viewName === "cemetery" ? "/cementerio" : "/imprimir";
      if (window.location.pathname !== targetPath) {
        window.history.replaceState({}, "", targetPath);
      }
    }

    if (viewName === "cemetery") {
      renderCemetery();
    } else if (viewName === "print") {
      renderHostBar();
      renderPrintQueue();
      updatePrintPreview();
    } else {
      renderEditorPreview();
    }
  }

  function initRouteFromPath() {
    var p = window.location.pathname.toLowerCase();
    if (p.indexOf("/cementerio") === 0) {
      setView("cemetery", false);
    } else if (p.indexOf("/proyector") === 0) {
      setView("cemetery", false);
      toggleProjectorMode(true);
    } else if (p.indexOf("/imprimir") === 0) {
      setView("print", false);
    } else {
      setView("editor", false);
    }
  }

  // ==================== API & SINCRONIZACIÓN ====================
  async function fetchServerInfo() {
    try {
      var res = await fetch("/api/info");
      if (!res.ok) return;
      var data = await res.json();
      state.serverInfo = data;
      applyPartySettings();
      renderHostBar();
      renderAllQRs();
    } catch (e) {}
  }

  function getHostPin() {
    try {
      return sessionStorage.getItem("lapidas_host_pin") || "";
    } catch (e) {
      return "";
    }
  }

  function setHostPin(pin) {
    try {
      sessionStorage.setItem("lapidas_host_pin", pin || "");
    } catch (e) {}
  }

  async function hostFetch(url, options) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    var pin = getHostPin();
    if (pin) headers["x-host-pin"] = pin;
    var res = await fetch(url, Object.assign({}, options, { headers: headers }));
    if (res.status === 401) {
      var entered = window.prompt("Esta acción requiere el PIN de anfitrión:");
      if (!entered) return res;
      setHostPin(entered.trim());
      headers["x-host-pin"] = entered.trim();
      res = await fetch(url, Object.assign({}, options, { headers: headers }));
      if (res.status === 401) {
        setHostPin("");
        showToast("🔒 PIN incorrecto");
      }
    }
    return res;
  }

  function shareOnWhatsApp() {
    var url = state.serverInfo.joinUrl || window.location.origin;
    var title = (state.serverInfo.settings && state.serverInfo.settings.partyTitle) || "El Cementerio de la Fiesta";
    var text = "🪦 ¡Entra en " + title + " y diseña tu propia lápida para imprimirla en la fiesta! " + url;
    window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  }

  async function fetchTombstones(silent) {
    try {
      var res = await fetch("/api/tombstones");
      if (!res.ok) return;
      var data = await res.json();
      var list = data.tombstones || [];

      // Detect new arrivals during party
      var newlyArrived = [];
      for (var i = 0; i < list.length; i++) {
        if (!state.knownIds[list[i].id]) {
          state.knownIds[list[i].id] = true;
          if (state.firstLoadDone) newlyArrived.push(list[i]);
        }
      }
      state.firstLoadDone = true;

      var prevHash = JSON.stringify(state.tombstones);
      var nextHash = JSON.stringify(list);
      state.tombstones = list;
      updateBadges();

      if (newlyArrived.length > 0 && !silent) {
        var latest = newlyArrived[0];
        var who = (latest.design && latest.design.name) || latest.author || "Un invitado";
        showToast("🪦 Nueva lápida en el cementerio: " + who);
      }

      if (prevHash !== nextHash) {
        if (state.view === "cemetery") renderCemetery();
        if (state.view === "print") {
          renderPrintQueue();
          if (!state.previewId && list.length > 0) {
            state.previewId = list[0].id;
            updatePrintPreview();
          }
        }
        if (state.detailId) openDetailModal(state.detailId);
      }
    } catch (e) {}
  }

  function applyPartySettings() {
    var s = state.serverInfo.settings || {};
    var title = s.partyTitle || "El Cementerio de la Fiesta";
    $("nav-party-title").textContent = title;
    $("cemetery-title").textContent = title;
    document.title = title + " — Taller de Lápidas";

    var inpTitle = $("inp-party-title");
    var inpDate = $("inp-party-date");
    if (document.activeElement !== inpTitle) inpTitle.value = title;
    if (document.activeElement !== inpDate) inpDate.value = s.partyDate || "";
  }

  function updateBadges() {
    var total = state.tombstones.length;
    var pending = state.tombstones.filter(function (t) { return !t.printed; }).length;
    $("badge-count").textContent = String(total);
    var pBadge = $("badge-pending");
    pBadge.textContent = String(pending);
    pBadge.hidden = pending === 0;
  }

  function renderAllQRs() {
    var url = state.serverInfo.joinUrl || window.location.origin;
    if ($("modal-qr-canvas")) {
      QR.renderToCanvas($("modal-qr-canvas"), url, { size: 240 });
      $("modal-qr-url").textContent = url;
    }
    if ($("projector-qr-canvas")) {
      QR.renderToCanvas($("projector-qr-canvas"), url, { size: 150 });
      $("projector-url").textContent = url;
    }
    if ($("host-qr-canvas")) {
      QR.renderToCanvas($("host-qr-canvas"), url, { size: 130 });
    }
  }

  // ==================== VISTA 1: EDITOR ====================
  var renderQueued = false;
  function renderEditorPreview() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(function () {
      renderQueued = false;
      var canvas = $("tombstone-canvas");
      Engine.renderTombstone(canvas, state.design, state.photoImg, { transparentBg: false });
    });
  }

  function buildEditorControls() {
    // Header quick chips
    var hRow = $("header-chips");
    hRow.innerHTML = "";
    PRESETS.headers.forEach(function (h) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (state.design.header === h ? " active" : "");
      b.textContent = h;
      b.addEventListener("click", function () {
        state.design.header = h;
        $("inp-header").value = h;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      hRow.appendChild(b);
    });

    // Shapes
    var shapeGrid = $("shape-grid");
    shapeGrid.innerHTML = "";
    PRESETS.shapes.forEach(function (sh) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "opt-card";
      b.dataset.shape = sh.id;
      b.innerHTML = '<span class="opt-icon">' + sh.icon + "</span><span>" + sh.label + "</span>";
      b.addEventListener("click", function () {
        state.design.shape = sh.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      shapeGrid.appendChild(b);
    });

    // Stones
    var stoneGrid = $("stone-grid");
    stoneGrid.innerHTML = "";
    PRESETS.stones.forEach(function (st) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "stone-card";
      b.dataset.stone = st.id;
      b.innerHTML = '<span class="stone-swatch" style="background:' + st.swatch + '"></span><span>' + st.label + "</span>";
      b.addEventListener("click", function () {
        state.design.stone = st.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      stoneGrid.appendChild(b);
    });

    // Borders
    var borderGrid = $("border-grid");
    borderGrid.innerHTML = "";
    PRESETS.borders.forEach(function (br) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "opt-card";
      b.dataset.border = br.id;
      b.innerHTML = "<span>" + br.label + "</span>";
      b.addEventListener("click", function () {
        state.design.border = br.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      borderGrid.appendChild(b);
    });

    // Fonts
    var fontGrid = $("font-grid");
    fontGrid.innerHTML = "";
    PRESETS.fonts.forEach(function (fn) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "opt-card";
      b.dataset.font = fn.id;
      b.innerHTML = '<span style="font-family:' + fn.titleFamily + ';font-size:15px;">Aa</span><span>' + fn.label + "</span>";
      b.addEventListener("click", function () {
        state.design.font = fn.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      fontGrid.appendChild(b);
    });

    // Engravings
    var engGrid = $("engraving-grid");
    engGrid.innerHTML = "";
    PRESETS.engravings.forEach(function (eg) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "opt-card";
      b.dataset.engraving = eg.id;
      b.innerHTML = "<span>" + eg.label + "</span>";
      b.addEventListener("click", function () {
        state.design.engraving = eg.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      engGrid.appendChild(b);
    });

    // Ornaments
    var ornGrid = $("ornament-grid");
    ornGrid.innerHTML = "";
    PRESETS.ornaments.forEach(function (or) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "opt-card";
      b.dataset.ornament = or.id;
      b.innerHTML = '<span class="opt-icon">' + or.icon + "</span><span>" + or.label + "</span>";
      b.addEventListener("click", function () {
        state.design.ornament = or.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      ornGrid.appendChild(b);
    });

    // Photo filter chips
    var pfRow = $("photo-filter-chips");
    pfRow.innerHTML = "";
    PRESETS.photoFilters.forEach(function (pf) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.pfilter = pf.id;
      b.textContent = pf.label;
      b.addEventListener("click", function () {
        state.design.photoFilter = pf.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      pfRow.appendChild(b);
    });

    renderInspireList();
    syncEditorInputsFromState();
    syncEditorActiveButtons();
  }

  function syncEditorInputsFromState() {
    var d = state.design;
    $("inp-header").value = d.header;
    $("inp-name").value = d.name;
    $("inp-dates").value = d.dates;
    $("inp-epitaph").value = d.epitaph;
    $("inp-cause").value = d.cause;
    $("rng-moss").value = d.moss;
    $("val-moss").textContent = d.moss + "%";
    $("rng-cracks").value = d.cracks;
    $("val-cracks").textContent = d.cracks + "%";
    $("rng-photo-zoom").value = d.photoZoom;
    $("val-photo-zoom").textContent = d.photoZoom + "%";
    $("rng-photo-y").value = d.photoOffsetY;
    $("val-photo-y").textContent = String(d.photoOffsetY);
  }

  function syncEditorActiveButtons() {
    var d = state.design;
    document.querySelectorAll("#header-chips .chip").forEach(function (el) {
      el.classList.toggle("active", el.textContent === d.header);
    });
    document.querySelectorAll("[data-shape]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.shape === d.shape);
    });
    document.querySelectorAll("[data-stone]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.stone === d.stone);
    });
    document.querySelectorAll("[data-border]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.border === d.border);
    });
    document.querySelectorAll("[data-font]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.font === d.font);
    });
    document.querySelectorAll("[data-engraving]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.engraving === d.engraving);
    });
    document.querySelectorAll("[data-ornament]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.ornament === d.ornament);
    });
    document.querySelectorAll("[data-pfilter]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.pfilter === d.photoFilter);
    });
  }

  function renderInspireList() {
    var list = PRESETS.epitaphs[state.inspireCat] || [];
    var container = $("inspire-list");
    container.innerHTML = "";
    list.forEach(function (txt) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "inspire-item";
      b.textContent = txt;
      b.addEventListener("click", function () {
        state.design.epitaph = txt;
        $("inp-epitaph").value = txt;
        renderEditorPreview();
      });
      container.appendChild(b);
    });
  }

  function bindEditorEvents() {
    // Editor tabs
    document.querySelectorAll(".etab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var target = tab.dataset.etab;
        document.querySelectorAll(".etab").forEach(function (t) {
          t.classList.toggle("active", t === tab);
        });
        document.querySelectorAll(".epanel").forEach(function (p) {
          p.classList.toggle("active", p.id === "epanel-" + target);
        });
      });
    });

    // Text inputs
    $("inp-header").addEventListener("input", function (e) {
      state.design.header = e.target.value;
      syncEditorActiveButtons();
      renderEditorPreview();
    });
    $("inp-name").addEventListener("input", function (e) {
      state.design.name = e.target.value;
      renderEditorPreview();
    });
    $("inp-dates").addEventListener("input", function (e) {
      state.design.dates = e.target.value;
      renderEditorPreview();
    });
    $("inp-epitaph").addEventListener("input", function (e) {
      state.design.epitaph = e.target.value;
      renderEditorPreview();
    });
    $("inp-cause").addEventListener("input", function (e) {
      state.design.cause = e.target.value;
      renderEditorPreview();
    });

    // Inspiration controls
    $("btn-inspire-epitaph").addEventListener("click", function () {
      var drawer = $("inspire-drawer");
      drawer.hidden = !drawer.hidden;
    });

    document.querySelectorAll("#inspire-cats .chip").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.inspireCat = btn.dataset.cat;
        document.querySelectorAll("#inspire-cats .chip").forEach(function (c) {
          c.classList.toggle("active", c === btn);
        });
        renderInspireList();
      });
    });

    $("btn-random-cause").addEventListener("click", function () {
      var c = randomOf(PRESETS.causes);
      state.design.cause = c;
      $("inp-cause").value = c;
      renderEditorPreview();
    });

    $("btn-random-date").addEventListener("click", function () {
      var dt = randomOf(PRESETS.sampleDates);
      state.design.dates = dt;
      $("inp-dates").value = dt;
      renderEditorPreview();
    });

    // Sliders
    $("rng-moss").addEventListener("input", function (e) {
      state.design.moss = Number(e.target.value);
      $("val-moss").textContent = state.design.moss + "%";
      renderEditorPreview();
    });
    $("rng-cracks").addEventListener("input", function (e) {
      state.design.cracks = Number(e.target.value);
      $("val-cracks").textContent = state.design.cracks + "%";
      renderEditorPreview();
    });

    // Photo upload
    $("inp-photo").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          state.photoImg = img;
          state.design.hasPhoto = true;
          $("photo-controls").hidden = false;
          $("btn-remove-photo").hidden = false;
          renderEditorPreview();
          showToast("📷 Retrato incrustado en el medallón de porcelana");
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    $("btn-remove-photo").addEventListener("click", function () {
      state.photoImg = null;
      state.design.hasPhoto = false;
      $("inp-photo").value = "";
      $("photo-controls").hidden = true;
      $("btn-remove-photo").hidden = true;
      renderEditorPreview();
    });

    $("rng-photo-zoom").addEventListener("input", function (e) {
      state.design.photoZoom = Number(e.target.value);
      $("val-photo-zoom").textContent = state.design.photoZoom + "%";
      renderEditorPreview();
    });

    $("rng-photo-y").addEventListener("input", function (e) {
      state.design.photoOffsetY = Number(e.target.value);
      $("val-photo-y").textContent = String(state.design.photoOffsetY);
      renderEditorPreview();
    });

    // Surprise me button
    $("btn-surprise").addEventListener("click", function () {
      var allEpitaphs = [].concat(
        PRESETS.epitaphs.humor,
        PRESETS.epitaphs.fiesta,
        PRESETS.epitaphs.dramatico,
        PRESETS.epitaphs.solemne
      );
      state.design.header = randomOf(PRESETS.headers);
      state.design.dates = randomOf(PRESETS.sampleDates);
      state.design.epitaph = randomOf(allEpitaphs);
      state.design.cause = randomOf(PRESETS.causes);
      state.design.shape = randomOf(PRESETS.shapes).id;
      state.design.stone = randomOf(PRESETS.stones).id;
      state.design.font = randomOf(PRESETS.fonts).id;
      state.design.ornament = randomOf(PRESETS.ornaments.filter(function (o) { return o.id !== "none"; })).id;
      state.design.border = randomOf(["double", "victorian", "simple"]);
      state.design.engraving = randomOf(["chiseled", "chiseled", "gold"]);
      state.design.moss = Math.floor(Math.random() * 48);
      state.design.cracks = Math.floor(Math.random() * 42);
      syncEditorInputsFromState();
      syncEditorActiveButtons();
      renderEditorPreview();
      showToast("🎲 Lápida aleatoria esculpida");
    });

    // Local draft download
    $("btn-download-draft").addEventListener("click", function () {
      var canvas = $("tombstone-canvas");
      Engine.renderTombstone(canvas, state.design, state.photoImg, { transparentBg: false });
      var slug = (state.design.name || "mi-lapida").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      downloadDataUrl(canvas.toDataURL("image/png"), "lapida-" + slug + ".png");
      showToast("⬇ Imagen guardada en tu dispositivo");
    });

    // Publish to server
    $("btn-publish").addEventListener("click", publishTombstone);
  }

  async function publishTombstone() {
    var name = (state.design.name || "").trim();
    if (!name) {
      showToast("✍️ Escribe primero un nombre para grabar en la piedra");
      // Switch to text tab and focus name
      document.querySelector('.etab[data-etab="text"]').click();
      $("inp-name").focus();
      return;
    }

    var btn = $("btn-publish");
    btn.disabled = true;
    btn.textContent = "⏳ Grabando en piedra...";

    try {
      // Export transparent PNG so it looks crisp on dark cemetery AND clean white thermal paper!
      var off = document.createElement("canvas");
      Engine.renderTombstone(off, state.design, state.photoImg, { transparentBg: true });
      var dataUrl = off.toDataURL("image/png");

      var res = await fetch("/api/tombstones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author: name,
          design: state.design,
          imageDataUrl: dataUrl
        })
      });

      if (!res.ok) {
        throw new Error("Error del servidor");
      }

      var result = await res.json();
      var saved = result.tombstone;
      state.knownIds[saved.id] = true;
      await fetchTombstones(true);

      // Show success modal
      $("published-thumb").src = saved.imageUrl;
      $("btn-after-download").href = saved.imageUrl;
      $("btn-after-download").download = "lapida-" + (saved.number || 1) + ".png";
      $("modal-published").hidden = false;
    } catch (err) {
      showToast("❌ No se pudo guardar la lápida. Revisa la conexión Wi-Fi.");
    } finally {
      btn.disabled = false;
      btn.textContent = "🪦 Colocar en el Cementerio";
    }
  }

  // ==================== VISTA 2: CEMENTERIO EN DIRECTO ====================
  function totalVotes(t) {
    var v = t.votes || {};
    return (v.graciosa || 0) + (v.dramatica || 0) + (v.poetica || 0);
  }

  function renderCemetery() {
    var list = state.tombstones.slice();
    var totalCandles = 0;
    var totalFlowers = 0;
    list.forEach(function (t) {
      totalCandles += (t.reactions && t.reactions.candles) || 0;
      totalFlowers += (t.reactions && t.reactions.flowers) || 0;
    });

    $("cemetery-stats").innerHTML =
      "<span>🪦 " + list.length + (list.length === 1 ? " lápida" : " lápidas") + "</span> · " +
      "<span>🕯️ " + totalCandles + " velas</span> · " +
      "<span>🌹 " + totalFlowers + " flores</span>";

    $("cemetery-empty").hidden = list.length > 0;

    // Sort
    if (state.cemeterySort === "votes") {
      list.sort(function (a, b) { return totalVotes(b) - totalVotes(a); });
    } else if (state.cemeterySort === "candles") {
      list.sort(function (a, b) {
        return ((b.reactions && b.reactions.candles) || 0) - ((a.reactions && a.reactions.candles) || 0);
      });
    } else {
      list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    }

    if (state.showPodium) {
      renderPodium();
    }

    var grid = $("cemetery-grid");
    grid.innerHTML = "";

    list.forEach(function (t) {
      var card = document.createElement("article");
      card.className = "tomb-card";

      var name = (t.design && t.design.name) || t.author || "Anónimo";
      var num = "#" + String(t.number || 1).padStart(3, "0");
      var r = t.reactions || {};
      var v = t.votes || {};

      card.innerHTML =
        '<div class="tomb-card-art" data-open="' + escapeHtml(t.id) + '">' +
          '<span class="tomb-num-pill">' + num + "</span>" +
          '<img src="' + escapeHtml(t.imageUrl) + '" alt="' + escapeHtml(name) + '" loading="lazy" />' +
        "</div>" +
        '<div class="tomb-card-body">' +
          '<div class="tomb-card-name">' + escapeHtml(name) + "</div>" +
          '<div class="react-row">' +
            reactButtonHtml(t.id, "candles", "🕯️", r.candles || 0, "Encender vela") +
            reactButtonHtml(t.id, "flowers", "🌹", r.flowers || 0, "Dejar flor") +
            reactButtonHtml(t.id, "graciosa", "😂", v.graciosa || 0, "Más graciosa") +
            reactButtonHtml(t.id, "dramatica", "🎭", v.dramatica || 0, "Más dramática") +
            reactButtonHtml(t.id, "poetica", "✍️", v.poetica || 0, "Mejor epitafio") +
          "</div>" +
        "</div>";

      card.querySelector("[data-open]").addEventListener("click", function () {
        openDetailModal(t.id);
      });

      card.querySelectorAll(".react-btn").forEach(function (btn) {
        btn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          toggleReaction(t.id, btn.dataset.kind);
        });
      });

      grid.appendChild(card);
    });
  }

  function reactButtonHtml(id, kind, icon, count, title) {
    var activeClass = hasVoted(id, kind) ? " voted" : "";
    return (
      '<button type="button" class="react-btn' + activeClass + '" data-kind="' + kind + '" title="' + title + '">' +
        "<span>" + icon + "</span><span>" + count + "</span>" +
      "</button>"
    );
  }

  async function toggleReaction(id, kind) {
    var already = hasVoted(id, kind);
    var delta = already ? -1 : 1;
    setVoted(id, kind, !already);

    try {
      var res = await fetch("/api/tombstones/" + encodeURIComponent(id) + "/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: kind, delta: delta })
      });
      if (res.ok) {
        var data = await res.json();
        for (var i = 0; i < state.tombstones.length; i++) {
          if (state.tombstones[i].id === id) {
            state.tombstones[i] = data.tombstone;
            break;
          }
        }
        renderCemetery();
        if (state.detailId === id) openDetailModal(id);
      }
    } catch (e) {}
  }

  function renderPodium() {
    var panel = $("podium-panel");
    var grid = $("podium-grid");
    panel.hidden = !state.showPodium;
    if (!state.showPodium) return;

    var categories = [
      { key: "graciosa", title: "😂 Lápida Más Graciosa" },
      { key: "dramatica", title: "🎭 Más Dramática" },
      { key: "poetica", title: "✍️ Mejor Epitafio" }
    ];

    grid.innerHTML = "";
    categories.forEach(function (cat) {
      var best = null;
      var bestVal = 0;
      state.tombstones.forEach(function (t) {
        var val = (t.votes && t.votes[cat.key]) || 0;
        if (val > bestVal) {
          bestVal = val;
          best = t;
        }
      });

      var card = document.createElement("div");
      card.className = "podium-card";
      if (best) {
        var name = (best.design && best.design.name) || best.author;
        card.innerHTML =
          '<img src="' + escapeHtml(best.imageUrl) + '" alt="" />' +
          "<div>" +
            '<div class="podium-cat">' + cat.title + "</div>" +
            '<div class="podium-name">' + escapeHtml(name) + "</div>" +
            '<div class="podium-score">' + bestVal + (bestVal === 1 ? " voto" : " votos") + "</div>" +
          "</div>";
      } else {
        card.innerHTML =
          "<div>" +
            '<div class="podium-cat">' + cat.title + "</div>" +
            '<div class="podium-score">Sin votos todavía — ¡vota en las tarjetas!</div>' +
          "</div>";
      }
      grid.appendChild(card);
    });
  }

  function openDetailModal(id) {
    var t = state.tombstones.find(function (x) { return x.id === id; });
    if (!t) return;
    state.detailId = id;

    var d = t.design || {};
    $("detail-img").src = t.imageUrl;
    $("detail-num").textContent = "LÁPIDA #" + String(t.number || 1).padStart(3, "0");
    $("detail-name").textContent = d.name || t.author || "Anónimo";
    $("detail-dates").textContent = d.dates || "";
    $("detail-epitaph").textContent = d.epitaph || "Sin epitafio";
    $("detail-epitaph").hidden = !d.epitaph;
    $("detail-cause").textContent = d.cause || "";
    $("detail-cause").hidden = !d.cause;
    $("detail-download").href = t.imageUrl;
    $("detail-download").download = "lapida-" + (t.number || 1) + ".png";

    var r = t.reactions || {};
    var v = t.votes || {};
    var reactBox = $("detail-reactions");
    reactBox.innerHTML =
      reactButtonHtml(t.id, "candles", "🕯️ Vela", r.candles || 0, "Encender vela") +
      reactButtonHtml(t.id, "flowers", "🌹 Flor", r.flowers || 0, "Dejar flor") +
      reactButtonHtml(t.id, "graciosa", "😂 Graciosa", v.graciosa || 0, "Votar más graciosa") +
      reactButtonHtml(t.id, "dramatica", "🎭 Dramática", v.dramatica || 0, "Votar más dramática") +
      reactButtonHtml(t.id, "poetica", "✍️ Epitafio", v.poetica || 0, "Votar mejor epitafio");

    reactBox.querySelectorAll(".react-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        toggleReaction(t.id, btn.dataset.kind);
      });
    });

    $("modal-detail").hidden = false;
  }

  function toggleProjectorMode(enable) {
    state.projectorMode = Boolean(enable);
    document.body.classList.toggle("projector-active", state.projectorMode);
    $("projector-banner").hidden = !state.projectorMode;
    if (state.projectorMode) {
      renderAllQRs();
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(function () {});
      }
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  }

  // ==================== VISTA 3: TALLER DE IMPRESIÓN ====================
  function renderHostBar() {
    var info = state.serverInfo;
    var isCloud = info.mode === "cloud" || window.location.protocol === "https:";
    $("host-join-url").textContent = info.joinUrl || window.location.origin;
    if ($("host-kicker")) {
      $("host-kicker").textContent = isCloud
        ? "PANEL DEL ANFITRIÓN · WEB PÚBLICA ONLINE (4G/5G Y WI-FI)"
        : "PANEL DEL ANFITRIÓN · RED LOCAL WI-FI";
    }
    if ($("modal-qr-sub")) {
      $("modal-qr-sub").textContent = isCloud
        ? "Escanea con cualquier móvil (funciona con 4G/5G o Wi-Fi, sin instalar nada)"
        : "Conéctate a la misma red Wi-Fi y apunta la cámara de tu móvil";
    }

    var ipSel = $("host-ip-select");
    if (!isCloud && info.ips && info.ips.length > 1) {
      ipSel.hidden = false;
      ipSel.innerHTML = "";
      info.ips.forEach(function (ip) {
        var opt = document.createElement("option");
        opt.value = ip;
        opt.textContent = "IP: " + ip;
        opt.selected = ip === info.activeIp;
        ipSel.appendChild(opt);
      });
    } else {
      ipSel.hidden = true;
    }
  }

  function getFilteredPrintItems() {
    return state.tombstones.filter(function (t) {
      if (state.printFilter === "pending") return !t.printed;
      if (state.printFilter === "printed") return Boolean(t.printed);
      return true;
    });
  }

  function renderPrintQueue() {
    var listEl = $("print-list");
    var items = getFilteredPrintItems();
    listEl.innerHTML = "";

    if (items.length === 0) {
      listEl.innerHTML = '<p class="muted-hint" style="text-align:center;padding:30px 10px;">No hay lápidas en esta vista todavía.</p>';
      updateSelectionControls();
      return;
    }

    items.forEach(function (t) {
      var checked = Boolean(state.selectedIds[t.id]);
      var name = (t.design && t.design.name) || t.author || "Anónimo";
      var ep = (t.design && t.design.epitaph) || "";
      var num = "#" + String(t.number || 1).padStart(3, "0");

      var row = document.createElement("div");
      row.className = "print-item" + (checked ? " selected" : "");

      row.innerHTML =
        '<input type="checkbox" class="print-item-check"' + (checked ? " checked" : "") + " />" +
        '<img class="print-item-thumb" src="' + escapeHtml(t.imageUrl) + '" alt="" />' +
        '<div class="print-item-info">' +
          '<div class="print-item-title">' + num + " · " + escapeHtml(name) + "</div>" +
          '<div class="print-item-sub">' + escapeHtml(ep) + "</div>" +
          '<span class="status-pill ' + (t.printed ? "status-done" : "status-pending") + '">' +
            (t.printed ? "✓ Impresa (" + (t.printedCount || 1) + ")" : "Pendiente") +
          "</span>" +
        "</div>" +
        '<div class="print-item-actions">' +
          '<button class="btn btn-small btn-secondary" data-act="single" title="Imprimir esta lápida">🖨️</button>' +
          '<button class="btn btn-small btn-ghost" data-act="toggle" title="Marcar impresa/pendiente">' + (t.printed ? "↩" : "✓") + "</button>" +
          '<button class="btn btn-small btn-danger-ghost" data-act="delete" title="Eliminar lápida">🗑</button>' +
        "</div>";

      var cb = row.querySelector(".print-item-check");
      row.addEventListener("click", function (ev) {
        if (ev.target.closest("button")) return;
        if (ev.target !== cb) cb.checked = !cb.checked;
        if (cb.checked) state.selectedIds[t.id] = true;
        else delete state.selectedIds[t.id];
        state.previewId = t.id;
        renderPrintQueue();
        updatePrintPreview();
      });

      row.querySelector('[data-act="single"]').addEventListener("click", function () {
        state.previewId = t.id;
        printTombstoneList([t]);
      });

      row.querySelector('[data-act="toggle"]').addEventListener("click", async function () {
        var res = await hostFetch("/api/tombstones/" + encodeURIComponent(t.id) + "/printed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ printed: !t.printed, increment: !t.printed })
        });
        if (res.ok) await fetchTombstones(true);
      });

      row.querySelector('[data-act="delete"]').addEventListener("click", async function () {
        if (!confirm("¿Seguro que quieres eliminar la lápida de " + name + "?")) return;
        var res = await hostFetch("/api/tombstones/" + encodeURIComponent(t.id), { method: "DELETE" });
        if (!res.ok) return;
        delete state.selectedIds[t.id];
        if (state.previewId === t.id) state.previewId = null;
        await fetchTombstones(true);
        showToast("🗑 Lápida eliminada");
      });

      listEl.appendChild(row);
    });

    updateSelectionControls();
  }

  function getSelectedTombstones() {
    return state.tombstones.filter(function (t) { return Boolean(state.selectedIds[t.id]); });
  }

  function updateSelectionControls() {
    var sel = getSelectedTombstones();
    $("selected-count").textContent = String(sel.length);
    $("btn-print-selected").disabled = sel.length === 0;
    var hasAnyPreview = Boolean(getPreviewTarget());
    $("btn-download-formatted").disabled = !hasAnyPreview;
  }

  function getPreviewTarget() {
    var sel = getSelectedTombstones();
    if (state.previewId) {
      var found = state.tombstones.find(function (t) { return t.id === state.previewId; });
      if (found) return found;
    }
    if (sel.length > 0) return sel[0];
    if (state.tombstones.length > 0) return state.tombstones[0];
    return null;
  }

  async function renderFormattedCanvas(tombstone) {
    var s = state.serverInfo.settings || {};
    var isThermal = state.printFormat === "thermal58" || state.printFormat === "thermal80";
    if (isThermal) {
      return Printer.renderThermalTicket(tombstone, {
        paperWidth: state.printFormat === "thermal80" ? "80mm" : "58mm",
        ditherMode: state.thermal.ditherMode,
        contrast: state.thermal.contrast,
        brightness: state.thermal.brightness,
        showHeader: state.thermal.showHeader,
        showCutLine: state.thermal.showCutLine,
        partyTitle: s.partyTitle || "EL CEMENTERIO DE LA FIESTA",
        partyDate: s.partyDate || ""
      });
    }
    return Printer.renderPolaroidCard(tombstone, {
      partyTitle: s.partyTitle || "El Cementerio de la Fiesta",
      partyDate: s.partyDate || ""
    });
  }

  var previewSeq = 0;
  async function updatePrintPreview() {
    var isThermal = state.printFormat === "thermal58" || state.printFormat === "thermal80";
    $("thermal-options").hidden = !isThermal;

    var wrap = $("studio-preview-wrap");
    var target = getPreviewTarget();
    updateSelectionControls();

    if (!target) {
      wrap.innerHTML = '<p class="muted-hint">Aún no hay lápidas para previsualizar.</p>';
      return;
    }

    var seq = ++previewSeq;
    var labelMap = {
      thermal58: "Vista previa Ticket Térmico 58mm (B&N real)",
      thermal80: "Vista previa Ticket Térmico 80mm (B&N real)",
      polaroid: "Vista previa Tarjeta Polaroid / Instax",
      sheet4: "Vista previa Tarjeta (se imprimen 4 por hoja A4)"
    };
    $("studio-preview-label").textContent = labelMap[state.printFormat] || "Vista previa";

    try {
      var canvas = await renderFormattedCanvas(target);
      if (seq !== previewSeq) return;
      wrap.innerHTML = "";
      wrap.appendChild(canvas);
    } catch (e) {
      wrap.innerHTML = '<p class="muted-hint">Error al generar vista previa.</p>';
    }
  }

  // Inyecta la regla @page exacta para el formato de impresora elegido
  function setDynamicPrintPageRule(format) {
    var styleId = "dynamic-print-page-style";
    var el = document.getElementById(styleId);
    if (!el) {
      el = document.createElement("style");
      el.id = styleId;
      document.head.appendChild(el);
    }
    if (format === "thermal58") {
      el.textContent = "@media print { @page { size: 58mm auto; margin: 1mm; } }";
    } else if (format === "thermal80") {
      el.textContent = "@media print { @page { size: 80mm auto; margin: 1mm; } }";
    } else if (format === "polaroid") {
      el.textContent = "@media print { @page { size: 78mm 100mm; margin: 2mm; } }";
    } else {
      el.textContent = "@media print { @page { size: A4 portrait; margin: 6mm; } }";
    }
  }

  async function printTombstoneList(items) {
    if (!items || items.length === 0) return;
    showToast("🖨️ Preparando " + items.length + (items.length === 1 ? " lápida..." : " lápidas..."));

    var stage = $("print-stage");
    stage.innerHTML = "";
    stage.className = "print-only mode-" + state.printFormat;
    setDynamicPrintPageRule(state.printFormat);

    var renderedUrls = [];
    for (var i = 0; i < items.length; i++) {
      var c = await renderFormattedCanvas(items[i]);
      renderedUrls.push(c.toDataURL("image/png"));
    }

    if (state.printFormat === "sheet4") {
      for (var p = 0; p < renderedUrls.length; p += 4) {
        var sheet = document.createElement("div");
        sheet.className = "print-sheet";
        for (var j = p; j < Math.min(p + 4, renderedUrls.length); j++) {
          var img = document.createElement("img");
          img.src = renderedUrls[j];
          sheet.appendChild(img);
        }
        stage.appendChild(sheet);
      }
    } else {
      renderedUrls.forEach(function (u) {
        var page = document.createElement("div");
        page.className = "print-page";
        var img = document.createElement("img");
        img.src = u;
        page.appendChild(img);
        stage.appendChild(page);
      });
    }

    // Wait briefly so all <img> decode before invoking browser print dialog
    setTimeout(async function () {
      window.print();
      // Mark printed on server
      try {
        await hostFetch("/api/tombstones/batch-printed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: items.map(function (x) { return x.id; }) })
        });
        await fetchTombstones(true);
      } catch (e) {}
    }, 220);
  }

  function bindGlobalAndPanelEvents() {
    // Top nav
    document.querySelectorAll(".nav-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setView(btn.dataset.view);
      });
    });
    $("brand-home").addEventListener("click", function () {
      setView("editor");
    });
    $("btn-open-qr").addEventListener("click", function () {
      renderAllQRs();
      $("modal-qr").hidden = false;
    });

    // Modals close buttons & backdrop click
    document.querySelectorAll("[data-close]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var mid = btn.dataset.close;
        $(mid).hidden = true;
        if (mid === "modal-detail") state.detailId = null;
      });
    });
    document.querySelectorAll(".modal-backdrop").forEach(function (bg) {
      bg.addEventListener("click", function (ev) {
        if (ev.target === bg) {
          bg.hidden = true;
          if (bg.id === "modal-detail") state.detailId = null;
        }
      });
    });

    // After publish actions
    $("btn-after-cemetery").addEventListener("click", function () {
      $("modal-published").hidden = true;
      setView("cemetery");
    });
    $("btn-after-new").addEventListener("click", function () {
      $("modal-published").hidden = true;
      state.design.name = "";
      state.photoImg = null;
      state.design.hasPhoto = false;
      $("inp-photo").value = "";
      $("photo-controls").hidden = true;
      $("btn-remove-photo").hidden = true;
      syncEditorInputsFromState();
      renderEditorPreview();
      $("inp-name").focus();
    });

    // Detail modal -> jump to print
    $("detail-go-print").addEventListener("click", function () {
      if (state.detailId) {
        state.selectedIds = {};
        state.selectedIds[state.detailId] = true;
        state.previewId = state.detailId;
      }
      $("modal-detail").hidden = true;
      state.detailId = null;
      setView("print");
    });

    // Cemetery controls
    $("cemetery-sort").addEventListener("change", function (e) {
      state.cemeterySort = e.target.value;
      renderCemetery();
    });
    $("btn-toggle-podium").addEventListener("click", function () {
      state.showPodium = !state.showPodium;
      renderPodium();
    });
    $("btn-projector-mode").addEventListener("click", function () {
      toggleProjectorMode(true);
    });
    $("btn-exit-projector").addEventListener("click", function () {
      toggleProjectorMode(false);
    });
    $("btn-empty-create").addEventListener("click", function () {
      setView("editor");
    });

    // Host bar actions
    $("btn-copy-url").addEventListener("click", function () {
      var u = state.serverInfo.joinUrl || window.location.origin;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(u).then(function () {
          showToast("📋 Enlace copiado: " + u);
        });
      } else {
        showToast("Enlace: " + u);
      }
    });

    $("btn-share-wa").addEventListener("click", shareOnWhatsApp);
    $("btn-modal-wa").addEventListener("click", shareOnWhatsApp);

    $("host-ip-select").addEventListener("change", async function (e) {
      var ip = e.target.value;
      var res = await hostFetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredHostIp: ip })
      });
      if (res.ok) {
        await fetchServerInfo();
        showToast("📡 Dirección QR actualizada a " + ip);
      }
    });

    $("btn-save-settings").addEventListener("click", async function () {
      var title = $("inp-party-title").value.trim() || "El Cementerio de la Fiesta";
      var date = $("inp-party-date").value.trim();
      var res = await hostFetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partyTitle: title, partyDate: date })
      });
      if (res.ok) {
        await fetchServerInfo();
        updatePrintPreview();
        showToast("✓ Datos de la celebración guardados");
      }
    });

    // Print filters & bulk selection
    document.querySelectorAll("#print-filters .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        state.printFilter = chip.dataset.filter;
        document.querySelectorAll("#print-filters .chip").forEach(function (c) {
          c.classList.toggle("active", c === chip);
        });
        renderPrintQueue();
      });
    });

    $("btn-select-pending").addEventListener("click", function () {
      state.selectedIds = {};
      state.tombstones.forEach(function (t) {
        if (!t.printed) state.selectedIds[t.id] = true;
      });
      renderPrintQueue();
      updatePrintPreview();
    });

    $("btn-select-none").addEventListener("click", function () {
      state.selectedIds = {};
      renderPrintQueue();
      updatePrintPreview();
    });

    // Print format switcher
    document.querySelectorAll("#print-format-grid .format-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.printFormat = btn.dataset.format;
        document.querySelectorAll("#print-format-grid .format-btn").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        updatePrintPreview();
      });
    });

    // Thermal tuning controls
    $("sel-dither").addEventListener("change", function (e) {
      state.thermal.ditherMode = e.target.value;
      updatePrintPreview();
    });
    $("rng-t-contrast").addEventListener("input", function (e) {
      var pct = Number(e.target.value);
      state.thermal.contrast = pct / 100;
      $("val-t-contrast").textContent = pct + "%";
      updatePrintPreview();
    });
    $("rng-t-bright").addEventListener("input", function (e) {
      var val = Number(e.target.value);
      state.thermal.brightness = val;
      $("val-t-bright").textContent = (val >= 0 ? "+" : "") + val;
      updatePrintPreview();
    });
    $("chk-t-header").addEventListener("change", function (e) {
      state.thermal.showHeader = e.target.checked;
      updatePrintPreview();
    });
    $("chk-t-cut").addEventListener("change", function (e) {
      state.thermal.showCutLine = e.target.checked;
      updatePrintPreview();
    });

    // Print & Download formatted buttons
    $("btn-print-selected").addEventListener("click", function () {
      var sel = getSelectedTombstones();
      printTombstoneList(sel);
    });

    $("btn-download-formatted").addEventListener("click", async function () {
      var sel = getSelectedTombstones();
      var targets = sel.length > 0 ? sel : [getPreviewTarget()].filter(Boolean);
      if (targets.length === 0) return;

      for (var i = 0; i < targets.length; i++) {
        var t = targets[i];
        var c = await renderFormattedCanvas(t);
        var suffix = state.printFormat;
        var num = String(t.number || 1).padStart(3, "0");
        downloadDataUrl(c.toDataURL("image/png"), "lapida-" + num + "-" + suffix + ".png");
      }
      showToast("⬇️ Descargando " + targets.length + " archivo(s) listos para imprimir");
    });
  }

  // ==================== ARRANQUE ====================
  async function init() {
    buildEditorControls();
    bindEditorEvents();
    bindGlobalAndPanelEvents();
    initRouteFromPath();
    renderEditorPreview();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        renderEditorPreview();
      });
    }

    await fetchServerInfo();
    await fetchTombstones(true);

    // Live polling (pauses when tab is hidden to save mobile battery & cloud requests)
    var pollMs = state.serverInfo.mode === "cloud" ? 5000 : 3000;
    setInterval(function () {
      if (document.visibilityState === "visible") {
        fetchTombstones(false);
      }
    }, pollMs);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
