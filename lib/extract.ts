// Extract plain text from uploaded file bytes. PDF via pdfjs (pure JS, no canvas);
// markdown/text decoded directly. Returns best-effort text plus a guessed source type.

export type Extracted = {
  text: string;
  sourceType: "pdf" | "article" | "note";
  title: string;
};

function stripExt(name: string): string {
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
}

// Lightly de-markdown for cleaner summaries (drop badges, fences, heading marks).
export function cleanMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ") // fenced code
    .replace(/<!--[\s\S]*?-->/g, " ") // html comments
    .replace(/<[^>]+>/g, " ") // html tags (details/summary/div/img…)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links → text
    .replace(/^#{1,6}\s+/gm, "") // heading marks
    .replace(/[*_`>#|]/g, " ")
    .replace(/\s+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

async function extractPdf(bytes: Uint8Array): Promise<string> {
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({
    data: bytes,
    useSystemFonts: true,
    isEvalSupported: false,
  }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    pages.push(content.items.map((i: any) => i.str).join(" "));
  }
  await doc.cleanup?.();
  return pages.join("\n").replace(/\s+/g, " ").trim();
}

export async function extractFile(
  filename: string,
  mime: string,
  bytes: Uint8Array
): Promise<Extracted> {
  const lower = filename.toLowerCase();
  const baseTitle = stripExt(filename) || "Untitled";

  if (lower.endsWith(".pdf") || mime === "application/pdf") {
    const text = await extractPdf(bytes);
    return { text, sourceType: "pdf", title: baseTitle };
  }

  const decoded = new TextDecoder("utf-8").decode(bytes);
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return { text: cleanMarkdown(decoded), sourceType: "article", title: baseTitle };
  }
  // Default: treat as plain text/note.
  return { text: decoded.trim(), sourceType: "note", title: baseTitle };
}
