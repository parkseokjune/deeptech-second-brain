// Lightweight text utilities — no external deps, deterministic, fully testable.

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for", "with",
  "is", "are", "was", "were", "be", "been", "being", "as", "at", "by", "from",
  "that", "this", "these", "those", "it", "its", "we", "you", "they", "he", "she",
  "i", "our", "their", "his", "her", "can", "will", "would", "should", "could",
  "has", "have", "had", "do", "does", "did", "not", "no", "so", "if", "then",
  "than", "such", "into", "over", "under", "about", "which", "who", "whom",
  "what", "when", "where", "why", "how", "all", "any", "both", "each", "more",
  "most", "other", "some", "only", "own", "same", "also", "via", "using", "used",
  // common non-topical verbs/adverbs that pollute keyword tags
  "remains", "remain", "shows", "show", "shown", "achieve", "achieves", "achieved",
  "exhibits", "exhibit", "review", "reviews", "recent", "recently", "however",
  "replacing", "replace", "promise", "promises", "suppresses", "lowers", "lower",
  "compare", "compares", "remaining", "become", "becomes", "based", "toward",
  "within", "between", "across", "many", "much", "very", "while", "still",
]);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9\-+]*/g) || []).filter(
    (t) => t.length >= 2 && !STOPWORDS.has(t)
  );
}

// Split into sentences. Handles common scientific abbreviations crudely but well enough.
export function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  // Protect a few abbreviations from being treated as sentence ends.
  const protectedText = cleaned
    .replace(/\b(e\.g|i\.e|et al|vs|Fig|Eq|cf|approx|ca)\./gi, (m) => m.replace(".", "∯"));
  const parts = protectedText
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => s.replace(/∯/g, ".").trim())
    .filter((s) => s.length > 0);
  return parts;
}

export function isStopword(t: string): boolean {
  return STOPWORDS.has(t);
}

// Term frequency map for an array of tokens.
export function termFreq(tokens: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tokens) m.set(t, (m.get(t) || 0) + 1);
  return m;
}
