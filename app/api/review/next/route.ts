import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const card = db
    .prepare(
      `SELECT c.id, c.item_id, c.question, c.answer, c.due, c.state, c.reps,
              c.stability, c.difficulty, c.lapses, c.last_review,
              i.title AS item_title, i.url AS item_url
       FROM cards c JOIN items i ON i.id = c.item_id
       WHERE c.due <= ?
       ORDER BY c.due ASC
       LIMIT 1`
    )
    .get(nowIso) as any;

  const dueCount = (
    db.prepare(`SELECT COUNT(*) AS n FROM cards WHERE due <= ?`).get(nowIso) as any
  ).n;
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM cards`).get() as any).n;

  return NextResponse.json({
    card: card
      ? {
          id: card.id,
          itemId: card.item_id,
          itemTitle: card.item_title,
          itemUrl: card.item_url,
          question: card.question,
          answer: card.answer,
          state: card.state,
          reps: card.reps,
        }
      : null,
    dueCount,
    total,
  });
}
