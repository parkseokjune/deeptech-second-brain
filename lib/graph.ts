// Knowledge graph as an item–concept network (Obsidian/Roam style).
//
// Nodes: items + every tag + author hubs. Each item links to all of its tags and to
// its authors, so each item is a little constellation of concepts; tags shared by
// many items become large central hubs that pull related items together. Nothing is
// ever an isolated dot, yet the shared-concept clusters read clearly at a glance.
import type { DatabaseSync } from "node:sqlite";

export type NodeKind = "item" | "tag" | "author";
export type GraphNode = {
  id: string;
  kind: NodeKind;
  label: string;
  degree: number;
  count?: number; // for concepts: how many items reference it (hub strength)
  hub?: boolean; // shared by >=2 items
  sourceType?: string;
  year?: number | null;
  tags?: string[];
};
export type GraphEdge = { source: string; target: string; type: "tag" | "author" };

const MIN_HUB_COUNT = 2;

export function buildGraph(db: DatabaseSync): {
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: { items: number; tags: number; hubTags: number; authors: number; edges: number };
} {
  const rows = db
    .prepare(`SELECT id, title, source_type, year, tags, authors FROM items`)
    .all() as any[];

  const tagsOf = rows.map((r) =>
    (JSON.parse(r.tags || "[]") as string[]).map((t) => t.toLowerCase())
  );
  const authorsOf = rows.map((r) =>
    (JSON.parse(r.authors || "[]") as string[]).map((a) => a.trim()).filter(Boolean)
  );

  const tagCount = new Map<string, number>();
  const authorCount = new Map<string, number>();
  const authorLabel = new Map<string, string>();
  tagsOf.forEach((ts) => new Set(ts).forEach((t) => tagCount.set(t, (tagCount.get(t) || 0) + 1)));
  authorsOf.forEach((as) =>
    new Set(as).forEach((a) => {
      const k = a.toLowerCase();
      authorCount.set(k, (authorCount.get(k) || 0) + 1);
      if (!authorLabel.has(k)) authorLabel.set(k, a);
    })
  );
  // Only authors shared by >=2 items become nodes (avoids a unique-author leaf per item).
  const authorHubs = new Set([...authorCount].filter(([, c]) => c >= MIN_HUB_COUNT).map(([a]) => a));

  const nodes: GraphNode[] = [];
  const degree = new Map<string, number>();
  const bump = (id: string) => degree.set(id, (degree.get(id) || 0) + 1);

  rows.forEach((r, i) => {
    nodes.push({
      id: `i${r.id}`,
      kind: "item",
      label: r.title,
      degree: 0,
      sourceType: r.source_type,
      year: r.year,
      tags: tagsOf[i],
    });
  });
  for (const [t, c] of tagCount)
    nodes.push({ id: `t${t}`, kind: "tag", label: `#${t}`, degree: 0, count: c, hub: c >= MIN_HUB_COUNT });
  for (const a of authorHubs)
    nodes.push({
      id: `a${a}`,
      kind: "author",
      label: authorLabel.get(a) || a,
      degree: 0,
      count: authorCount.get(a),
      hub: true,
    });

  const edges: GraphEdge[] = [];
  rows.forEach((r, i) => {
    const iid = `i${r.id}`;
    for (const t of new Set(tagsOf[i])) {
      edges.push({ source: iid, target: `t${t}`, type: "tag" });
      bump(iid); bump(`t${t}`);
    }
    for (const a of new Set(authorsOf[i].map((x) => x.toLowerCase())))
      if (authorHubs.has(a)) {
        edges.push({ source: iid, target: `a${a}`, type: "author" });
        bump(iid); bump(`a${a}`);
      }
  });

  for (const n of nodes) n.degree = degree.get(n.id) || 0;

  return {
    nodes,
    edges,
    stats: {
      items: rows.length,
      tags: tagCount.size,
      hubTags: [...tagCount.values()].filter((c) => c >= MIN_HUB_COUNT).length,
      authors: authorHubs.size,
      edges: edges.length,
    },
  };
}
