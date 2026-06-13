// End-to-end integration tests against the running dev server (port 3100).
// Exercises the full stack: ingest → search → review (FSRS) → graph.
// Run with: npm test   (server must be running)
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

const BASE = process.env.BASE || "http://localhost:3100";

async function api(path, opts) {
  const res = await fetch(`${BASE}${path}`, opts);
  const body = await res.json();
  return { status: res.status, body };
}
const postJson = (path, data) =>
  api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });

// Reset to a known dataset via a second SQLite connection (WAL allows it).
function resetDb() {
  const db = new DatabaseSync(join(process.cwd(), ".data", "brain.db"));
  db.exec("DELETE FROM cards; DELETE FROM chunks; DELETE FROM items;");
  db.exec("DELETE FROM sqlite_sequence WHERE name IN ('items','chunks','cards');");
  db.close();
}

before(async () => {
  resetDb();
  await postJson("/api/items", {
    title: "Solid-state electrolytes suppress lithium dendrite growth",
    sourceType: "pdf",
    authors: ["Park"],
    year: 2025,
    content:
      "Solid-state electrolytes suppress lithium dendrite growth at the interface. Garnet and sulfide electrolytes raise ionic conductivity. Dendrite penetration remains the critical failure mode in lithium metal batteries.",
  });
  await postJson("/api/items", {
    title: "Sulfide electrolyte processing for solid-state cells",
    sourceType: "pdf",
    authors: ["Park"],
    year: 2024,
    content:
      "Sulfide electrolyte processing under dry-room conditions preserves lithium ionic conductivity. Interfacial contact governs rate capability in solid-state battery cells.",
  });
  await postJson("/api/items", {
    title: "Surface codes for fault-tolerant quantum computing",
    sourceType: "article",
    authors: ["Fowler"],
    year: 2023,
    content:
      "Quantum error correction with surface codes protects qubits from decoherence. Logical error rates fall below threshold as code distance grows on superconducting processors.",
  });
});

test("health: sqlite + node reported ok", async () => {
  const { status, body } = await api("/api/health");
  assert.equal(status, 200);
  assert.equal(body.status, "ok");
  assert.match(body.sqlite, /^ok/);
});

test("ingest: items list returns the 3 seeded items with tags + cards", async () => {
  const { body } = await api("/api/items");
  assert.equal(body.count, 3);
  for (const it of body.items) {
    assert.ok(it.tags.length > 0, "should have tags");
    assert.ok(it.summary.length > 0, "should have a summary");
    assert.ok(it.cardCount >= 1, "should have generated cards");
  }
});

test("ingest: validation rejects missing title/content", async () => {
  const r1 = await postJson("/api/items", { content: "x" });
  assert.equal(r1.status, 400);
  const r2 = await postJson("/api/items", { title: "x" });
  assert.equal(r2.status, 400);
});

test("search: relevant battery item ranks first for a battery query", async () => {
  const { body } = await postJson("/api/search", {
    query: "how to suppress lithium dendrite growth in batteries",
  });
  assert.ok(body.hits.length >= 1);
  assert.match(body.hits[0].title, /dendrite|electrolyte/i);
  // quantum item must not be the top hit for a battery query
  assert.doesNotMatch(body.hits[0].title, /quantum|surface codes/i);
  // answer should carry at least one citation
  assert.match(body.answer, /\[1\]/);
});

test("search: quantum query ranks the quantum item first", async () => {
  const { body } = await postJson("/api/search", {
    query: "fault tolerant qubits error correction threshold",
  });
  assert.match(body.hits[0].title, /quantum|surface codes/i);
});

test("search: sourceType filter restricts results", async () => {
  const { body } = await postJson("/api/search", {
    query: "electrolyte conductivity qubits",
    sourceType: "article",
  });
  assert.ok(body.hits.every((h) => h.sourceType === "article"));
  assert.ok(body.hits.some((h) => /quantum|surface codes/i.test(h.title)));
});

test("search: year filter restricts results", async () => {
  const { body } = await postJson("/api/search", {
    query: "lithium electrolyte",
    yearFrom: 2025,
  });
  assert.ok(body.hits.every((h) => h.year >= 2025));
});

test("review: FSRS Good grade schedules forward and shrinks the due queue", async () => {
  const before = await api("/api/review/next");
  assert.ok(before.body.card, "a card should be due");
  const dueBefore = before.body.dueCount;

  const graded = await postJson("/api/review/grade", {
    cardId: before.body.card.id,
    rating: 3, // Good
  });
  assert.equal(graded.status, 200);
  assert.ok(graded.body.scheduling.stability > 0);
  assert.equal(graded.body.scheduling.state, "review");
  // due moved into the future
  assert.ok(Date.parse(graded.body.scheduling.due) > Date.now());

  const after = await api("/api/review/next");
  assert.equal(after.body.dueCount, dueBefore - 1);
});

test("review: Again gives a short (sub-day) learning step", async () => {
  const next = await api("/api/review/next");
  assert.ok(next.body.card);
  const graded = await postJson("/api/review/grade", {
    cardId: next.body.card.id,
    rating: 1, // Again
  });
  const ms = Date.parse(graded.body.scheduling.due) - Date.now();
  assert.ok(ms < 24 * 3600 * 1000, "Again should reschedule within a day");
  assert.equal(graded.body.scheduling.lapses >= 1, true);
});

test("review: grade validates rating range", async () => {
  const next = await api("/api/review/next");
  const bad = await postJson("/api/review/grade", { cardId: next.body.card?.id ?? 1, rating: 9 });
  assert.equal(bad.status, 400);
});

test("graph: item-concept network connects via hub tags + author, no isolated items", async () => {
  const { body } = await api("/api/graph");
  assert.equal(body.stats.items, 3);

  const itemNodes = body.nodes.filter((n) => n.kind === "item");
  const tagNodes = body.nodes.filter((n) => n.kind === "tag");
  const authorNodes = body.nodes.filter((n) => n.kind === "author");
  assert.equal(itemNodes.length, 3);
  assert.ok(tagNodes.length > 0, "tags become nodes");

  // every item is connected to at least one concept (no isolated dots)
  const connected = new Set();
  for (const e of body.edges) { connected.add(e.source); connected.add(e.target); }
  for (const it of itemNodes) {
    assert.ok(connected.has(it.id), `${it.label} should be connected`);
  }

  // the two Park battery papers share hub tags (count >= 2)
  const hubTag = tagNodes.find((n) => n.count >= 2);
  assert.ok(hubTag, "a shared hub tag should exist (e.g. lithium/electrolyte)");
  assert.ok(hubTag.hub === true);

  // Park is an author hub linking the two battery papers
  const park = authorNodes.find((n) => /park/i.test(n.label));
  assert.ok(park, "Park should be an author hub");
  const parkEdges = body.edges.filter((e) => e.source === park.id || e.target === park.id);
  assert.equal(parkEdges.length, 2, "Park connects both battery papers");
});
