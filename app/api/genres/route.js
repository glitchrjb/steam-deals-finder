import { NextResponse } from "next/server";
const cache = globalThis.__genres || (globalThis.__genres = new Map());

export async function GET(req) {
  const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").filter(Boolean).slice(0, 60);
  const out = {};
  await Promise.all(ids.map(async (id) => {
    if (cache.has(id)) { out[id] = cache.get(id); return; }
    try {
      const r = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=genres&l=english`);
      const j = await r.json();
      const g = (j?.[id]?.data?.genres || []).map((x) => x.description);
      cache.set(id, g); out[id] = g;
    } catch { out[id] = []; }
  }));
  return NextResponse.json(out);
}
