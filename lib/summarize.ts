// Extractive summary, keyword tagging, and cloze-card generation.
// Local heuristics by default; an LLM can replace these behind the same returns.
import { tokenize, splitSentences, termFreq } from "./text";

const SUMMARY_MAX_CHARS = 500;

function capLength(s: string, max = SUMMARY_MAX_CHARS): string {
  if (s.length <= max) return s;
  // cut at the last word boundary before the limit
  const cut = s.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

export function summarize(content: string, maxSentences = 3): string {
  const sentences = splitSentences(content);
  if (sentences.length <= maxSentences) return capLength(sentences.join(" "));

  const docTokens = tokenize(content);
  const tf = termFreq(docTokens);
  const maxTf = Math.max(1, ...tf.values());

  // Score each sentence by mean normalized term frequency of its content words,
  // with a mild position prior (earlier sentences matter more in papers/abstracts).
  const scored = sentences.map((s, i) => {
    const toks = tokenize(s);
    if (toks.length === 0) return { i, s, score: 0 };
    let sum = 0;
    for (const t of toks) sum += (tf.get(t) || 0) / maxTf;
    const lengthNorm = sum / Math.sqrt(toks.length);
    const positionPrior = 1 + (sentences.length - i) / (sentences.length * 4);
    return { i, s, score: lengthNorm * positionPrior };
  });

  const top = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.i - b.i); // restore reading order
  return capLength(top.map((t) => t.s).join(" "));
}

export function extractTags(content: string, title = "", max = 6): string[] {
  const titleTokens = new Set(tokenize(title));
  const tf = termFreq(tokenize(content));
  const scored = [...tf.entries()].map(([term, count]) => ({
    term,
    // Boost terms that also appear in the title; penalize ultra-common single chars.
    score: count * (titleTokens.has(term) ? 1.8 : 1) * (term.length >= 4 ? 1.2 : 1),
  }));
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.term);
}

export type GeneratedCard = { question: string; answer: string };

// Cloze-deletion cards from the most informative sentences.
export function generateCards(content: string, title: string, max = 3): GeneratedCard[] {
  const sentences = splitSentences(content).filter((s) => {
    const toks = tokenize(s);
    return toks.length >= 5 && toks.length <= 40;
  });
  const tf = termFreq(tokenize(content));
  const cards: GeneratedCard[] = [];
  const usedAnswers = new Set<string>();

  // Rank sentences by total informativeness.
  const ranked = sentences
    .map((s) => {
      const toks = tokenize(s);
      const score = toks.reduce((a, t) => a + (tf.get(t) || 0), 0) / toks.length;
      return { s, toks, score };
    })
    .sort((a, b) => b.score - a.score);

  for (const { s, toks } of ranked) {
    if (cards.length >= max) break;
    // Pick the salient term to blank: rarest informative token (high length, mid freq).
    const candidates = toks
      .filter((t) => t.length >= 5 && !usedAnswers.has(t))
      .map((t) => ({ t, freq: tf.get(t) || 0 }))
      .sort((a, b) => a.freq - b.freq); // rarer = more distinctive
    if (candidates.length === 0) continue;
    const answer = candidates[0].t;
    usedAnswers.add(answer);
    // Build cloze: replace the first whole-word occurrence (case-insensitive).
    const re = new RegExp(`\\b${answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (!re.test(s)) continue;
    const question = `${s.replace(re, "____")}  (출처: ${title})`;
    cards.push({ question, answer });
  }
  return cards;
}
