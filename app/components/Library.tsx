"use client";

import { useEffect, useState } from "react";

export type Item = {
  id: number;
  title: string;
  url: string | null;
  sourceType: string;
  authors: string[];
  year: number | null;
  summary: string;
  tags: string[];
  createdAt: string;
  cardCount: number;
};

type Props = { refreshKey: number };

export default function Library({ refreshKey }: Props) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/items")
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <div className="muted">불러오는 중…</div>;
  if (items.length === 0)
    return (
      <div className="card muted" data-testid="library-empty">
        아직 저장된 자료가 없습니다. Capture 탭에서 첫 자료를 추가해보세요.
      </div>
    );

  return (
    <div className="col" data-testid="library-list">
      <div className="muted">{items.length}개 자료</div>
      {items.map((it) => (
        <div className="card" key={it.id} data-testid="library-item">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <strong style={{ fontSize: 16 }}>{it.title}</strong>
            <span className="tag">{it.sourceType}</span>
          </div>
          <div className="muted" style={{ fontSize: 12, margin: "4px 0 8px" }}>
            {it.authors.length > 0 && <span>{it.authors.join(", ")} · </span>}
            {it.year && <span>{it.year} · </span>}
            <span>카드 {it.cardCount}개</span>
            {it.url && (
              <>
                {" · "}
                <a href={it.url} target="_blank" rel="noreferrer">원문</a>
              </>
            )}
          </div>
          <div style={{ fontSize: 14 }}>{it.summary}</div>
          <div style={{ marginTop: 8 }}>
            {it.tags.map((t) => (
              <span className="tag" key={t}>#{t}</span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
