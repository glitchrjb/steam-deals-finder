import { NextResponse } from "next/server";

const H = { "User-Agent": "Mozilla/5.0 (steam-deals)", Accept: "application/json" };
const thumb = (id) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/header.jpg`;
const fromCS = (d) => ({
  id: String(d.steamAppID), title: d.title, savings: Math.round(Number(d.savings)),
  sale: d.salePrice, normal: d.normalPrice, rating: Number(d.steamRatingPercent) || 0, thumb: thumb(d.steamAppID), thumb2: d.thumb,
});

async function getJson(url) {
  const r = await fetch(url, { headers: H, cache: "no-store" });
  const t = await r.text();
  if (!r.ok && !t.trim().startsWith("{") && !t.trim().startsWith("[")) throw new Error(`${new URL(url).host} a répondu ${r.status}: ${t.slice(0, 120)}`);
  try { return JSON.parse(t); } catch { throw new Error(`${new URL(url).host} a répondu ${r.status}: ${t.slice(0, 120)}`); }
}

// Recherche directe sur le magasin Steam (jeux en promo ou non)
async function steamSearch(q) {
  const j = await getJson(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&l=english&cc=us`);
  return (j.items || []).filter((i) => i.type === "app").map((i) => {
    const p = i.price;
    const initial = p ? p.initial / 100 : 0, final = p ? p.final / 100 : 0;
    return {
      id: String(i.id), title: i.name, savings: p && initial > 0 ? Math.round(((initial - final) / initial) * 100) : 0,
      sale: p ? final.toFixed(2) : "0.00", normal: p ? initial.toFixed(2) : "0.00", rating: 0, thumb: thumb(i.id), free: !p,
    };
  });
}


const TAGS = { Action: 19, Adventure: 21, RPG: 122, Strategy: 9, Simulation: 599, Sports: 701, Racing: 699, Indie: 492, Casual: 597, "Massively Multiplayer": 128 };
const dec = (t) => t.replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&reg;|&trade;|&#174;|&#8482;/g, "").trim();
const priceNum = (t) => { if (!t) return null; if (/free/i.test(t)) return 0; const n = parseFloat(t.replace(/[^\d.]/g, "")); return Number.isNaN(n) ? null : n; };

// Lit les lignes HTML de la page de recherche Steam
function parseRows(html) {
  const out = [], re = /data-ds-appid="(\d+)[^"]*"([\s\S]*?)<span class="title">([\s\S]*?)<\/span>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const blk = m[4], img = /<img[^>]+src="([^"]+)"/.exec(m[2]);
    const pct = /discount_pct">-?(\d+)%/.exec(blk), orig = /discount_original_price">([^<]*)</.exec(blk), fin = /discount_final_price[^"]*">([^<]*)</.exec(blk);
    const final = priceNum(fin?.[1]), normal = orig ? priceNum(orig[1]) : final;
    out.push({
      id: m[1], title: dec(m[3]), thumb2: img?.[1], savings: pct ? Number(pct[1]) : 0,
      sale: final == null ? null : final.toFixed(2), normal: normal == null ? null : normal.toFixed(2), rating: 0, thumb: thumb(m[1]),
    });
  }
  return out;
}

// Parcourt le catalogue Steam (tous les jeux / gratuits / devenus gratuits)
async function steamBrowse({ mode, q, min, max, sort, dir, genre, start }) {
  const p = new URLSearchParams({ query: "", start: 0, count: 50, infinite: 1, cc: "us", l: "english", ndl: 1, category1: 998 });
  const sortBy = sort === "Title" ? `Name_${dir.toUpperCase()}` : sort === "Price" ? `Price_${dir.toUpperCase()}` : sort === "Release" ? "Released_DESC" : "Reviews_DESC";
  p.set("sort_by", sortBy);
  if (q) p.set("term", q);
  if (TAGS[genre]) p.set("tags", TAGS[genre]);
  if (mode === "freepromo") { p.set("specials", 1); p.set("maxprice", "free"); }
  else if (mode === "free") p.set("maxprice", "free");
  else { if (min > 0 || mode === "promo") p.set("specials", 1); if (max < 100) p.set("maxprice", max); }

  let cursor = start, total = Infinity, steps = 0;
  const seen = new Map();
  while (steps < 6 && cursor < total && seen.size < 30) {
    p.set("start", cursor);
    const j = await getJson(`https://store.steampowered.com/search/results/?${p}`);
    if (!j.results_html) throw new Error("Steam n'a renvoyé aucun résultat exploitable");
    total = j.total_count || 0;
    for (const i of parseRows(j.results_html)) {
      if (seen.has(i.id) || i.savings < min) continue;
      if (max < 100 && i.sale != null && Number(i.sale) > max) continue;
      if (mode === "freepromo" && i.savings < 100) continue;
      if (mode === "free" && (i.savings >= 100 || Number(i.sale) !== 0)) continue;
      seen.set(i.id, i);
    }
    cursor += 50; steps++;
  }
  let items = [...seen.values()];
  if (sort === "Savings") items.sort((a, b) => (a.savings - b.savings) * (dir === "asc" ? 1 : -1));
  return { items, more: cursor < total, next: cursor, total };
}

async function steamApp(id) {
  const j = await getJson(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic,price_overview&cc=us&l=english`);
  const d = j?.[id]?.data; if (!d) return null;
  const po = d.price_overview;
  return { id: String(id), title: d.name, savings: po?.discount_percent || 0, sale: po ? (po.final / 100).toFixed(2) : "0.00", normal: po ? (po.initial / 100).toFixed(2) : "0.00", rating: 0, thumb: thumb(id) };
}

const KEY = { Savings: "savings", Price: "sale", Title: "title", Reviews: "rating", Metacritic: "rating" };

export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  try {
    if (sp.get("ids")) { // onglet "Ma liste"
      const ids = sp.get("ids").split(",").filter(Boolean).slice(0, 60);
      const res = await Promise.all(ids.map(async (id) => {
        try { const d = await getJson(`https://www.cheapshark.com/api/1.0/deals?storeID=1&steamAppID=${id}`); if (Array.isArray(d) && d[0]) return fromCS(d[0]); } catch {}
        try { return await steamApp(id); } catch { return null; }
      }));
      return NextResponse.json({ items: res.filter(Boolean), more: false });
    }

    const min = Number(sp.get("min") || 0), max = Number(sp.get("max") || 100);
    const page = Number(sp.get("page") || 0), sort = sp.get("sort") || "Savings";
    const dir = sp.get("dir") === "asc" ? "asc" : "desc", q = (sp.get("q") || "").trim();
    const noLimit = max >= 100;
    const okPrice = (i) => noLimit || Number(i.sale) <= max;

    const mode = sp.get("mode") || "promo";
    if (mode !== "promo") {
      const r = await steamBrowse({ mode, q, min, max, sort, dir, genre: sp.get("genre") || "", start: page });
      return NextResponse.json(r);
    }

    // ---- MODE RECHERCHE : tout Steam, avec ou sans promo ----
    if (q) {
      const errors = [];
      const [steam, cs] = await Promise.all([
        steamSearch(q).catch((e) => { errors.push(e.message); return []; }),
        getJson(`https://www.cheapshark.com/api/1.0/deals?storeID=1&title=${encodeURIComponent(q)}&pageSize=60`).catch((e) => { errors.push(e.message); return []; }),
      ]);
      const map = new Map();
      steam.forEach((i) => map.set(i.id, i));
      (Array.isArray(cs) ? cs : []).filter((d) => d.steamAppID).forEach((d) => { if (!map.has(String(d.steamAppID))) map.set(String(d.steamAppID), fromCS(d)); });
      if (!map.size && errors.length === 2) throw new Error(errors[0]);
      const k = KEY[sort] || "savings";
      const val = (i) => (k === "title" ? i.title.toLowerCase() : Number(i[k]) || 0);
      const items = [...map.values()].filter((i) => i.savings >= min && okPrice(i))
        .sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * (dir === "asc" ? 1 : -1));
      return NextResponse.json({ items, more: false });
    }

    // ---- MODE PARCOURIR : jeux en promo (triés par CheapShark) ----
    const url = `https://www.cheapshark.com/api/1.0/deals?storeID=1&onSale=1&pageSize=60&pageNumber=${page}&sortBy=${sort}&desc=${dir === "desc" ? 1 : 0}${noLimit ? "" : `&upperPrice=${max}`}`;
    const steamFallback = async (why) => {
      const r = await steamBrowse({ mode: "promo", q: "", min, max, sort, dir, genre: sp.get("genre") || "", start: sp.get("fb") ? page : 0 });
      return NextResponse.json({ ...r, fb: true, note: `Source de secours Steam (CheapShark indisponible : ${why}). Le tri par réduction ne s'applique qu'aux jeux déjà chargés.` });
    };
    if (sp.get("fb")) return await steamFallback("déjà basculé");
    let data;
    try {
      data = await getJson(url);
      if (!Array.isArray(data)) throw new Error(JSON.stringify(data).slice(0, 120));
    } catch (e) { return await steamFallback(e.message); }
    const items = data.filter((d) => d.steamAppID && Number(d.savings) >= min).map(fromCS);
    const last = data[data.length - 1];
    // Quand on trie par réduction décroissante, on s'arrête dès qu'on passe sous le minimum
    const more = data.length === 60 && !(sort === "Savings" && dir === "desc" && Number(last.savings) < min);
    return NextResponse.json({ items, more, next: page + 1 });
  } catch (e) {
    return NextResponse.json({ items: [], more: false, error: e.message }, { status: 500 });
  }
}
