// Ingestion pipeline: raw input → summary/tags/chunks/embeddings/cards → SQLite.
import type { DatabaseSync } from "node:sqlite";
import { splitSentences } from "./text";
import { embed, meanVector, vecToJson, EMBED_DIM } from "./embed";
import { summarize, extractTags, generateCards } from "./summarize";

export type IngestInput = {
  title: string;
  content: string;
  url?: string;
  sourceType?: "pdf" | "article" | "video" | "note" | "repo";
  authors?: string[];
  year?: number;
  extraTags?: string[]; // seed tags (e.g. GitHub topics) merged ahead of auto tags
  nowIso?: string; // injectable for deterministic tests
};

export type IngestResult = {
  id: number;
  title: string;
  summary: string;
  tags: string[];
  chunkCount: number;
  cardCount: number;
};

// Group sentences into chunks of ~ targetTokens words, preserving order.
function chunkText(content: string, targetWords = 80): string[] {
  const sentences = splitSentences(content);
  if (sentences.length === 0) return content.trim() ? [content.trim()] : [];
  const chunks: string[] = [];
  let cur: string[] = [];
  let count = 0;
  for (const s of sentences) {
    cur.push(s);
    count += s.split(/\s+/).length;
    if (count >= targetWords) {
      chunks.push(cur.join(" "));
      cur = [];
      count = 0;
    }
  }
  if (cur.length) chunks.push(cur.join(" "));
  return chunks;
}

export function ingest(db: DatabaseSync, input: IngestInput): IngestResult {
  const title = input.title.trim();
  const content = input.content.trim();
  if (!title) throw new Error("title is required");
  if (!content) throw new Error("content is required");

  const nowIso = input.nowIso ?? new Date().toISOString();
  const summary = summarize(content);
  const autoTags = extractTags(content, title);
  // Merge seed tags (e.g. GitHub topics) ahead of auto-derived ones, deduped.
  const seed = (input.extraTags ?? []).map((t) => t.toLowerCase().trim()).filter(Boolean);
  const tags = [...new Set([...seed, ...autoTags])].slice(0, 8);
  const chunks = chunkText(content);
  const chunkVecs = chunks.map((c) => embed(c));
  const itemVec =
    chunkVecs.length > 0 ? meanVector(chunkVecs) : embed(`${title} ${content}`);

  const insertItem = db.prepare(`
    INSERT INTO items (title, url, source_type, authors, year, content, summary, tags, embedding, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = insertItem.run(
    title,
    input.url ?? null,
    input.sourceType ?? "note",
    JSON.stringify(input.authors ?? []),
    input.year ?? null,
    content,
    summary,
    JSON.stringify(tags),
    vecToJson(itemVec),
    nowIso
  );
  const itemId = Number(info.lastInsertRowid);

  const insertChunk = db.prepare(
    `INSERT INTO chunks (item_id, idx, text, embedding) VALUES (?, ?, ?, ?)`
  );
  chunks.forEach((c, i) => {
    insertChunk.run(itemId, i, c, vecToJson(chunkVecs[i]));
  });

  const cards = generateCards(content, title);
  const insertCard = db.prepare(
    `INSERT INTO cards (item_id, question, answer, due, state) VALUES (?, ?, ?, ?, 'new')`
  );
  cards.forEach((card) => {
    insertCard.run(itemId, card.question, card.answer, nowIso);
  });

  return {
    id: itemId,
    title,
    summary,
    tags,
    chunkCount: chunks.length,
    cardCount: cards.length,
  };
}

export const _internal = { chunkText, EMBED_DIM };
