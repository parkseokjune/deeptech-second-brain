"use client";

import { useEffect, useMemo, useState } from "react";

type Node = {
  id: string;
  kind: "item" | "tag" | "author";
  label: string;
  degree: number;
  count?: number;
  hub?: boolean;
  sourceType?: string;
  year?: number | null;
  tags?: string[];
};
type Edge = { source: string; target: string; type: string };
type Stats = { items: number; tags: number; hubTags: number; authors: number; edges: number };

const W = 1100;
const H = 680;
const MARGIN = 90;

const COLOR = {
  item: "#5b9dff",
  tag: "#38e0b0",
  author: "#ffcf5c",
};

function radius(n: Node): number {
  if (n.kind === "item") return 9;
  if (n.kind === "author") return 7 + Math.min(10, (n.count ?? 1) * 2);
  return n.hub ? 6 + Math.min(12, (n.count ?? 1) * 1.8) : 3.5; // tag
}

// Deterministic force-directed layout with center gravity + bounding-box fit.
function layout(nodes: Node[], edges: Edge[]) {
  const n = nodes.length;
  const cx = W / 2, cy = H / 2;
  const pos = nodes.map((nd, i) => {
    const a = (2 * Math.PI * i) / Math.max(1, n);
    // seed hubs near center, leaves further out
    const rseed = nd.kind === "item" ? 150 : nd.hub ? 90 : 230;
    return { x: cx + Math.cos(a) * rseed, y: cy + Math.sin(a) * rseed * 0.8 };
  });
  const idx = new Map(nodes.map((nd, i) => [nd.id, i]));
  const deg = nodes.map((nd) => Math.max(1, nd.degree));
  const ITER = 440;
  const k = 92;

  for (let it = 0; it < ITER; it++) {
    const disp = pos.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pos[i].x - pos[j].x;
        let dy = pos[i].y - pos[j].y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const rep = (k * k) / dist;
        dx /= dist; dy /= dist;
        disp[i].x += dx * rep; disp[i].y += dy * rep;
        disp[j].x -= dx * rep; disp[j].y -= dy * rep;
      }
    }
    for (const e of edges) {
      const a = idx.get(e.source)!, b = idx.get(e.target)!;
      let dx = pos[a].x - pos[b].x;
      let dy = pos[a].y - pos[b].y;
      let dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const att = (dist - k) * 0.12;
      dx /= dist; dy /= dist;
      disp[a].x -= dx * att; disp[a].y -= dy * att;
      disp[b].x += dx * att; disp[b].y += dy * att;
    }
    for (let i = 0; i < n; i++) {
      // heavier (higher-degree) hubs resist drift → settle centrally; weak gravity
      // so the disconnected topic clusters spread out across the canvas.
      const g = 0.013 / Math.sqrt(deg[i]);
      disp[i].x += (cx - pos[i].x) * g;
      disp[i].y += (cy - pos[i].y) * g;
    }
    const cool = 1 - it / ITER;
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt(disp[i].x ** 2 + disp[i].y ** 2) || 0.01;
      const max = 14 * cool;
      pos[i].x += (disp[i].x / d) * Math.min(d, max);
      pos[i].y += (disp[i].y / d) * Math.min(d, max);
    }
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pos) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const bw = maxX - minX || 1, bh = maxY - minY || 1;
  const scale = Math.min((W - 2 * MARGIN) / bw, (H - 2 * MARGIN) / bh, 1.6);
  const offX = (W - bw * scale) / 2 - minX * scale;
  const offY = (H - bh * scale) / 2 - minY * scale;
  for (const p of pos) { p.x = p.x * scale + offX; p.y = p.y * scale + offY; }
  return { pos, idx };
}

export default function Graph() {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null); // a clicked concept (tag/author)
  const [selected, setSelected] = useState<Node | null>(null); // a clicked item

  useEffect(() => {
    fetch("/api/graph")
      .then((r) => r.json())
      .then((d) => { setNodes(d.nodes || []); setEdges(d.edges || []); setStats(d.stats || null); })
      .finally(() => setLoading(false));
  }, []);

  const { pos, idx } = useMemo(() => layout(nodes, edges), [nodes, edges]);

  // adjacency for hover highlighting
  const neighbors = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const n of nodes) m.set(n.id, new Set());
    for (const e of edges) { m.get(e.source)?.add(e.target); m.get(e.target)?.add(e.source); }
    return m;
  }, [nodes, edges]);
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  if (loading) return <div className="muted">불러오는 중…</div>;
  if (nodes.length === 0)
    return <div className="card muted" data-testid="graph-empty">자료를 추가하면 지식 그래프가 형성됩니다.</div>;

  // hover wins momentarily; otherwise a pinned (clicked) concept stays highlighted.
  const active = hover ?? pinned;
  const pinnedNode = pinned ? nodeById.get(pinned) : null;
  const pinnedItems = pinned
    ? [...(neighbors.get(pinned) ?? [])]
        .map((id) => nodeById.get(id))
        .filter((n): n is Node => !!n && n.kind === "item")
    : [];

  function handleClick(nd: Node) {
    if (nd.kind === "item") {
      setSelected(nd);
    } else {
      // toggle the concept filter
      setPinned((p) => (p === nd.id ? null : nd.id));
      setSelected(null);
    }
  }
  const isLit = (id: string) =>
    !active || id === active || neighbors.get(active)?.has(id);

  return (
    <div className="col">
      <div className="muted" data-testid="graph-stats" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <span>자료 {stats?.items} · 개념 {stats?.tags} (허브 {stats?.hubTags}) · 저자 {stats?.authors} · 연결 {stats?.edges}</span>
        <span><span style={{ color: COLOR.item }}>●</span> 자료</span>
        <span><span style={{ color: COLOR.tag }}>●</span> 태그</span>
        <span><span style={{ color: COLOR.author }}>●</span> 저자</span>
        <span style={{ color: "var(--muted)" }}>노드에 마우스를 올리면 연결이 강조됩니다</span>
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden", background: "#0a0d15" }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" data-testid="graph-svg" role="img" aria-label="knowledge graph">
          {edges.map((e, i) => {
            const a = pos[idx.get(e.source)!], b = pos[idx.get(e.target)!];
            if (!a || !b) return null;
            const lit = !active || isLit(e.source) && isLit(e.target) && (e.source === active || e.target === active);
            return (
              <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={e.type === "author" ? COLOR.author : "#33415c"}
                strokeWidth={lit ? 1.8 : 1}
                strokeOpacity={active ? (lit ? 0.85 : 0.06) : 0.35} />
            );
          })}
          {nodes.map((nd, i) => {
            const p = pos[i];
            const r = radius(nd);
            const lit = isLit(nd.id);
            const related = nd.id === active || neighbors.get(active ?? "")?.has(nd.id);
            // Keep static labels sparse: items + authors + only the strongest tag hubs.
            // Everything else reveals its label on hover.
            const showLabel =
              nd.kind === "item" ||
              nd.kind === "author" ||
              (nd.kind === "tag" && (nd.count ?? 0) >= 3) ||
              related;
            const color = COLOR[nd.kind];
            const below = i % 2 === 0;
            const labelY = nd.kind === "item" ? (below ? r + 13 : -(r + 6)) : r + 12;
            return (
              <g key={nd.id} transform={`translate(${p.x},${p.y})`}
                 style={{ cursor: "pointer" }}
                 onMouseEnter={() => setHover(nd.id)} onMouseLeave={() => setHover(null)}
                 onClick={() => handleClick(nd)}
                 data-testid={`graph-node-${nd.kind}`}>
                {nd.id === pinned && <circle r={r + 5} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="3 3" />}
                <circle r={r} fill={color}
                  fillOpacity={lit ? 1 : 0.18}
                  stroke={nd.id === active ? "#fff" : "transparent"} strokeWidth={1.5} />
                {showLabel && (
                  <text y={labelY} textAnchor="middle" fontSize={nd.kind === "item" ? 11.5 : 10.5}
                    fill={lit ? "var(--text)" : "var(--muted)"} fillOpacity={lit ? 1 : 0.22}
                    style={{ pointerEvents: "none", fontWeight: nd.hub || nd.kind === "item" ? 600 : 400,
                             paintOrder: "stroke", stroke: "#0a0d15", strokeWidth: 3, strokeLinejoin: "round" }}>
                    {nd.kind === "item"
                      ? (nd.label.length > 22 ? nd.label.slice(0, 22) + "…" : nd.label)
                      : nd.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {pinnedNode && (
        <div className="card" data-testid="graph-concept-filter">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong>
              {pinnedNode.kind === "author" ? "저자" : "개념"} 필터: {pinnedNode.label}
              <span className="muted" style={{ fontWeight: 400 }}> · 연결된 자료 {pinnedItems.length}개</span>
            </strong>
            <button className="btn ghost" data-testid="clear-filter" onClick={() => setPinned(null)}>
              × 해제
            </button>
          </div>
          <div className="col" style={{ marginTop: 10, gap: 6 }}>
            {pinnedItems.map((it) => (
              <button
                key={it.id}
                className="filter-item"
                onClick={() => setSelected(it)}
                data-testid="filter-item"
              >
                {it.label}
                <span className="tag" style={{ marginLeft: 8 }}>{it.sourceType}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {selected && (
        <div className="card" data-testid="graph-detail">
          <strong>{selected.label}</strong>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            {selected.sourceType}{selected.year ? ` · ${selected.year}` : ""} · 연결 {selected.degree}개
          </div>
          <div style={{ marginTop: 8 }}>
            {selected.tags?.map((t) => <span className="tag" key={t}>#{t}</span>)}
          </div>
        </div>
      )}
    </div>
  );
}
