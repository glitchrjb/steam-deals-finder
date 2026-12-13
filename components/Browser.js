"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";

const GENRES = ["Action", "Adventure", "RPG", "Strategy", "Simulation", "Sports", "Racing", "Indie", "Casual", "Massively Multiplayer"];
const NAV = [
  ["/promo", "🏷️ Promotions"],
  ["/catalogue", "📚 Catalogue"],
  ["/gratuits-promo", "🎁 Devenus gratuits"],
  ["/gratuits", "🆓 Toujours gratuits"],
];
const TITLES = { promo: "Jeux en promotion", all: "Tout le catalogue Steam", freepromo: "Jeux devenus gratuits (promo -100%)", free: "Jeux toujours gratuits" };

export default function Browser({ mode }) {
  const showPrice = mode === "promo" || mode === "all";
  const [total, setTotal] = useState(null);
  const [min, setMin] = useState(0);
  const [max, setMax] = useState(100); // 100 = illimité
  const [sort, setSort] = useState(showPrice ? "Savings" : "Reviews");
  const [dir, setDir] = useState("desc");
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState("");
  const [items, setItems] = useState([]);
  const [genres, setGenres] = useState({});
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fav, setFav] = useState([]);
  const [favItems, setFavItems] = useState([]);
  const [tab, setTab] = useState("all");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const fb = useRef(false);

  useEffect(() => {
    fetch("/api/list").then((r) => r.json()).then((d) => { setFav(d.list || []); if (d.error) setErr(d.error); });
  }, []);

  useEffect(() => {
    if (tab !== "fav") return;
    if (!fav.length) { setFavItems([]); return; }
    fetch(`/api/deals?ids=${fav.join(",")}`).then((r) => r.json()).then((d) => setFavItems(d.items || []));
  }, [tab, fav]);

  const toggleFav = async (id) => {
    const action = fav.includes(id) ? "remove" : "add";
    const post = (key) => fetch("/api/list", { method: "POST", headers: { "x-key": key }, body: JSON.stringify({ id, action }) });
    let key = "";
    try { key = localStorage.getItem("key") || ""; } catch {}
    let r = await post(key);
    if (r.status === 401) {
      key = prompt("Mot de passe de la liste :") || "";
      try { localStorage.setItem("key", key); } catch {}
      r = await post(key);
    }
    const d = await r.json();
    if (d.list) { setFav(d.list); setErr(""); } else setErr(d.error || "Erreur");
  };

  const load = useCallback(async (p, reset) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ min, max, sort, dir, q, mode, genre, page: p, ...(p > 0 && fb.current ? { fb: 1 } : {}) });
      const r = await fetch(`/api/deals?${params}`);
      const d = await r.json();
      setErr(d.error || ""); setNote(d.note || ""); fb.current = !!d.fb;
      setItems((prev) => (reset ? d.items : [...prev, ...d.items]));
      setMore(!!d.more); setPage(d.next ?? p + 1); setTotal(d.total ?? null);
      const ids = d.items.map((i) => i.id).slice(0, 60).join(",");
      if (ids) fetch(`/api/genres?ids=${ids}`).then((x) => x.json()).then((g) => setGenres((o) => ({ ...o, ...g })));
    } catch (e) { setErr("Impossible de contacter le serveur"); }
    finally { setLoading(false); }
  }, [min, max, sort, dir, q, mode, genre]);

  useEffect(() => { const t = setTimeout(() => load(0, true), 500); return () => clearTimeout(t); }, [load]);

  const base = tab === "all" ? items : favItems.filter((i) => i.title.toLowerCase().includes(q.toLowerCase()));
  const shown = base.filter((i) => !genre || tab === "fav" || mode !== "promo" || (genres[i.id] || []).includes(genre));

  return (
    <main>
      <nav className="nav">
        <Link href="/">🏠</Link>
        {NAV.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}
      </nav>
      <h1>{TITLES[mode]}</h1>
      <section className="filters">
        <label className="wide">Rechercher un jeu (avec ou sans promo)
          <input type="text" placeholder="Call of Duty, GTA, Assassin's Creed…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {showPrice && (<>
        <label>Réduction minimum : <b>{min === 0 ? "toutes (0%)" : `${min}% ou plus`}</b>
          <input type="range" min="0" max="100" step="5" value={min} onChange={(e) => setMin(+e.target.value)} />
        </label>
        <label>Prix maximum : <b>{max >= 100 ? "illimité" : `${max} $`}</b>
          <input type="range" min="0" max="100" step="1" value={max} onChange={(e) => setMax(+e.target.value)} />
        </label>
        </>)}
        <label>Genre
          <select value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">Tous</option>
            {GENRES.map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
        <label>Trier par
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {showPrice && <option value="Savings">Pourcentage de réduction</option>}
            {showPrice && <option value="Price">Prix</option>}
            <option value="Title">Nom (A-Z)</option>
            <option value="Reviews">Avis Steam</option>
            <option value="Release">Date de sortie</option>
          </select>
        </label>
        <label>Ordre
          <select value={dir} onChange={(e) => setDir(e.target.value)}>
            <option value="desc">Décroissant ↓</option>
            <option value="asc">Croissant ↑</option>
          </select>
        </label>
        <div className="tabs">
          <button className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>Tous</button>
          <button className={tab === "fav" ? "on" : ""} onClick={() => setTab("fav")}>⭐ Ma liste ({fav.length})</button>
        </div>
      </section>

      {note && <p className="count">ℹ️ {note}</p>}
      {err && <p className="count" style={{ color: "#ff7b72" }}>⚠️ {err}</p>}
      <p className="count">
        <b>{shown.length}</b> résultat{shown.length > 1 ? "s" : ""}{more && tab === "all" ? " (charger plus pour en voir d'autres)" : ""}
        {total != null && mode !== "promo" && tab === "all" && ` · ${total.toLocaleString("fr-FR")} jeux Steam correspondent aux filtres de recherche`}
        {tab === "all" && mode === "promo" && !q && " · Sans recherche, seuls les jeux en promo sont listés : tapez un nom pour voir aussi les jeux sans promo."}
      </p>
      <div className="grid">
        {shown.map((g) => (
          <article key={g.id} className="card">
            <img src={g.thumb} alt={g.title} loading="lazy" onError={(e) => { const el = e.currentTarget; if (g.thumb2 && el.src !== g.thumb2) el.src = g.thumb2; else el.style.visibility = "hidden"; }} />
            <div className="body">
              <h3>{g.title}</h3>
              <small>{(genres[g.id] || []).join(" · ")}</small>
              <div className="price">
                {g.savings > 0 && <span className="badge">-{g.savings}%</span>}
                {g.savings > 0 && <s>{g.normal} $</s>}
                <b>{g.sale == null ? "Prix indisponible" : Number(g.sale) === 0 ? "Gratuit" : `${g.sale} $`}</b>
              </div>
              <div className="actions">
                <a href={`https://store.steampowered.com/app/${g.id}`} target="_blank" rel="noreferrer">Voir sur Steam</a>
                <button onClick={() => toggleFav(g.id)}>{fav.includes(g.id) ? "⭐" : "☆"}</button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {loading && <p className="count">Chargement…</p>}
      {more && !loading && tab === "all" && <button className="more" onClick={() => load(page, false)}>Charger plus</button>}
    </main>
  );
}
