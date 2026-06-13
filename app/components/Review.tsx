"use client";

import { useCallback, useEffect, useState } from "react";

type Card = {
  id: number;
  itemId: number;
  itemTitle: string;
  itemUrl: string | null;
  question: string;
  answer: string;
  state: string;
  reps: number;
};

const RATINGS: { v: 1 | 2 | 3 | 4; label: string; color: string }[] = [
  { v: 1, label: "Again", color: "var(--danger)" },
  { v: 2, label: "Hard", color: "var(--warn)" },
  { v: 3, label: "Good", color: "var(--accent)" },
  { v: 4, label: "Easy", color: "var(--accent-2)" },
];

export default function Review() {
  const [card, setCard] = useState<Card | null>(null);
  const [dueCount, setDueCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setRevealed(false);
    const res = await fetch("/api/review/next");
    const d = await res.json();
    setCard(d.card);
    setDueCount(d.dueCount);
    setTotal(d.total);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function grade(rating: number) {
    if (!card) return;
    await fetch("/api/review/grade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: card.id, rating }),
    });
    await load();
  }

  if (loading) return <div className="muted">불러오는 중…</div>;

  if (total === 0)
    return (
      <div className="card muted" data-testid="review-none">
        복습 카드가 없습니다. Capture 탭에서 자료를 추가하면 자동으로 카드가 생성됩니다.
      </div>
    );

  if (!card)
    return (
      <div className="card" data-testid="review-done">
        <div style={{ fontSize: 16, marginBottom: 6 }}>오늘 복습 완료! 🎉</div>
        <div className="muted">지금 예정된 카드가 없습니다. 전체 {total}개 · 망각곡선에 따라 다시 등장합니다.</div>
      </div>
    );

  return (
    <div className="col">
      <div className="muted" data-testid="review-progress">
        오늘 예정 {dueCount}개 · 전체 {total}개 · 상태 {card.state}
      </div>
      <div className="card col" data-testid="review-card">
        <div className="muted" style={{ fontSize: 12 }}>{card.itemTitle}</div>
        <div style={{ fontSize: 16, lineHeight: 1.6 }}>{card.question}</div>

        {!revealed ? (
          <button className="btn ghost" data-testid="review-reveal" onClick={() => setRevealed(true)}>
            정답 보기
          </button>
        ) : (
          <>
            <div
              data-testid="review-answer"
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: "var(--accent-2)",
                padding: "8px 0",
                borderTop: "1px solid var(--border)",
              }}
            >
              {card.answer}
            </div>
            <div className="row" data-testid="review-ratings">
              {RATINGS.map((r) => (
                <button
                  key={r.v}
                  className="btn"
                  data-testid={`rate-${r.v}`}
                  style={{ background: r.color, flex: 1 }}
                  onClick={() => grade(r.v)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
