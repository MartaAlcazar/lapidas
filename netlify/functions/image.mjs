import { getStore } from "@netlify/blobs";

const STORE_NAME = "lapidas-party";
const IMG_PREFIX = "img/";

export default async function handler(req) {
  const url = new URL(req.url);
  const rawName = url.pathname.replace(/^\/images\//, "");
  const id = rawName.replace(/\.png$/i, "").replace(/[^a-zA-Z0-9_-]/g, "");

  if (!id) {
    return new Response("Not found", { status: 404 });
  }

  const store = getStore({ name: STORE_NAME, consistency: "strong" });
  const data = await store.get(`${IMG_PREFIX}${id}`, { type: "arrayBuffer" }).catch(() => null);

  if (!data) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(data, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable"
    }
  });
}

export const config = {
  path: "/images/:filename"
};
