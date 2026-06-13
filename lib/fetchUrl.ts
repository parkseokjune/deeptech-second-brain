// Ingest from a URL: arXiv (via the export API), a direct PDF, or an HTML article.
import { extractFile, cleanMarkdown } from "./extract";
import type { IngestInput } from "./ingest";

const UA = "deeptech-second-brain";
const HTML_MAX = 8000;

// Pull an arXiv id from abs/pdf URLs or a bare id (new 2310.06825 or old cs/0301001).
export function parseArxivId(url: string): string | null {
  const u = url.trim();
  const m =
    u.match(/arxiv\.org\/(?:abs|pdf)\/([^\s?#]+?)(?:v\d+)?(?:\.pdf)?(?:[?#].*)?$/i) ||
    u.match(/^(\d{4}\.\d{4,5})(?:v\d+)?$/) ||
    u.match(/^([a-z-]+\/\d{7})(?:v\d+)?$/i);
  return m ? m[1] : null;
}

function pick(re: RegExp, s: string): string {
  const m = s.match(re);
  return m ? m[1].trim() : "";
}

async function fetchArxiv(id: string): Promise<IngestInput> {
  const res = await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`, {
    headers: { "User-Agent": UA },
  });
  if (!res.ok) throw new Error(`arXiv API 오류: ${res.status}`);
  const xml = await res.text();
  const entry = xml.slice(xml.indexOf("<entry>"));
  if (!entry || !entry.includes("<entry>")) throw new Error("arXiv 논문을 찾을 수 없습니다");
  const title = pick(/<title>([\s\S]*?)<\/title>/, entry).replace(/\s+/g, " ");
  const summary = pick(/<summary>([\s\S]*?)<\/summary>/, entry).replace(/\s+/g, " ");
  const authors = [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)].map((m) => m[1].trim());
  const published = pick(/<published>(\d{4})/, entry);
  const cats = [...entry.matchAll(/<category[^>]*term="([^"]+)"/g)].map((m) => m[1].toLowerCase());
  if (!title || !summary) throw new Error("arXiv 메타데이터 파싱 실패");
  return {
    title,
    content: summary,
    url: `https://arxiv.org/abs/${id}`,
    sourceType: "pdf",
    authors,
    year: published ? Number(published) : undefined,
    extraTags: cats,
  };
}

function htmlToText(html: string): { title: string; text: string } {
  const title =
    pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i, html) ||
    pick(/<title>([\s\S]*?)<\/title>/i, html) ||
    "Untitled";
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const text = cleanMarkdown(body) // also strips remaining tags
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
  return { title: title.replace(/\s+/g, " ").trim(), text: text.slice(0, HTML_MAX) };
}

export async function fetchUrlAsIngest(url: string): Promise<IngestInput> {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed) && !parseArxivId(trimmed)) {
    throw new Error("http(s) URL 또는 arXiv id가 필요합니다");
  }

  const arxivId = parseArxivId(trimmed);
  if (arxivId) return fetchArxiv(arxivId);

  const res = await fetch(trimmed, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`가져오기 실패: HTTP ${res.status}`);
  const ctype = (res.headers.get("content-type") || "").toLowerCase();

  if (ctype.includes("application/pdf") || /\.pdf(?:[?#].*)?$/i.test(trimmed)) {
    const bytes = new Uint8Array(await res.arrayBuffer());
    const extracted = await extractFile("document.pdf", "application/pdf", bytes);
    if (!extracted.text || extracted.text.length < 20) throw new Error("PDF에서 텍스트를 추출하지 못했습니다");
    return { title: extracted.title, content: extracted.text, url: trimmed, sourceType: "pdf" };
  }

  const html = await res.text();
  const { title, text } = htmlToText(html);
  if (!text || text.length < 40) throw new Error("페이지에서 본문 텍스트를 찾지 못했습니다");
  return { title, content: text, url: trimmed, sourceType: "article" };
}
