"use client";

import { useRef, useState } from "react";

type Props = { onCaptured: () => void };
type Mode = "manual" | "file" | "url" | "github";
type Msg = { kind: "ok" | "err"; text: string } | null;

const SOURCE_TYPES = ["article", "pdf", "video", "note"] as const;

export default function CaptureForm({ onCaptured }: Props) {
  const [mode, setMode] = useState<Mode>("manual");
  const [msg, setMsg] = useState<Msg>(null);

  return (
    <div className="col">
      <div className="seg" data-testid="capture-modes">
        {(["manual", "file", "url", "github"] as Mode[]).map((m) => (
          <button
            key={m}
            className={`seg-btn ${mode === m ? "active" : ""}`}
            data-testid={`mode-${m}`}
            onClick={() => {
              setMode(m);
              setMsg(null);
            }}
          >
            {m === "manual" ? "✍️ 직접 입력" : m === "file" ? "📄 파일" : m === "url" ? "🔗 URL" : "🐙 GitHub"}
          </button>
        ))}
      </div>

      {mode === "manual" && <ManualForm onCaptured={onCaptured} setMsg={setMsg} />}
      {mode === "file" && <FileForm onCaptured={onCaptured} setMsg={setMsg} />}
      {mode === "url" && <UrlForm onCaptured={onCaptured} setMsg={setMsg} />}
      {mode === "github" && <GithubForm onCaptured={onCaptured} setMsg={setMsg} />}

      {msg && (
        <div
          className="card"
          data-testid="capture-msg"
          style={{ borderColor: msg.kind === "ok" ? "var(--accent-2)" : "var(--danger)" }}
        >
          <span style={{ color: msg.kind === "ok" ? "var(--accent-2)" : "var(--danger)", fontSize: 14 }}>
            {msg.text}
          </span>
        </div>
      )}
    </div>
  );
}

function okText(item: any, extra = "") {
  return `저장됨 #${item.id} · 태그 ${item.tags.length} · 카드 ${item.cardCount}개${extra}`;
}

// ---------- Manual ----------
function ManualForm({ onCaptured, setMsg }: { onCaptured: () => void; setMsg: (m: Msg) => void }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [url, setUrl] = useState("");
  const [authors, setAuthors] = useState("");
  const [year, setYear] = useState("");
  const [sourceType, setSourceType] = useState<(typeof SOURCE_TYPES)[number]>("article");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          content,
          url: url || undefined,
          sourceType,
          authors: authors ? authors.split(",").map((a) => a.trim()).filter(Boolean) : undefined,
          year: year ? Number(year) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");
      setMsg({ kind: "ok", text: okText(data.item) });
      setTitle(""); setContent(""); setUrl(""); setAuthors(""); setYear("");
      onCaptured();
    } catch (e: any) {
      setMsg({ kind: "err", text: String(e.message ?? e) });
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = title.trim() && content.trim() && !busy;
  return (
    <div className="card col">
      <div>
        <label>제목 *</label>
        <input data-testid="capture-title" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="예: Solid-state electrolytes for lithium batteries" />
      </div>
      <div>
        <label>본문 / 초록 / 노트 *</label>
        <textarea data-testid="capture-content" value={content} onChange={(e) => setContent(e.target.value)}
          placeholder="논문 초록, 아티클 본문, 강연 노트를 붙여넣으세요. 자동으로 요약·태깅·복습카드가 생성됩니다." />
      </div>
      <div className="row">
        <div style={{ flex: 2 }}>
          <label>URL</label>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://arxiv.org/abs/…" />
        </div>
        <div style={{ flex: 1 }}>
          <label>유형</label>
          <select value={sourceType} onChange={(e) => setSourceType(e.target.value as any)}>
            {SOURCE_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div className="row">
        <div style={{ flex: 2 }}>
          <label>저자 (쉼표로 구분)</label>
          <input value={authors} onChange={(e) => setAuthors(e.target.value)} placeholder="Goodenough, Park" />
        </div>
        <div style={{ flex: 1 }}>
          <label>연도</label>
          <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="2025" inputMode="numeric" />
        </div>
      </div>
      <button className="btn" data-testid="capture-submit" disabled={!canSubmit} onClick={submit}>
        {busy ? "처리 중…" : "캡처 & 자동 처리"}
      </button>
    </div>
  );
}

// ---------- File (with drag & drop) ----------
function FileForm({ onCaptured, setMsg }: { onCaptured: () => void; setMsg: (m: Msg) => void }) {
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function uploadFile(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/ingest/file", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");
      setMsg({ kind: "ok", text: okText(data.item, ` · ${data.chars.toLocaleString()}자 추출 (${data.filename})`) });
      if (inputRef.current) inputRef.current.value = "";
      onCaptured();
    } catch (e: any) {
      setMsg({ kind: "err", text: String(e.message ?? e) });
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) uploadFile(f);
  }

  return (
    <div className="card col">
      <div
        className={`dropzone ${dragging ? "dragging" : ""}`}
        data-testid="dropzone"
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
      >
        <div style={{ fontSize: 32, marginBottom: 8 }}>{busy ? "⏳" : "📄⤵️"}</div>
        <div style={{ fontWeight: 600 }}>
          {busy ? "분석 중…" : dragging ? "여기에 놓으세요" : "파일을 끌어다 놓거나 클릭해서 선택"}
        </div>
        <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>
          PDF · Markdown · 텍스트 — 본문을 추출해 자동 요약·태깅·복습카드 생성
        </div>
        <input
          ref={inputRef}
          type="file"
          data-testid="file-input"
          style={{ display: "none" }}
          accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f); }}
        />
      </div>
    </div>
  );
}

// ---------- URL (arXiv / PDF / article) ----------
function UrlForm({ onCaptured, setMsg }: { onCaptured: () => void; setMsg: (m: Msg) => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  async function go() {
    if (!url.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ingest/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");
      setMsg({ kind: "ok", text: okText(data.item, ` · ${data.sourceType}`) });
      setUrl("");
      onCaptured();
    } catch (e: any) {
      setMsg({ kind: "err", text: String(e.message ?? e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card col">
      <div>
        <label>arXiv · PDF · 아티클 URL</label>
        <input
          data-testid="url-input"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && go()}
          placeholder="https://arxiv.org/abs/1706.03762  ·  …/paper.pdf  ·  블로그 글 URL"
        />
      </div>
      <div className="muted" style={{ fontSize: 13 }}>
        arXiv 링크/ID는 API로 초록·저자·분류를 가져오고, PDF는 본문을 추출, 일반 페이지는 텍스트를 추출해 자동 처리합니다.
      </div>
      <button className="btn" data-testid="url-submit" disabled={!url.trim() || busy} onClick={go}>
        {busy ? "분석 중…" : "URL 분석 & 저장"}
      </button>
    </div>
  );
}

// ---------- GitHub ----------
function GithubForm({ onCaptured, setMsg }: { onCaptured: () => void; setMsg: (m: Msg) => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  async function go() {
    if (!url.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ingest/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");
      const stars = typeof data.stars === "number" ? ` · ⭐ ${data.stars.toLocaleString()}` : "";
      setMsg({ kind: "ok", text: okText(data.item, stars) });
      setUrl("");
      onCaptured();
    } catch (e: any) {
      setMsg({ kind: "err", text: String(e.message ?? e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card col">
      <div>
        <label>GitHub repo URL</label>
        <input
          data-testid="github-input"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && go()}
          placeholder="https://github.com/ggerganov/llama.cpp  또는  owner/repo"
        />
      </div>
      <div className="muted" style={{ fontSize: 13 }}>
        저장소의 설명·README·토픽·언어를 가져와 자동으로 요약·태깅·복습카드를 생성합니다. (공개 저장소)
      </div>
      <button className="btn" data-testid="github-submit" disabled={!url.trim() || busy} onClick={go}>
        {busy ? "분석 중…" : "저장소 분석 & 저장"}
      </button>
    </div>
  );
}
