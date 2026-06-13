import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { review, type Rating, type CardScheduling } from "@/lib/fsrs";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const cardId = Number(body?.cardId);
  const rating = Number(body?.rating) as Rating;
  if (!Number.isInteger(cardId)) {
    return NextResponse.json({ error: "cardId is required" }, { status: 400 });
  }
  if (![1, 2, 3, 4].includes(rating)) {
    return NextResponse.json({ error: "rating must be 1..4" }, { status: 400 });
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, stability, difficulty, reps, lapses, state, last_review, due FROM cards WHERE id = ?`
    )
    .get(cardId) as any;
  if (!row) return NextResponse.json({ error: "card not found" }, { status: 404 });

  const current: CardScheduling = {
    stability: row.stability,
    difficulty: row.difficulty,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state,
    lastReview: row.last_review,
    due: row.due,
  };
  const next = review(current, rating, Date.now());

  db.prepare(
    `UPDATE cards SET stability=?, difficulty=?, reps=?, lapses=?, state=?, last_review=?, due=? WHERE id=?`
  ).run(
    next.stability,
    next.difficulty,
    next.reps,
    next.lapses,
    next.state,
    next.lastReview,
    next.due,
    cardId
  );

  return NextResponse.json({ ok: true, scheduling: next });
}
