import Link from "next/link";

const CARDS = [
  ["/promo", "🏷️", "Jeux en promotion", "Filtre par % de réduction, prix et genre, trié sur tout Steam."],
  ["/catalogue", "📚", "Tout le catalogue Steam", "Tous les jeux, avec ou sans promo, sans rien taper."],
  ["/gratuits-promo", "🎁", "Devenus gratuits", "Jeux payants offerts en ce moment (-100%)."],
  ["/gratuits", "🆓", "Toujours gratuits", "Les jeux free-to-play."],
];

export default function Home() {
  return (
    <main>
      <h1>hello</h1>
      <h1>🎮 Steam Deals</h1>
      <div className="grid">
        {CARDS.map(([href, icon, title, text]) => (
          <Link key={href} href={href} className="card home">
            <div className="body"><h3>{icon} {title}</h3><small>{text}</small></div>
          </Link>
        ))}
      </div>
    </main>
  );
}
