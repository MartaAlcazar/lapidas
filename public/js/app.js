/* Lógica principal de la aplicación: Editor, Cementerio en directo, Votaciones y Estudio de Impresión */
(function () {
  "use strict";

  var PRESETS = window.LAPIDAS_PRESETS;
  var Engine = window.StoneEngine;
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
        partyTitle: "El cementerio",
        partySubtitle: "Crea tu propia lápida",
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
      font: "ibarra",
      hierarchy: "monumental",
      nameSize: "md",
      epitaphSize: "md",
      caseMode: "auto",
      engraving: "chiseled",
      border: "double",
      ornament: "laurel",
      decorations: [],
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
    if (viewName !== "cemetery") viewName = "editor";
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
    if ($("brand-home")) {
      $("brand-home").classList.toggle("active", viewName === "editor");
    }

    if (pushUrl !== false && window.history && window.history.replaceState) {
      var targetPath = viewName === "editor" ? "/" : "/cementerio";
      if (window.location.pathname !== targetPath) {
        window.history.replaceState({}, "", targetPath);
      }
    }

    if (viewName === "cemetery") {
      updateMiniPreviewVisibility();
      renderCemetery();
      requestAnimationFrame(function () {
        if (!cemeteryMap.hasUserInteracted) fitCemeteryMap();
      });
    } else {
      renderEditorPreview();
      requestAnimationFrame(updateMiniPreviewVisibility);
    }
  }

  function initRouteFromPath() {
    var p = window.location.pathname.toLowerCase();
    if (p.indexOf("/cementerio") === 0) {
      setView("cemetery", false);
    } else if (p.indexOf("/proyector") === 0) {
      setView("cemetery", false);
      toggleProjectorMode(true);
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
      renderAllQRs();
    } catch (e) {}
  }

  function shareOnWhatsApp() {
    var url = state.serverInfo.joinUrl || window.location.origin;
    var text = "🪦 ¡Entra en El cementerio y crea tu propia lápida! " + url;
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
        showToast("🪦 Nueva lápida en El cementerio: " + who);
      }

      if (prevHash !== nextHash) {
        if (state.view === "cemetery") {
          renderCemetery();
          if (!cemeteryMap.hasUserInteracted) {
            requestAnimationFrame(fitCemeteryMap);
          }
        }
        if (state.detailId) {
          var curDetail = state.tombstones.find(function (x) { return x.id === state.detailId; });
          if (curDetail) syncDetailReactions(curDetail, true);
        }
      }
    } catch (e) {}
  }

  function applyPartySettings() {
    var s = state.serverInfo.settings || {};
    var rawTitle = s.partyTitle || "";
    var title = (!rawTitle || rawTitle === "El Cementerio de la Fiesta") ? "El cementerio" : rawTitle;
    var sub = "Crea tu propia lápida";
    $("nav-party-title").textContent = title;
    $("nav-party-sub").textContent = sub;
    $("cemetery-title").textContent = title;
    document.title = title + " — " + sub;

    var info = state.serverInfo;
    var isCloud = info.mode === "cloud" || window.location.protocol === "https:";
    if ($("modal-qr-sub")) {
      $("modal-qr-sub").textContent = isCloud
        ? "Escanea con cualquier móvil (funciona con 4G/5G o Wi-Fi)"
        : "Conéctate a la misma red Wi-Fi y apunta la cámara de tu móvil";
    }
  }

  function updateBadges() {
    $("badge-count").textContent = String(state.tombstones.length);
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
  }

  // ==================== VISTA 1: EDITOR ====================
  var renderQueued = false;
  var mainCanvasVisible = true;

  function updateMiniPreviewVisibility() {
    var dock = $("mini-preview-dock");
    if (!dock) return;
    var shouldShow = state.view === "editor" && !mainCanvasVisible;
    dock.hidden = !shouldShow;
  }

  function initMiniPreviewObserver() {
    var stage = $("preview-stage");
    var dock = $("mini-preview-dock");
    if (!stage || !dock) return;

    function scrollToPreviewTop() {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    $("btn-mini-top").addEventListener("click", function (e) {
      e.stopPropagation();
      scrollToPreviewTop();
    });

    $("mini-preview-body").addEventListener("click", scrollToPreviewTop);

    $("btn-mini-toggle").addEventListener("click", function (e) {
      e.stopPropagation();
      var collapsed = dock.classList.toggle("is-collapsed");
      $("btn-mini-toggle").textContent = collapsed ? "+" : "−";
    });

    if ("IntersectionObserver" in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          if (entries && entries[0]) {
            mainCanvasVisible = entries[0].isIntersecting;
            updateMiniPreviewVisibility();
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(stage);
    } else {
      window.addEventListener("scroll", function () {
        var r = stage.getBoundingClientRect();
        mainCanvasVisible = r.bottom > 80 && r.top < window.innerHeight;
        updateMiniPreviewVisibility();
      }, { passive: true });
    }
  }

  function renderEditorPreview() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(function () {
      renderQueued = false;
      var canvas = $("tombstone-canvas");
      Engine.renderTombstone(canvas, state.design, state.photoImg, { transparentBg: true });
      var mini = $("mini-tombstone-canvas");
      if (mini) {
        var mctx = mini.getContext("2d");
        mctx.clearRect(0, 0, mini.width, mini.height);
        mctx.drawImage(canvas, 0, 0, mini.width, mini.height);
      }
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

    // Stone decorations (multi-select toggles in Step 3)
    var decoGrid = $("decoration-grid");
    decoGrid.innerHTML = "";
    PRESETS.decorations.forEach(function (dec) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "deco-card";
      b.dataset.deco = dec.id;
      b.innerHTML = "<strong>" + dec.label + "</strong><span>" + dec.desc + "</span>";
      b.addEventListener("click", function () {
        var list = state.design.decorations || [];
        var idx = list.indexOf(dec.id);
        if (idx === -1) list.push(dec.id);
        else list.splice(idx, 1);
        state.design.decorations = list;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      decoGrid.appendChild(b);
    });

    // Hierarchy presets (Step 2)
    var hierGrid = $("hierarchy-grid");
    hierGrid.innerHTML = "";
    PRESETS.hierarchies.forEach(function (h) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "hier-card";
      b.dataset.hierarchy = h.id;
      b.innerHTML = "<strong>" + h.label + "</strong><span>" + h.desc + "</span>";
      b.addEventListener("click", function () {
        state.design.hierarchy = h.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      hierGrid.appendChild(b);
    });

    // Quick scale buttons: Name size S/M/L/XL
    var nameSizeGrp = $("name-size-group");
    nameSizeGrp.innerHTML = "";
    PRESETS.nameSizes.forEach(function (ns) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "seg-btn";
      b.dataset.namesize = ns.id;
      b.textContent = ns.label;
      b.addEventListener("click", function () {
        state.design.nameSize = ns.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      nameSizeGrp.appendChild(b);
    });

    // Quick scale buttons: Epitaph size S/M/L
    var epSizeGrp = $("epitaph-size-group");
    epSizeGrp.innerHTML = "";
    PRESETS.epitaphSizes.forEach(function (es) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "seg-btn";
      b.dataset.epsize = es.id;
      b.textContent = es.label;
      b.addEventListener("click", function () {
        state.design.epitaphSize = es.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      epSizeGrp.appendChild(b);
    });

    // Quick case buttons: Auto / MAYÚS / Normal
    var caseGrp = $("case-mode-group");
    caseGrp.innerHTML = "";
    PRESETS.caseModes.forEach(function (cm) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "seg-btn";
      b.dataset.casemode = cm.id;
      b.textContent = cm.label;
      b.addEventListener("click", function () {
        state.design.caseMode = cm.id;
        syncEditorActiveButtons();
        renderEditorPreview();
      });
      caseGrp.appendChild(b);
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
    document.querySelectorAll("[data-hierarchy]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.hierarchy === d.hierarchy);
    });
    document.querySelectorAll("[data-namesize]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.namesize === d.nameSize);
    });
    document.querySelectorAll("[data-epsize]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.epsize === d.epitaphSize);
    });
    document.querySelectorAll("[data-casemode]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.casemode === d.caseMode);
    });
    document.querySelectorAll("[data-engraving]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.engraving === d.engraving);
    });
    document.querySelectorAll("[data-ornament]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.ornament === d.ornament);
    });
    var activeDecos = Array.isArray(d.decorations) ? d.decorations : [];
    document.querySelectorAll("[data-deco]").forEach(function (el) {
      el.classList.toggle("active", activeDecos.indexOf(el.dataset.deco) !== -1);
    });
    if ($("btn-clear-decos")) {
      $("btn-clear-decos").hidden = activeDecos.length === 0;
    }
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

  function setEditorStep(stepNum, scrollIntoView) {
    var step = Math.max(1, Math.min(3, Number(stepNum) || 1));
    state.editorStep = step;

    document.querySelectorAll(".step-pill").forEach(function (pill) {
      var n = Number(pill.dataset.step);
      pill.classList.toggle("active", n === step);
      pill.classList.toggle("completed", n < step);
      var numEl = pill.querySelector(".step-num");
      if (numEl) numEl.textContent = n < step ? "✓" : String(n);
    });

    document.querySelectorAll(".epanel").forEach(function (p) {
      p.classList.toggle("active", p.id === "epanel-step-" + step);
    });

    if (scrollIntoView && window.innerWidth <= 960) {
      var col = $("controls-column");
      if (col && col.scrollIntoView) {
        col.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  function bindEditorEvents() {
    // 3-step wizard navigation (top pills + prev/next footer buttons)
    document.querySelectorAll(".step-pill").forEach(function (pill) {
      pill.addEventListener("click", function () {
        setEditorStep(pill.dataset.step, false);
      });
    });
    document.querySelectorAll("[data-goto-step]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setEditorStep(btn.dataset.gotoStep, true);
      });
    });
    setEditorStep(1, false);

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

    $("btn-clear-decos").addEventListener("click", function () {
      state.design.decorations = [];
      syncEditorActiveButtons();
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
      state.design.hierarchy = randomOf(PRESETS.hierarchies).id;
      state.design.nameSize = randomOf(["sm", "md", "md", "lg"]);
      state.design.epitaphSize = randomOf(["sm", "md", "lg"]);
      state.design.caseMode = "auto";
      state.design.ornament = randomOf(PRESETS.ornaments.filter(function (o) { return o.id !== "none"; })).id;
      var randDeco = randomOf(PRESETS.decorations).id;
      state.design.decorations = Math.random() > 0.35 ? [randDeco] : [];
      state.design.border = randomOf(["double", "victorian", "simple"]);
      state.design.engraving = randomOf(["chiseled", "chiseled", "chalk"]);
      state.design.moss = Math.floor(Math.random() * 48);
      state.design.cracks = Math.floor(Math.random() * 42);
      syncEditorInputsFromState();
      syncEditorActiveButtons();
      renderEditorPreview();
      showToast("Lápida aleatoria generada");
    });

    // Local draft download
    $("btn-download-draft").addEventListener("click", function () {
      var off = document.createElement("canvas");
      Engine.renderTombstone(off, state.design, state.photoImg, { transparentBg: false, lightBackdrop: true });
      var slug = (state.design.name || "mi-lapida").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      downloadDataUrl(off.toDataURL("image/png"), "lapida-" + slug + ".png");
      showToast("Imagen guardada en tu dispositivo");
    });

    // Publish to server (preview CTA + step 3 final CTA)
    $("btn-publish").addEventListener("click", publishTombstone);
    $("btn-publish-step3").addEventListener("click", publishTombstone);
  }

  async function publishTombstone() {
    var name = (state.design.name || "").trim();
    if (!name) {
      showToast("Escribe primero un nombre en el Paso 2");
      setEditorStep(2, true);
      $("inp-name").focus();
      return;
    }

    var btns = [$("btn-publish"), $("btn-publish-step3")].filter(Boolean);
    btns.forEach(function (b) {
      b.disabled = true;
      b.textContent = "Grabando en piedra...";
    });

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
      showToast("No se pudo guardar la lápida. Revisa tu conexión.");
    } finally {
      btns.forEach(function (b) {
        b.disabled = false;
        b.textContent = "🪦 Colocar en el Cementerio";
      });
    }
  }

  // ==================== VISTA 2: CEMENTERIO ORGÁNICO EN DIRECTO ====================
  function hashSeed(str) {
    var h = 2166136261;
    var s = String(str || "seed");
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function seededRand(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function candleSvg(delaySec) {
    return (
      '<svg viewBox="0 0 24 46" class="offering-candle" aria-hidden="true">' +
        '<g class="candle-flame" style="--delay:' + delaySec.toFixed(2) + 's">' +
          '<ellipse cx="12" cy="11" rx="6.5" ry="9" fill="rgba(255,184,72,0.34)"/>' +
          '<path d="M12 2 C15.2 7.2 15.8 11.4 12 15.4 C8.2 11.4 8.8 7.2 12 2 Z" fill="#ffb84d"/>' +
          '<path d="M12 6 C13.7 9 14 11.6 12 14 C10 11.6 10.3 9 12 6 Z" fill="#fff6d6"/>' +
        "</g>" +
        '<rect x="11.3" y="14.5" width="1.4" height="3.2" fill="#2c241b"/>' +
        '<rect x="6.5" y="17.5" width="11" height="25" rx="2.4" fill="#efe6d2"/>' +
        '<path d="M6.5 19.5 C8.5 18 10 21.8 11.5 23.2 C12.4 24 13.6 22 14.5 20.5 C15.6 19 16.5 20.2 17.5 19.5 L17.5 17.5 L6.5 17.5 Z" fill="#faf4e6"/>' +
        '<rect x="14.2" y="18" width="2.5" height="24" rx="1" fill="rgba(120,98,68,0.22)"/>' +
        '<ellipse cx="12" cy="43" rx="7.2" ry="2.2" fill="rgba(0,0,0,0.42)"/>' +
      "</svg>"
    );
  }

  // 6 modelos botánicos distintos que van alternándose al añadir flores
  function flowerSvg(modelIdx) {
    var m = modelIdx % 6;

    // 0: Rosa carmesí clásica en espiral
    if (m === 0) {
      return (
        '<svg viewBox="0 0 32 46" class="offering-flower" aria-hidden="true">' +
          '<path d="M16 44 Q15 32 16 18" stroke="#3f6640" stroke-width="2.3" fill="none" stroke-linecap="round"/>' +
          '<path d="M15.5 32 Q9 29 7 25 Q12 24 15.5 29 Z" fill="#467047"/>' +
          '<path d="M16.2 28 Q23 25 25 21 Q20 20 16.2 25 Z" fill="#3a5e3b"/>' +
          '<path d="M12 18 L16 21 L20 18 L18 15 L14 15 Z" fill="#4f7c4f"/>' +
          '<g transform="translate(16 12)">' +
            '<circle cx="-4" cy="1" r="5.2" fill="#9c2538"/>' +
            '<circle cx="4" cy="1" r="5.2" fill="#a82a3e"/>' +
            '<circle cx="0" cy="-2.8" r="5.5" fill="#c4374e"/>' +
            '<circle cx="0" cy="1.8" r="4.8" fill="#b72f45"/>' +
            '<path d="M-3.2 0.2 C-3.2 -2.8 2.8 -3.2 3 0 C3.2 2.4 -1.6 3.1 -2 0.8 C-2.2 -0.6 0.8 -1.2 1 0.1" stroke="#f299a7" stroke-width="1.35" fill="none" stroke-linecap="round"/>' +
          "</g>" +
        "</svg>"
      );
    }

    // 1: Lirio / Cala blanca elegante
    if (m === 1) {
      return (
        '<svg viewBox="0 0 32 46" class="offering-flower" aria-hidden="true">' +
          '<path d="M16 44 Q18 31 15 19" stroke="#476e4a" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
          '<path d="M16 37 Q8 30 9 20 Q13 27 16.5 34 Z" fill="#517b53"/>' +
          '<path d="M15 21 C8 19 6 10 14 4 C18 7 25 10 23 16 C21 20 18 22 15 21 Z" fill="#f3ede0"/>' +
          '<path d="M14.5 20 C11 16 11 10 14.5 6 C17.5 9 19 14 16 20 Z" fill="#dfd5c0"/>' +
          '<path d="M15.4 17 Q15.6 11 16.6 8" stroke="#e0b243" stroke-width="2.4" stroke-linecap="round"/>' +
        "</svg>"
      );
    }

    // 2: Margarita silvestre radiante
    if (m === 2) {
      return (
        '<svg viewBox="0 0 32 46" class="offering-flower" aria-hidden="true">' +
          '<path d="M16 44 Q14.5 31 16 17" stroke="#4d7549" stroke-width="2.1" fill="none" stroke-linecap="round"/>' +
          '<ellipse cx="11" cy="32" rx="4.8" ry="2" transform="rotate(-32 11 32)" fill="#4b7347"/>' +
          '<ellipse cx="20.5" cy="28" rx="4.8" ry="2" transform="rotate(28 20.5 28)" fill="#598354"/>' +
          '<g transform="translate(16 13)">' +
            '<ellipse cx="0" cy="-6.8" rx="2.3" ry="5.2" fill="#f6f2e8"/>' +
            '<ellipse cx="0" cy="6.8" rx="2.3" ry="5.2" fill="#f6f2e8"/>' +
            '<ellipse cx="-6.8" cy="0" rx="5.2" ry="2.3" fill="#f6f2e8"/>' +
            '<ellipse cx="6.8" cy="0" rx="5.2" ry="2.3" fill="#f6f2e8"/>' +
            '<ellipse cx="-4.8" cy="-4.8" rx="2.2" ry="5" transform="rotate(-45 -4.8 -4.8)" fill="#ece6d8"/>' +
            '<ellipse cx="4.8" cy="-4.8" rx="2.2" ry="5" transform="rotate(45 4.8 -4.8)" fill="#ece6d8"/>' +
            '<ellipse cx="-4.8" cy="4.8" rx="2.2" ry="5" transform="rotate(45 -4.8 4.8)" fill="#ece6d8"/>' +
            '<ellipse cx="4.8" cy="4.8" rx="2.2" ry="5" transform="rotate(-45 4.8 4.8)" fill="#ece6d8"/>' +
            '<circle cx="0" cy="0" r="3.9" fill="#e5af3b"/>' +
            '<circle cx="-0.8" cy="-0.8" r="1.4" fill="#f9d878"/>' +
          "</g>" +
        "</svg>"
      );
    }

    // 3: Tulipán esculpido burdeos/ciruela
    if (m === 3) {
      return (
        '<svg viewBox="0 0 32 46" class="offering-flower" aria-hidden="true">' +
          '<path d="M16 44 L16 20" stroke="#476e48" stroke-width="2.4" stroke-linecap="round"/>' +
          '<path d="M16 41 Q8 31 9 20 Q13 28 16 37 Z" fill="#4f7a50"/>' +
          '<path d="M16 40 Q24 31 23 22 Q19 29 16 36 Z" fill="#3f6540"/>' +
          '<path d="M16 22 C9 22 7 13 10 6 C12.5 9 14.5 11 16 11 C17.5 11 19.5 9 22 6 C25 13 23 22 16 22 Z" fill="#b44675"/>' +
          '<path d="M16 22 C12 21 11 13 16 5 C21 13 20 21 16 22 Z" fill="#d46393"/>' +
        "</svg>"
      );
    }

    // 4: Caléndula / Cempasúchil dorado frondoso
    if (m === 4) {
      return (
        '<svg viewBox="0 0 32 46" class="offering-flower" aria-hidden="true">' +
          '<path d="M16 44 Q16.5 31 15.8 18" stroke="#446941" stroke-width="2.3" fill="none" stroke-linecap="round"/>' +
          '<path d="M15.8 31 L10 27 M15.8 28 L22 24" stroke="#4d7849" stroke-width="2.2" stroke-linecap="round"/>' +
          '<g transform="translate(16 13)">' +
            '<circle cx="0" cy="-6" r="4.2" fill="#d97b29"/>' +
            '<circle cx="5.5" cy="-2.5" r="4.2" fill="#d97b29"/>' +
            '<circle cx="4.2" cy="4.2" r="4.2" fill="#d97b29"/>' +
            '<circle cx="-4.2" cy="4.2" r="4.2" fill="#d97b29"/>' +
            '<circle cx="-5.5" cy="-2.5" r="4.2" fill="#d97b29"/>' +
            '<circle cx="0" cy="-3.2" r="3.6" fill="#ee9d38"/>' +
            '<circle cx="3.2" cy="1.2" r="3.6" fill="#ee9d38"/>' +
            '<circle cx="-3.2" cy="1.2" r="3.6" fill="#ee9d38"/>' +
            '<circle cx="0" cy="0" r="3" fill="#f8c963"/>' +
          "</g>" +
        "</svg>"
      );
    }

    // 5: Espiga de lavanda nocturna
    return (
      '<svg viewBox="0 0 32 46" class="offering-flower" aria-hidden="true">' +
        '<path d="M16 44 Q15.5 30 16 8" stroke="#537558" stroke-width="2" fill="none" stroke-linecap="round"/>' +
        '<path d="M15.8 36 Q10 31 9 25 Q13 29 15.8 33 Z" fill="#597e5e"/>' +
        '<path d="M16.2 35 Q22 30 23 24 Q19 28 16.2 32 Z" fill="#4b6c50"/>' +
        '<g fill="#9e7ac7">' +
          '<ellipse cx="16" cy="7" rx="2.4" ry="3.2"/>' +
          '<ellipse cx="13" cy="11" rx="2.6" ry="2.4" transform="rotate(-24 13 11)"/>' +
          '<ellipse cx="19" cy="11" rx="2.6" ry="2.4" transform="rotate(24 19 11)"/>' +
          '<ellipse cx="12.6" cy="16" rx="2.8" ry="2.5" transform="rotate(-24 12.6 16)" fill="#b292d8"/>' +
          '<ellipse cx="19.4" cy="16" rx="2.8" ry="2.5" transform="rotate(24 19.4 16)" fill="#b292d8"/>' +
          '<ellipse cx="13" cy="21" rx="2.8" ry="2.5" transform="rotate(-20 13 21)" fill="#8963b5"/>' +
          '<ellipse cx="19" cy="21" rx="2.8" ry="2.5" transform="rotate(20 19 21)" fill="#8963b5"/>' +
          '<ellipse cx="16" cy="13.5" rx="2.4" ry="2.6" fill="#cbb1eb"/>' +
          '<ellipse cx="16" cy="18.5" rx="2.4" ry="2.6" fill="#a884d1"/>' +
        "</g>" +
      "</svg>"
    );
  }

  // Posiciones físicas curadas alrededor de la base y costados de la lápida (velas + flores)
  var CANDLE_SLOTS = [
    { x: 18, y: 8, s: 0.96 },  { x: 82, y: 10, s: 0.92 },
    { x: 31, y: 4, s: 0.88 },  { x: 69, y: 5, s: 0.94 },
    { x: 10, y: 14, s: 0.82 }, { x: 90, y: 14, s: 0.84 },
    { x: 46, y: 2, s: 0.86 },  { x: 56, y: 3, s: 0.82 },
    { x: 24, y: 16, s: 0.78 }, { x: 76, y: 16, s: 0.8 },
    { x: 38, y: 11, s: 0.76 }, { x: 63, y: 12, s: 0.76 },
    { x: 14, y: 4, s: 0.84 },  { x: 86, y: 4, s: 0.82 }
  ];

  var FLOWER_SLOTS = [
    { x: 26, y: 6, s: 0.95, r: -14 },  { x: 74, y: 7, s: 0.94, r: 15 },
    { x: 14, y: 10, s: 0.9, r: -22 },  { x: 86, y: 10, s: 0.9, r: 21 },
    { x: 41, y: 3, s: 0.86, r: -8 },   { x: 60, y: 3, s: 0.88, r: 10 },
    { x: 50, y: 2, s: 0.84, r: 4 },    { x: 20, y: 16, s: 0.82, r: -18 },
    { x: 80, y: 16, s: 0.82, r: 17 },  { x: 34, y: 12, s: 0.78, r: -11 },
    { x: 66, y: 12, s: 0.78, r: 12 },  { x: 8, y: 5, s: 0.82, r: -26 },
    { x: 92, y: 5, s: 0.82, r: 24 },   { x: 48, y: 10, s: 0.76, r: -5 }
  ];

  function createOfferingElement(id, type, index, animateNew) {
    var rng = seededRand(hashSeed(id + ":" + type + ":" + index));
    var span = document.createElement("span");
    span.className = "offering-item" + (animateNew ? " offering-new" : "");
    span.dataset.offeringKey = type + "-" + index;

    if (type === "flower") {
      var fs = FLOWER_SLOTS[index];
      var fx = fs.x + (rng() - 0.5) * 4;
      var fy = fs.y + (rng() - 0.5) * 3;
      var frot = fs.r + (rng() - 0.5) * 10;
      var startModel = hashSeed(id + ":flowerStart") % 6;
      span.style.setProperty("--ox", fx.toFixed(1) + "%");
      span.style.setProperty("--oy", fy.toFixed(1) + "px");
      span.style.setProperty("--os", fs.s.toFixed(2));
      span.style.setProperty("--orot", frot.toFixed(1) + "deg");
      span.innerHTML = flowerSvg(startModel + index);
    } else {
      var cs = CANDLE_SLOTS[index];
      var cx = cs.x + (rng() - 0.5) * 3.5;
      var cy = cs.y + (rng() - 0.5) * 2.5;
      var delay = rng() * 1.8;
      span.style.setProperty("--ox", cx.toFixed(1) + "%");
      span.style.setProperty("--oy", cy.toFixed(1) + "px");
      span.style.setProperty("--os", cs.s.toFixed(2));
      span.style.setProperty("--orot", "0deg");
      span.innerHTML = candleSvg(delay);
    }
    return span;
  }

  // Actualiza velas y flores físicas SIN tocar ni hacer rebotar las ya existentes
  function syncOfferingsContainer(container, id, candleCount, flowerCount, animateNew) {
    var targetFlowers = Math.min(Math.max(0, Number(flowerCount || 0)), FLOWER_SLOTS.length);
    var targetCandles = Math.min(Math.max(0, Number(candleCount || 0)), CANDLE_SLOTS.length);

    var existing = {};
    Array.prototype.slice.call(container.children).forEach(function (el) {
      existing[el.dataset.offeringKey] = el;
    });

    var neededKeys = {};
    for (var f = 0; f < targetFlowers; f++) {
      var fk = "flower-" + f;
      neededKeys[fk] = true;
      if (!existing[fk]) {
        container.appendChild(createOfferingElement(id, "flower", f, animateNew));
      }
    }
    for (var c = 0; c < targetCandles; c++) {
      var ck = "candle-" + c;
      neededKeys[ck] = true;
      if (!existing[ck]) {
        container.appendChild(createOfferingElement(id, "candle", c, animateNew));
      }
    }

    Object.keys(existing).forEach(function (k) {
      if (!neededKeys[k]) {
        existing[k].remove();
      }
    });
  }

  function updatePlotInPlace(plot, t, animateNewOfferings) {
    var r = t.reactions || {};
    var candleCount = r.candles || 0;
    var flowerCount = r.flowers || 0;
    var auraOpacity = Math.min(0.56, candleCount * 0.11);

    var auraEl = plot.querySelector(".tomb-candle-aura");
    if (auraEl) auraEl.style.setProperty("--aura", auraOpacity.toFixed(2));

    var offeringsEl = plot.querySelector(".tomb-offerings");
    if (offeringsEl) {
      syncOfferingsContainer(offeringsEl, t.id, candleCount, flowerCount, animateNewOfferings);
    }

    var counts = {
      candles: candleCount,
      flowers: flowerCount,
      cry: r.cry || 0,
      laugh: r.laugh || 0
    };
    plot.querySelectorAll(".react-btn").forEach(function (btn) {
      var k = btn.dataset.kind;
      btn.classList.toggle("voted", hasVoted(t.id, k));
      var countSpan = btn.querySelector("[data-rcount]");
      if (countSpan) countSpan.textContent = String(counts[k] || 0);
    });
  }

  function createPlotElement(t, idx) {
    var rng = seededRand(hashSeed(t.id + ":plot"));
    var waveY = (idx % 3 === 1 ? -18 : idx % 3 === 2 ? 14 : 0) + (rng() - 0.5) * 26;
    var jitterX = (rng() - 0.5) * 14;
    var tilt = (rng() - 0.5) * 3.8;
    var scale = 0.94 + rng() * 0.1;

    var plot = document.createElement("article");
    plot.className = "tomb-plot";
    plot.dataset.tombId = t.id;
    plot.style.setProperty("--tx", jitterX.toFixed(1) + "px");
    plot.style.setProperty("--ty", waveY.toFixed(1) + "px");
    plot.style.setProperty("--rot", tilt.toFixed(2) + "deg");
    plot.style.setProperty("--sc", scale.toFixed(3));

    var name = (t.design && t.design.name) || t.author || "Anónimo";
    var r = t.reactions || {};

    plot.innerHTML =
      '<div class="tomb-monument-stage" data-open="' + escapeHtml(t.id) + '">' +
        '<div class="tomb-candle-aura" style="--aura:0"></div>' +
        '<div class="tomb-mound"></div>' +
        '<img class="tomb-stone-img" src="' + escapeHtml(t.imageUrl) + '" alt="' + escapeHtml(name) + '" loading="lazy" />' +
        '<div class="tomb-offerings" aria-hidden="true"></div>' +
        '<div class="emoji-burst-layer" aria-hidden="true"></div>' +
      "</div>" +
      '<div class="tomb-plate">' +
        '<div class="tomb-card-name">' + escapeHtml(name) + "</div>" +
        '<div class="react-row">' +
          reactButtonHtml(t.id, "candles", "🕯️", r.candles || 0, "Añadir vela alrededor de la lápida") +
          reactButtonHtml(t.id, "flowers", "🌹", r.flowers || 0, "Añadir flor alrededor de la lápida") +
          reactButtonHtml(t.id, "cry", "😭", r.cry || 0, "Llanto") +
          reactButtonHtml(t.id, "laugh", "😂", r.laugh || 0, "Risas") +
        "</div>" +
      "</div>";

    plot.querySelector("[data-open]").addEventListener("click", function () {
      if (cemeteryMap.didDrag) return;
      openDetailModal(t.id);
    });

    plot.querySelectorAll(".react-btn").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        toggleReaction(t.id, btn.dataset.kind);
      });
    });

    // Initial render without bouncing all existing offerings
    updatePlotInPlace(plot, t, false);
    return plot;
  }

  function renderCemeteryStats() {
    var list = state.tombstones;
    var totalCandles = 0;
    var totalFlowers = 0;
    var totalCry = 0;
    var totalLaugh = 0;
    list.forEach(function (t) {
      var r = t.reactions || {};
      totalCandles += r.candles || 0;
      totalFlowers += r.flowers || 0;
      totalCry += r.cry || 0;
      totalLaugh += r.laugh || 0;
    });

    $("cemetery-stats").innerHTML =
      "<span>" + list.length + (list.length === 1 ? " lápida" : " lápidas") + "</span> · " +
      "<span>🕯️ " + totalCandles + "</span> · " +
      "<span>🌹 " + totalFlowers + "</span> · " +
      "<span>😭 " + totalCry + "</span> · " +
      "<span>😂 " + totalLaugh + "</span>";
  }

  // ==================== MAPA INTERACTIVO (PAN Y PINCH-ZOOM) ====================
  var cemeteryMap = {
    scale: 0.6,
    tx: 0,
    ty: 0,
    minScale: 0.24,
    maxScale: 2.6,
    didDrag: false,
    hasUserInteracted: false
  };

  function spawnFloatingEmoji(container, emojiChar) {
    if (!container) return;
    var burstSpecs = [
      { x: 50, y: 42, size: 42, drift: (Math.random() - 0.5) * 24, delay: 0, dur: 1.15 },
      { x: 34 + Math.random() * 8, y: 34, size: 24, drift: -18 - Math.random() * 14, delay: 0.08, dur: 1.05 },
      { x: 60 + Math.random() * 8, y: 36, size: 26, drift: 16 + Math.random() * 14, delay: 0.14, dur: 1.1 }
    ];
    burstSpecs.forEach(function (spec) {
      var el = document.createElement("span");
      el.className = "floating-reaction-emoji";
      el.textContent = emojiChar;
      el.style.setProperty("--fx", spec.x.toFixed(1) + "%");
      el.style.setProperty("--fy", spec.y + "%");
      el.style.setProperty("--fsize", spec.size + "px");
      el.style.setProperty("--fdrift", spec.drift.toFixed(1) + "px");
      el.style.setProperty("--fdelay", spec.delay + "s");
      el.style.setProperty("--fdur", spec.dur + "s");
      el.style.setProperty("--frot0", ((Math.random() - 0.5) * 16).toFixed(1) + "deg");
      el.style.setProperty("--frot1", ((Math.random() - 0.5) * 16).toFixed(1) + "deg");
      container.appendChild(el);
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, Math.round((spec.dur + spec.delay) * 1000) + 120);
    });
  }

  function applyMapTransform(smooth) {
    var world = $("cemetery-world");
    if (!world) return;
    world.style.transition = smooth ? "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    world.style.transform =
      "translate3d(" + cemeteryMap.tx.toFixed(1) + "px, " + cemeteryMap.ty.toFixed(1) + "px, 0) scale(" + cemeteryMap.scale.toFixed(3) + ")";
    if ($("map-zoom-label")) {
      $("map-zoom-label").textContent = Math.round(cemeteryMap.scale * 100) + "%";
    }
  }

  function getEffectiveMinScale() {
    var vp = $("cemetery-viewport");
    var world = $("cemetery-world");
    if (!vp || !world) return cemeteryMap.minScale;
    var vw = vp.clientWidth || 360;
    var vh = vp.clientHeight || 480;
    var ww = world.offsetWidth || 2240;
    var wh = world.offsetHeight || 1220;
    return Math.max(cemeteryMap.minScale, vw / ww, vh / wh);
  }

  function clampMapPosition() {
    var vp = $("cemetery-viewport");
    var world = $("cemetery-world");
    if (!vp || !world) return;
    var vw = vp.clientWidth || 360;
    var vh = vp.clientHeight || 480;
    var minS = getEffectiveMinScale();
    if (cemeteryMap.scale < minS) cemeteryMap.scale = minS;

    var ww = (world.offsetWidth || 2240) * cemeteryMap.scale;
    var wh = (world.offsetHeight || 1220) * cemeteryMap.scale;

    // Cero margen exterior: el paisaje siempre cubre el 100% del viewport de borde a borde
    cemeteryMap.tx = Math.min(0, Math.max(vw - ww, cemeteryMap.tx));
    cemeteryMap.ty = Math.min(0, Math.max(vh - wh, cemeteryMap.ty));
  }

  function zoomMapAt(targetScale, focalX, focalY, smooth) {
    var vp = $("cemetery-viewport");
    if (!vp) return;
    var prev = cemeteryMap.scale;
    var minS = getEffectiveMinScale();
    var next = Math.max(minS, Math.min(cemeteryMap.maxScale, targetScale));
    if (focalX === undefined) focalX = vp.clientWidth / 2;
    if (focalY === undefined) focalY = vp.clientHeight / 2;

    cemeteryMap.tx = focalX - ((focalX - cemeteryMap.tx) * next) / prev;
    cemeteryMap.ty = focalY - ((focalY - cemeteryMap.ty) * next) / prev;
    cemeteryMap.scale = next;
    clampMapPosition();
    applyMapTransform(smooth);
  }

  function fitCemeteryMap() {
    var vp = $("cemetery-viewport");
    var world = $("cemetery-world");
    if (!vp || !world || vp.clientWidth === 0) return;

    var vw = vp.clientWidth;
    var vh = vp.clientHeight;
    var ww = world.offsetWidth || 2240;
    var wh = world.offsetHeight || 1220;

    // Encuadre panorámico a pantalla completa sin ningún margen exterior
    var minCover = Math.max(vw / ww, vh / wh);
    var ideal = vw < 640 ? Math.max(minCover, 0.56) : Math.max(minCover, 0.68);
    cemeteryMap.scale = Math.min(1.0, ideal);
    cemeteryMap.tx = (vw - ww * cemeteryMap.scale) / 2;
    cemeteryMap.ty = 0;
    clampMapPosition();
    applyMapTransform(true);
  }

  function initCemeteryMap() {
    var vp = $("cemetery-viewport");
    if (!vp) return;

    var pointers = new Map();
    var dragStartX = 0;
    var dragStartY = 0;
    var lastX = 0;
    var lastY = 0;
    var pinchStartDist = 0;
    var pinchStartScale = 1;
    var lastMidX = 0;
    var lastMidY = 0;
    var lastTapTime = 0;

    function getPair() {
      var vals = Array.from(pointers.values());
      return [vals[0], vals[1]];
    }

    vp.addEventListener("pointerdown", function (e) {
      if (e.target.closest("button, a, input, select")) return;
      vp.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      cemeteryMap.didDrag = false;
      cemeteryMap.hasUserInteracted = true;

      if (pointers.size === 1) {
        dragStartX = lastX = e.clientX;
        dragStartY = lastY = e.clientY;
        vp.classList.add("dragging");
      } else if (pointers.size === 2) {
        var pair = getPair();
        pinchStartDist = Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y) || 1;
        pinchStartScale = cemeteryMap.scale;
        lastMidX = (pair[0].x + pair[1].x) / 2;
        lastMidY = (pair[0].y + pair[1].y) / 2;
        cemeteryMap.didDrag = true;
      }
    });

    vp.addEventListener("pointermove", function (e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        var dx = e.clientX - lastX;
        var dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 7) {
          cemeteryMap.didDrag = true;
        }
        cemeteryMap.tx += dx;
        cemeteryMap.ty += dy;
        clampMapPosition();
        applyMapTransform(false);
      } else if (pointers.size === 2) {
        var pair = getPair();
        var dist = Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y) || 1;
        var midX = (pair[0].x + pair[1].x) / 2;
        var midY = (pair[0].y + pair[1].y) / 2;
        var rect = vp.getBoundingClientRect();

        cemeteryMap.tx += midX - lastMidX;
        cemeteryMap.ty += midY - lastMidY;
        lastMidX = midX;
        lastMidY = midY;

        var targetScale = pinchStartScale * (dist / pinchStartDist);
        zoomMapAt(targetScale, midX - rect.left, midY - rect.top, false);
      }
    });

    function endPointer(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        vp.classList.remove("dragging");
        // Doble toque rápido para acercar o encuadrar
        if (!cemeteryMap.didDrag && !e.target.closest("button, [data-open]")) {
          var now = Date.now();
          if (now - lastTapTime < 300) {
            var rect = vp.getBoundingClientRect();
            if (cemeteryMap.scale < 1.35) {
              zoomMapAt(1.85, e.clientX - rect.left, e.clientY - rect.top, true);
            } else {
              fitCemeteryMap();
            }
            lastTapTime = 0;
          } else {
            lastTapTime = now;
          }
        }
        setTimeout(function () { cemeteryMap.didDrag = false; }, 60);
      } else if (pointers.size === 1) {
        var remaining = Array.from(pointers.values())[0];
        lastX = remaining.x;
        lastY = remaining.y;
      }
    }

    vp.addEventListener("pointerup", endPointer);
    vp.addEventListener("pointercancel", endPointer);

    // Zoom con rueda / trackpad
    vp.addEventListener("wheel", function (e) {
      e.preventDefault();
      cemeteryMap.hasUserInteracted = true;
      var rect = vp.getBoundingClientRect();
      var factor = e.deltaY < 0 ? 1.14 : 0.88;
      zoomMapAt(cemeteryMap.scale * factor, e.clientX - rect.left, e.clientY - rect.top, false);
    }, { passive: false });

    // Botones flotantes +, − y Encuadrar
    $("btn-map-zoom-in").addEventListener("click", function () {
      cemeteryMap.hasUserInteracted = true;
      zoomMapAt(cemeteryMap.scale * 1.28, undefined, undefined, true);
    });
    $("btn-map-zoom-out").addEventListener("click", function () {
      cemeteryMap.hasUserInteracted = true;
      zoomMapAt(cemeteryMap.scale / 1.28, undefined, undefined, true);
    });
    $("btn-map-reset").addEventListener("click", function () {
      cemeteryMap.hasUserInteracted = false;
      fitCemeteryMap();
    });

    window.addEventListener("resize", function () {
      if (state.view === "cemetery") {
        clampMapPosition();
        applyMapTransform(false);
      }
    });
  }

  function renderCemetery() {
    var list = state.tombstones.slice();
    renderCemeteryStats();

    $("cemetery-empty").hidden = list.length > 0;

    // Sort
    if (state.cemeterySort === "candles" || state.cemeterySort === "flowers" || state.cemeterySort === "laugh" || state.cemeterySort === "cry") {
      var key = state.cemeterySort;
      list.sort(function (a, b) {
        return ((b.reactions && b.reactions[key]) || 0) - ((a.reactions && a.reactions[key]) || 0);
      });
    } else {
      list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    }

    if (state.showPodium) {
      renderPodium();
    }

    var grid = $("cemetery-grid");
    var existingById = {};
    Array.prototype.slice.call(grid.children).forEach(function (el) {
      if (el.dataset && el.dataset.tombId) existingById[el.dataset.tombId] = el;
    });

    var keepIds = {};
    list.forEach(function (t, idx) {
      keepIds[t.id] = true;
      var plot = existingById[t.id];
      if (plot) {
        updatePlotInPlace(plot, t, true);
        // Only reorder DOM if sorting changed position
        if (grid.children[idx] !== plot) {
          grid.insertBefore(plot, grid.children[idx] || null);
        }
      } else {
        plot = createPlotElement(t, idx);
        grid.insertBefore(plot, grid.children[idx] || null);
      }
    });

    Object.keys(existingById).forEach(function (id) {
      if (!keepIds[id]) existingById[id].remove();
    });
  }

  function reactButtonHtml(id, kind, icon, count, title) {
    var activeClass = hasVoted(id, kind) ? " voted" : "";
    return (
      '<button type="button" class="react-btn' + activeClass + '" data-kind="' + kind + '" title="' + title + '">' +
        "<span>" + icon + '</span><span data-rcount="1">' + count + "</span>" +
      "</button>"
    );
  }

  async function toggleReaction(id, kind) {
    var already = hasVoted(id, kind);
    var delta = already ? -1 : 1;
    setVoted(id, kind, !already);

    // Actualización inmediata solo sobre esta lápida (cero rebote en el resto)
    var localTarget = state.tombstones.find(function (x) { return x.id === id; });
    if (localTarget) {
      localTarget.reactions = localTarget.reactions || {};
      localTarget.reactions[kind] = Math.max(0, Number(localTarget.reactions[kind] || 0) + delta);
      var plotEl = $("cemetery-grid").querySelector('[data-tomb-id="' + id + '"]');
      if (plotEl) {
        updatePlotInPlace(plotEl, localTarget, true);
        if (delta > 0 && (kind === "cry" || kind === "laugh")) {
          spawnFloatingEmoji(plotEl.querySelector(".emoji-burst-layer"), kind === "cry" ? "😭" : "😂");
        }
      }
      renderCemeteryStats();
      if (state.showPodium) renderPodium();
      if (state.detailId === id) {
        syncDetailReactions(localTarget, true);
        if (delta > 0 && (kind === "cry" || kind === "laugh")) {
          var detailStage = $("modal-detail").querySelector(".detail-monument-stage");
          spawnFloatingEmoji(detailStage, kind === "cry" ? "😭" : "😂");
        }
      }
    }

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
        var updatedPlot = $("cemetery-grid").querySelector('[data-tomb-id="' + id + '"]');
        if (updatedPlot) updatePlotInPlace(updatedPlot, data.tombstone, true);
        renderCemeteryStats();
        if (state.showPodium) renderPodium();
        if (state.detailId === id) syncDetailReactions(data.tombstone, true);
      }
    } catch (e) {}
  }

  function syncDetailReactions(t, animateNew) {
    var r = t.reactions || {};
    syncOfferingsContainer($("detail-offerings"), t.id, r.candles || 0, r.flowers || 0, animateNew);
    var counts = {
      candles: r.candles || 0,
      flowers: r.flowers || 0,
      cry: r.cry || 0,
      laugh: r.laugh || 0
    };
    $("detail-reactions").querySelectorAll(".react-btn").forEach(function (btn) {
      var k = btn.dataset.kind;
      btn.classList.toggle("voted", hasVoted(t.id, k));
      var c = btn.querySelector("[data-rcount]");
      if (c) c.textContent = String(counts[k] || 0);
    });
  }

  function renderPodium() {
    var panel = $("podium-panel");
    var grid = $("podium-grid");
    panel.hidden = !state.showPodium;
    if (!state.showPodium) return;

    var categories = [
      { key: "laugh", title: "😂 Más Risas", unit: "risa", plural: "risas" },
      { key: "cry", title: "😭 Más Llantos", unit: "llanto", plural: "llantos" },
      { key: "candles", title: "🕯️ Más Velas", unit: "vela", plural: "velas" },
      { key: "flowers", title: "🌹 Más Flores", unit: "flor", plural: "flores" }
    ];

    grid.innerHTML = "";
    categories.forEach(function (cat) {
      var best = null;
      var bestVal = 0;
      state.tombstones.forEach(function (t) {
        var val = (t.reactions && t.reactions[cat.key]) || 0;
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
            '<div class="podium-score">' + bestVal + " " + (bestVal === 1 ? cat.unit : cat.plural) + "</div>" +
          "</div>";
      } else {
        card.innerHTML =
          "<div>" +
            '<div class="podium-cat">' + cat.title + "</div>" +
            '<div class="podium-score">Sin reacciones todavía</div>' +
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
    var r = t.reactions || {};
    $("detail-img").src = t.imageUrl;
    var detailOff = $("detail-offerings");
    detailOff.innerHTML = "";
    syncOfferingsContainer(detailOff, t.id, r.candles || 0, r.flowers || 0, false);
    $("detail-name").textContent = d.name || t.author || "Anónimo";
    $("detail-dates").textContent = d.dates || "";
    $("detail-epitaph").textContent = d.epitaph || "Sin epitafio";
    $("detail-epitaph").hidden = !d.epitaph;
    $("detail-cause").textContent = d.cause || "";
    $("detail-cause").hidden = !d.cause;
    $("detail-download").href = t.imageUrl;
    $("detail-download").download = "lapida-" + (t.number || 1) + ".png";

    var reactBox = $("detail-reactions");
    reactBox.innerHTML =
      reactButtonHtml(t.id, "candles", "🕯️ Vela", r.candles || 0, "Añadir vela") +
      reactButtonHtml(t.id, "flowers", "🌹 Flor", r.flowers || 0, "Añadir flor") +
      reactButtonHtml(t.id, "cry", "😭 Llanto", r.cry || 0, "Reaccionar con llanto") +
      reactButtonHtml(t.id, "laugh", "😂 Risas", r.laugh || 0, "Reaccionar con risas");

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
    requestAnimationFrame(fitCemeteryMap);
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
      setEditorStep(1, true);
      renderEditorPreview();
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

    $("btn-modal-wa").addEventListener("click", shareOnWhatsApp);
  }

  // ==================== ARRANQUE ====================
  async function init() {
    buildEditorControls();
    bindEditorEvents();
    bindGlobalAndPanelEvents();
    initMiniPreviewObserver();
    initCemeteryMap();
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
