import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const STORE_NAME = "lapidas-party";
const SETTINGS_KEY = "meta/settings";
const TOMB_PREFIX = "tomb/";
const IMG_PREFIX = "img/";

const DEFAULT_SETTINGS = {
  partyTitle: "El cementerio",
  partySubtitle: "Crea tu propia lápida",
  partyDate: String(new Date().getFullYear()),
  allowVoting: true,
  preferredHostIp: ""
};

function getPartyStore() {
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function errorResponse(status, message) {
  return jsonResponse({ error: message }, status);
}

function sanitizeId(raw) {
  return String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "");
}

function decodePngDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/s);
  if (!match) return null;
  return Buffer.from(match[2], "base64");
}

async function loadSettings(store) {
  const saved = await store.get(SETTINGS_KEY, { type: "json" }).catch(() => null);
  return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === "object" ? saved : {}) };
}

async function listAllTombstones(store) {
  const { blobs } = await store.list({ prefix: TOMB_PREFIX });
  if (!blobs || blobs.length === 0) return [];
  const entries = await Promise.all(
    blobs.map((b) => store.get(b.key, { type: "json" }).catch(() => null))
  );
  return entries
    .filter((x) => x && typeof x === "object" && x.id)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function getEnvVar(key) {
  if (typeof Netlify !== "undefined" && Netlify.env && typeof Netlify.env.get === "function") {
    return Netlify.env.get(key) || "";
  }
  return (process.env && process.env[key]) || "";
}

function checkHostPin(req) {
  const requiredPin = getEnvVar("HOST_PIN").trim();
  if (!requiredPin) return true;
  const provided = (req.headers.get("x-host-pin") || "").trim();
  return provided === requiredPin;
}

export default async function handler(req) {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const store = getPartyStore();

  try {
    // GET /api/info
    if (method === "GET" && path === "/api/info") {
      const [settings, items] = await Promise.all([
        loadSettings(store),
        listAllTombstones(store)
      ]);
      const printedCount = items.filter((x) => x.printed).length;
      return jsonResponse({
        mode: "cloud",
        ips: [],
        activeIp: "",
        port: 443,
        joinUrl: url.origin,
        pinProtected: Boolean(getEnvVar("HOST_PIN").trim()),
        settings,
        stats: {
          total: items.length,
          printed: printedCount,
          pending: items.length - printedCount
        }
      });
    }

    // GET /api/tombstones
    if (method === "GET" && path === "/api/tombstones") {
      const items = await listAllTombstones(store);
      return jsonResponse({ tombstones: items });
    }

    // POST /api/tombstones
    if (method === "POST" && path === "/api/tombstones") {
      const payload = await req.json().catch(() => null);
      if (!payload || typeof payload !== "object") {
        return errorResponse(400, "JSON inválido");
      }

      const imgBuffer = decodePngDataUrl(payload.imageDataUrl);
      if (!imgBuffer || imgBuffer.length === 0) {
        return errorResponse(400, "Imagen de lápida ausente o inválida");
      }
      if (imgBuffer.length > 5 * 1024 * 1024) {
        return errorResponse(413, "La imagen es demasiado grande");
      }

      const tid = crypto.randomBytes(5).toString("hex");
      const existing = await listAllTombstones(store);
      const nextNum = existing.reduce((max, x) => Math.max(max, Number(x.number || 0)), 0) + 1;
      const design = payload.design && typeof payload.design === "object" ? payload.design : {};

      const entry = {
        id: tid,
        number: nextNum,
        createdAt: Date.now(),
        imageUrl: `/images/${tid}.png`,
        author: String(payload.author || design.name || "Anónimo").slice(0, 60),
        design: {
          header: String(design.header || "").slice(0, 40),
          name: String(design.name || "").slice(0, 60),
          dates: String(design.dates || "").slice(0, 40),
          epitaph: String(design.epitaph || "").slice(0, 240),
          cause: String(design.cause || "").slice(0, 140),
          shape: design.shape || "arch",
          stone: design.stone || "carrara",
          font: design.font || "ibarra",
          hierarchy: design.hierarchy || "monumental",
          nameSize: design.nameSize || "md",
          epitaphSize: design.epitaphSize || "md",
          caseMode: design.caseMode || "auto",
          ornament: design.ornament || "laurel",
          decorations: Array.isArray(design.decorations) ? design.decorations.slice(0, 6) : [],
          border: design.border || "double",
          engraving: design.engraving || "chiseled",
          moss: Number(design.moss ?? 20),
          cracks: Number(design.cracks ?? 15),
          hasPhoto: Boolean(design.hasPhoto)
        },
        reactions: { candles: 0, flowers: 0, cry: 0, laugh: 0 },
        votes: { graciosa: 0, dramatica: 0, poetica: 0 },
        printed: false,
        printedCount: 0
      };

      const arrayBuf = imgBuffer.buffer.slice(
        imgBuffer.byteOffset,
        imgBuffer.byteOffset + imgBuffer.byteLength
      );

      await Promise.all([
        store.set(`${IMG_PREFIX}${tid}`, arrayBuf, {
          metadata: { contentType: "image/png" }
        }),
        store.setJSON(`${TOMB_PREFIX}${tid}`, entry)
      ]);

      return jsonResponse({ tombstone: entry }, 201);
    }

    // POST /api/tombstones/:id/react
    const reactMatch = path.match(/^\/api\/tombstones\/([a-zA-Z0-9_-]+)\/react$/);
    if (method === "POST" && reactMatch) {
      const tid = sanitizeId(reactMatch[1]);
      const payload = await req.json().catch(() => ({}));
      const kind = payload.kind;
      const delta = Number(payload.delta ?? 1) >= 0 ? 1 : -1;

      const target = await store.get(`${TOMB_PREFIX}${tid}`, { type: "json" }).catch(() => null);
      if (!target) return errorResponse(404, "Lápida no encontrada");

      if (kind === "candles" || kind === "flowers" || kind === "cry" || kind === "laugh") {
        target.reactions = target.reactions || {};
        target.reactions[kind] = Math.max(0, Number(target.reactions[kind] || 0) + delta);
      } else if (kind === "graciosa" || kind === "dramatica" || kind === "poetica") {
        target.votes = target.votes || {};
        target.votes[kind] = Math.max(0, Number(target.votes[kind] || 0) + delta);
      } else {
        return errorResponse(400, "Tipo de reacción no válido");
      }

      await store.setJSON(`${TOMB_PREFIX}${tid}`, target);
      return jsonResponse({ tombstone: target });
    }

    // POST /api/tombstones/:id/printed
    const printedMatch = path.match(/^\/api\/tombstones\/([a-zA-Z0-9_-]+)\/printed$/);
    if (method === "POST" && printedMatch) {
      if (!checkHostPin(req)) return errorResponse(401, "PIN de anfitrión requerido");
      const tid = sanitizeId(printedMatch[1]);
      const payload = await req.json().catch(() => ({}));
      const target = await store.get(`${TOMB_PREFIX}${tid}`, { type: "json" }).catch(() => null);
      if (!target) return errorResponse(404, "Lápida no encontrada");

      if (payload.printed === undefined || payload.printed === null) {
        target.printed = !Boolean(target.printed);
      } else {
        target.printed = Boolean(payload.printed);
      }
      if (target.printed && payload.increment !== false) {
        target.printedCount = Number(target.printedCount || 0) + 1;
      }

      await store.setJSON(`${TOMB_PREFIX}${tid}`, target);
      return jsonResponse({ tombstone: target });
    }

    // POST /api/tombstones/batch-printed
    if (method === "POST" && path === "/api/tombstones/batch-printed") {
      if (!checkHostPin(req)) return errorResponse(401, "PIN de anfitrión requerido");
      const payload = await req.json().catch(() => ({}));
      const ids = Array.isArray(payload.ids) ? payload.ids.map(sanitizeId).filter(Boolean) : [];

      await Promise.all(
        ids.map(async (tid) => {
          const target = await store.get(`${TOMB_PREFIX}${tid}`, { type: "json" }).catch(() => null);
          if (!target) return;
          target.printed = true;
          target.printedCount = Number(target.printedCount || 0) + 1;
          await store.setJSON(`${TOMB_PREFIX}${tid}`, target);
        })
      );

      return jsonResponse({ ok: true, count: ids.length });
    }

    // DELETE /api/tombstones/:id
    const delMatch = path.match(/^\/api\/tombstones\/([a-zA-Z0-9_-]+)$/);
    if (method === "DELETE" && delMatch) {
      if (!checkHostPin(req)) return errorResponse(401, "PIN de anfitrión requerido");
      const tid = sanitizeId(delMatch[1]);
      await Promise.all([
        store.delete(`${TOMB_PREFIX}${tid}`).catch(() => {}),
        store.delete(`${IMG_PREFIX}${tid}`).catch(() => {})
      ]);
      return jsonResponse({ ok: true, id: tid });
    }

    // POST /api/settings
    if (method === "POST" && path === "/api/settings") {
      if (!checkHostPin(req)) return errorResponse(401, "PIN de anfitrión requerido");
      const payload = await req.json().catch(() => ({}));
      const settings = await loadSettings(store);
      for (const key of ["partyTitle", "partySubtitle", "partyDate", "preferredHostIp"]) {
        if (typeof payload[key] === "string") {
          settings[key] = payload[key].slice(0, 100);
        }
      }
      if ("allowVoting" in payload) {
        settings.allowVoting = Boolean(payload.allowVoting);
      }
      await store.setJSON(SETTINGS_KEY, settings);
      return jsonResponse({ settings });
    }

    return errorResponse(404, "Endpoint no encontrado");
  } catch (err) {
    console.error("API error:", err);
    return errorResponse(500, "Error interno del servidor");
  }
}

export const config = {
  path: "/api/*"
};
