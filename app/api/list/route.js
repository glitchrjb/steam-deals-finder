import { NextResponse } from "next/server";
import { readList, writeList } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json({ list: await readList() }); }
  catch (e) { return NextResponse.json({ list: [], error: e.message }, { status: 500 }); }
}

// body: { id: "620", action: "add" | "remove" }
export async function POST(req) {
  const secret = process.env.LIST_KEY; // mot de passe optionnel pour protéger ta liste
  if (secret && req.headers.get("x-key") !== secret)
    return NextResponse.json({ error: "Mot de passe incorrect" }, { status: 401 });
  try {
    const { id, action } = await req.json();
    let list = await readList();
    list = list.filter((x) => x !== String(id));
    if (action === "add") list.push(String(id));
    await writeList(list);
    return NextResponse.json({ list });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
