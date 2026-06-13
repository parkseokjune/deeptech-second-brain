import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ingest } from "@/lib/ingest";

export const runtime = "nodejs";

export async function GET() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, title, url, source_type, authors, year, summary, tags, created_at,
              (SELECT COUNT(*) FROM cards c WHERE c.item_id = items.id) AS card_count
       FROM items ORDER BY id DESC`
    )
    .all() as any[];
  const items = rows.map((r) => ({
    id: r.id,
    title: r.title,
    url: r.url,
    sourceType: r.source_type,
    authors: JSON.parse(r.authors || "[]"),
    year: r.year,
    summary: r.summary,
    tags: JSON.parse(r.tags || "[]"),
    createdAt: r.created_at,
    cardCount: r.card_count,
  }));
  return NextResponse.json({ items, count: items.length });
}

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const { title, content, url, sourceType, authors, year } = body || {};
  if (!title || typeof title !== "string") {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }
  if (!content || typeof content !== "string") {
    return NextResponse.json({ error: "content is required" }, { status: 400 });
  }
  try {
    const db = getDb();
    const result = ingest(db, {
      title,
      content,
      url,
      sourceType,
      authors: Array.isArray(authors) ? authors : undefined,
      year: typeof year === "number" ? year : undefined,
    });
    return NextResponse.json({ ok: true, item: result }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? e) }, { status: 500 });
  }
}
