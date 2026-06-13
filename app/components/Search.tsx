"use client";

import { useState } from "react";

type Hit = {
  itemId: number;
  title: string;
  url: string | null;
  sourceType: string;
  authors: string[];
  year: number | null;
  tags: string[];
  snippet: string;
  score: number;
  vecScore: number;
  bm25Score: number;
};

export default function Search() {
  const [query, setQuery] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [sourceType, setSourceType] = useState("");
  const [answer, setAnswer] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);

  async function run() {
    if (!query.trim()) return;
    setBusy(true);
    setSearched(true);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          yearFrom: yearFrom ? Number(yearFrom) : undefined,
          sourceType: sourceType || undefined,
        }),
      });
      const data = await res.json();
      setAnswer(data.answer || "");
      setHits(data.hits || []);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="col">
      <div className="card col">
        <div>
          <label>자연어 질의</label>
          <input
            data-testid="search-query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && run()}
            placeholder="예: 리튬 배터리에서 dendrite를 어떻게 억제하나? / solid electrolyte conductivity"
          />
        </div>
        <div className="row">
          <div style={{ flex: 1 }}>
            <label>연도 이후</label>
            <input value={yearFrom} onChange={(e) => setYearFrom(e.target.value)} placeholder="2024" inputMode="numeric" />
          </div>
          <div style={{ flex: 1 }}>
            <label>유형</label>
            <select value={sourceType} onChange={(e) => setSourceType(e.target.value)}>
              <option value="">전체</option>
              <option value="article">article</option>
              <option value="pdf">pdf</option>
              <option value="video">video</option>
              <option value="note">note</option>
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="btn" data-testid="search-run" onClick={run} disabled={busy || !query.trim()}>
              {busy ? "검색 중…" : "질의"}
            </button>
          </div>
        </div>
      </div>

      {searched && !busy && hits.length === 0 && (
        <div className="card muted" data-testid="search-empty">결과가 없습니다.</div>
      )}

      {answer && (
        <div className="card" data-testid="search-answer">
          <div className="muted" style={{ marginBottom: 6 }}>합성 답변 (출처 인용)</div>
          <div style={{ fontSize: 14 }}>{answer}</div>
        </div>
      )}

      {hits.length > 0 && (
        <div className="col" data-testid="search-hits">
          {hits.map((h, i) => (
            <div className="card" key={h.itemId} data-testid="search-hit">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <strong>
                  [{i + 1}] {h.title}
                </strong>
                <span className="tag">{(h.score * 100).toFixed(0)}%</span>
              </div>
              <div className="muted" style={{ fontSize: 12, margin: "4px 0 8px" }}>
                {h.authors.length > 0 && <span>{h.authors.join(", ")} · </span>}
                {h.year && <span>{h.year} · </span>}
                <span>vec {(h.vecScore * 100).toFixed(0)} · bm25 {(h.bm25Score * 100).toFixed(0)}</span>
                {h.url && (
                  <>
                    {" · "}
                    <a href={h.url} target="_blank" rel="noreferrer">원문</a>
                  </>
                )}
              </div>
              <div style={{ fontSize: 14 }}>{h.snippet}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
