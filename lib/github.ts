// Fetch a public GitHub repo's metadata + README and shape it for ingestion.
import { cleanMarkdown } from "./extract";
import type { IngestInput } from "./ingest";

const API = "https://api.github.com";
const UA = "deeptech-second-brain";
const README_MAX = 8000;

export function parseRepo(url: string): { owner: string; repo: string } | null {
  const trimmed = url.trim();
  // Accept full URLs or "owner/repo" shorthand.
  const m =
    trimmed.match(/github\.com[/:]+([^/]+)\/([^/#?]+)/i) ||
    trimmed.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (!m) return null;
  return { owner: m[1], repo: m[2].replace(/\.git$/, "") };
}

export async function fetchRepoAsIngest(
  url: string
): Promise<IngestInput & { stars?: number }> {
  const parsed = parseRepo(url);
  if (!parsed) throw new Error("유효한 GitHub repo URL이 아닙니다");
  const { owner, repo } = parsed;
  const headers = { "User-Agent": UA, Accept: "application/vnd.github+json" };

  const metaRes = await fetch(`${API}/repos/${owner}/${repo}`, { headers });
  if (metaRes.status === 404) throw new Error(`repo를 찾을 수 없습니다: ${owner}/${repo}`);
  if (metaRes.status === 403) throw new Error("GitHub API 속도 제한에 걸렸습니다 (잠시 후 재시도)");
  if (!metaRes.ok) throw new Error(`GitHub API 오류: ${metaRes.status}`);
  const meta: any = await metaRes.json();

  // README (raw text via the readme endpoint, which resolves any README filename).
  let readme = "";
  try {
    const rmRes = await fetch(`${API}/repos/${owner}/${repo}/readme`, {
      headers: { "User-Agent": UA, Accept: "application/vnd.github.raw" },
    });
    if (rmRes.ok) readme = await rmRes.text();
  } catch {
    /* README is optional */
  }

  const description: string = meta.description || "";
  const topics: string[] = Array.isArray(meta.topics) ? meta.topics : [];
  const language: string | null = meta.language;

  const contentParts = [
    description,
    cleanMarkdown(readme).slice(0, README_MAX),
  ].filter(Boolean);
  const content = contentParts.join("\n\n").trim() || description || meta.full_name;

  const tagSeed = [...topics, language].filter(Boolean).map((t) => String(t).toLowerCase());

  return {
    title: meta.full_name || `${owner}/${repo}`,
    content,
    url: meta.html_url || `https://github.com/${owner}/${repo}`,
    sourceType: "repo" as IngestInput["sourceType"],
    authors: [meta.owner?.login || owner],
    year: meta.created_at ? new Date(meta.created_at).getUTCFullYear() : undefined,
    extraTags: tagSeed,
    stars: meta.stargazers_count,
  };
}
