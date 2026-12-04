import { getStore } from "@netlify/blobs";

const startedAt = new Date().toISOString();

export default async (req, context) => {
  const url = new URL(req.url);
  const { pathname } = url;

  if (pathname === "/api/health" && req.method === "GET") {
    return Response.json({
      ok: true,
      service: "gift-circle-server",
      startedAt,
      now: new Date().toISOString(),
    });
  }

  if (pathname === "/api/storage-test" && (req.method === "GET" || req.method === "POST")) {
    try {
      const store = getStore("gift-circle-health");
      const key = "phase0-probe";
      const payload = {
        message: "Netlify Blobs persistence check",
        writtenAt: new Date().toISOString(),
        nonce: Math.random().toString(36).slice(2, 10),
      };

      await store.setJSON(key, payload);
      const readBack = await store.get(key, { type: "json" });

      const matched = Boolean(
        readBack &&
          readBack.nonce === payload.nonce &&
          readBack.writtenAt === payload.writtenAt
      );

      return Response.json({
        ok: matched,
        storage: "netlify-blobs",
        wrote: payload,
        read: readBack,
      });
    } catch (error) {
      return Response.json(
        {
          ok: false,
          storage: "netlify-blobs",
          error: error?.message || String(error),
        },
        { status: 500 }
      );
    }
  }

  return new Response("Not found", { status: 404 });
};
