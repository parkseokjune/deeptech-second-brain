// Hybrid retrieval: dense (embedding cosine) + sparse (BM25) over chunks,
// aggregated to items, with metadata filters and cited snippets.
import type { DatabaseSync } from "node:sqlite";
import { embed, cosine, vecFromJson } from "./embed";
import { tokenize } from "./text";

export type SearchFilters = {
  yearFrom?: number;
  yearTo?: number;
  tags?: string[];
  sourceType?: string;
};

export type SearchHit = {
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

type ChunkRow = {
  id: number;
  item_id: number;
  idx: number;
  text: string;
  embedding: string;
};

const K1 = 1.5;
const B = 0.75;

function normalize(scores: number[]): number[] {
  const max = Math.max(0, ...scores);
  const min = Math.min(0, ...scores);
  const range = max - min;
  if (range <= 1e-9) return scores.map(() => 0);
  return scores.map((s) => (s - min) / range);
}

export function search(
  db: DatabaseSync,
  query: string,
  filters: SearchFilters = {},
  limit = 10
): { hits: SearchHit[]; answer: string } {
  const q = query.trim();
  if (!q) return { hits: [], answer: "" };

  // Candidate items after metadata filters.
  const itemRows = db
    .prepare(
      `SELECT id, title, url, source_type, authors, year, tags FROM items`
    )
    .all() as any[];
  const itemMap = new Map<number, any>();
  for (const r of itemRows) {
    if (filters.yearFrom != null && (r.year == null || r.year < filters.yearFrom)) continue;
    if (filters.yearTo != null && (r.year == null || r.year > filters.yearTo)) continue;
    if (filters.sourceType && r.source_type !== filters.sourceType) continue;
    const tags: string[] = JSON.parse(r.tags || "[]");
    if (filters.tags && filters.tags.length > 0) {
      const has = filters.tags.some((t) => tags.includes(t.toLowerCase()));
      if (!has) continue;
    }
    itemMap.set(r.id, { ...r, tags });
  }
  if (itemMap.size === 0) return { hits: [], answer: "" };

  const chunks = (
    db.prepare(`SELECT id, item_id, idx, text, embedding FROM chunks`).all() as ChunkRow[]
  ).filter((c) => itemMap.has(c.item_id));
  if (chunks.length === 0) return { hits: [], answer: "" };

  // --- Dense scores ---
  const qVec = embed(q);
  const vecScores = chunks.map((c) => cosine(qVec, vecFromJson(c.embedding)));

  // --- BM25 setup ---
  const qTerms = [...new Set(tokenize(q))];
  const chunkTokens = chunks.map((c) => tokenize(c.text));
  const avgLen = chunkTokens.reduce((a, t) => a + t.length, 0) / chunkTokens.length;
  const df = new Map<string, number>();
  for (const toks of chunkTokens) {
    const seen = new Set(toks);
    for (const t of seen) df.set(t, (df.get(t) || 0) + 1);
  }
  const N = chunks.length;
  const bm25Scores = chunks.map((_, i) => {
    const toks = chunkTokens[i];
    const len = toks.length || 1;
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    let score = 0;
    for (const term of qTerms) {
      const f = tf.get(term) || 0;
      if (f === 0) continue;
      const n = df.get(term) || 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * len) / avgLen)));
    }
    return score;
  });

  const vNorm = normalize(vecScores);
  const bNorm = normalize(bm25Scores);
  const hybrid = chunks.map((_, i) => 0.6 * vNorm[i] + 0.4 * bNorm[i]);

  // Aggregate to best chunk per item.
  const best = new Map<number, { ci: number; score: number }>();
  chunks.forEach((c, i) => {
    const cur = best.get(c.item_id);
    if (!cur || hybrid[i] > cur.score) best.set(c.item_id, { ci: i, score: hybrid[i] });
  });

  const hits: SearchHit[] = [...best.entries()]
    .map(([itemId, { ci, score }]) => {
      const it = itemMap.get(itemId);
      return {
        itemId,
        title: it.title,
        url: it.url,
        sourceType: it.source_type,
        authors: JSON.parse(it.authors || "[]"),
        year: it.year,
        tags: it.tags,
        snippet: makeSnippet(chunks[ci].text, qTerms),
        score,
        vecScore: vNorm[ci],
        bm25Score: bNorm[ci],
      };
    })
    .filter((h) => h.score > 0.001)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const answer = synthesizeAnswer(q, hits);
  return { hits, answer };
}

// Build a ~240-char snippet centered on the first query-term match.
function makeSnippet(text: string, qTerms: string[], width = 240): string {
  const lower = text.toLowerCase();
  let pos = -1;
  for (const t of qTerms) {
    const p = lower.indexOf(t);
    if (p >= 0 && (pos < 0 || p < pos)) pos = p;
  }
  if (pos < 0) return text.slice(0, width) + (text.length > width ? "…" : "");
  const start = Math.max(0, pos - width / 3);
  const end = Math.min(text.length, start + width);
  return (start > 0 ? "…" : "") + text.slice(start, end).trim() + (end < text.length ? "…" : "");
}

// Extractive, cited "answer" — concatenate only the relevant top snippets with
// [n] citations. Sources weakly related to the query are excluded so the answer
// doesn't cite off-topic material.
function synthesizeAnswer(query: string, hits: SearchHit[]): string {
  if (hits.length === 0) return "";
  const topScore = hits[0].score;
  const threshold = Math.max(0.15, 0.4 * topScore);
  const relevant = hits.filter((h) => h.score >= threshold).slice(0, 3);
  const chosen = relevant.length > 0 ? relevant : hits.slice(0, 1);
  return chosen.map((h, i) => `${h.snippet} [${i + 1}]`).join(" ");
}
