import fs from "fs/promises";
import path from "path";

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const FILE = path.join(process.cwd(), "data", "list.json");

async function redis(cmd) {
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd), cache: "no-store" });
  return (await r.json()).result;
}

export async function readList() {
  if (URL_ && TOKEN) {
    const v = await redis(["GET", "list"]);
    return v ? JSON.parse(v) : [];
  }
  try { return JSON.parse(await fs.readFile(FILE, "utf8")); } catch { return []; }
}

export async function writeList(list) {
  if (URL_ && TOKEN) { await redis(["SET", "list", JSON.stringify(list)]); return; }
  if (process.env.VERCEL) throw new Error("Base de données non configurée (Upstash Redis)");
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(list));
}
