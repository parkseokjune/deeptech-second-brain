// FSRS (Free Spaced Repetition Scheduler) — the algorithm RemNote/Anki adopted
// for ~20-30% fewer reviews at equal retention. Implemented from the v4 spec with
// the published default weights. No dependencies, deterministic, unit-testable.

export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy
export type CardState = "new" | "learning" | "review";

export type CardScheduling = {
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  state: CardState;
  lastReview: string | null; // ISO
  due: string; // ISO
};

const W = [
  0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.34,
  1.26, 0.29, 2.61,
];
const DECAY = -0.5;
const FACTOR = 19 / 81;
const REQUEST_RETENTION = 0.9;
const MIN_DIFFICULTY = 1;
const MAX_DIFFICULTY = 10;
const DAY_MS = 86_400_000;

const clampDiff = (d: number) => Math.min(MAX_DIFFICULTY, Math.max(MIN_DIFFICULTY, d));

// Retrievability after `elapsedDays` given stability S.
export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY);
}

// Interval (days) at which retrievability decays to the target retention.
export function intervalDays(stability: number): number {
  const i = (stability / FACTOR) * (Math.pow(REQUEST_RETENTION, 1 / DECAY) - 1);
  return Math.max(1, Math.round(i));
}

function initialStability(rating: Rating): number {
  return Math.max(0.1, W[rating - 1]);
}
function initialDifficulty(rating: Rating): number {
  return clampDiff(W[4] - (rating - 3) * W[5]);
}

function nextDifficulty(d: number, rating: Rating): number {
  const dd = d - W[6] * (rating - 3);
  // mean reversion toward the difficulty of an "Easy" first answer
  return clampDiff(W[7] * initialDifficulty(4) + (1 - W[7]) * dd);
}

function nextStabilityRecall(d: number, s: number, r: number, rating: Rating): number {
  const hard = rating === 2 ? W[15] : 1;
  const easy = rating === 4 ? W[16] : 1;
  const inc =
    Math.exp(W[8]) *
    (11 - d) *
    Math.pow(s, -W[9]) *
    (Math.exp(W[10] * (1 - r)) - 1) *
    hard *
    easy;
  return s * (1 + inc);
}

function nextStabilityForget(d: number, s: number, r: number): number {
  const post =
    W[11] *
    Math.pow(d, -W[12]) *
    (Math.pow(s + 1, W[13]) - 1) *
    Math.exp(W[14] * (1 - r));
  return Math.min(post, s); // never increase stability on a lapse
}

// Apply a review grade. Pure function — returns the new scheduling fields.
export function review(card: CardScheduling, rating: Rating, nowMs: number): CardScheduling {
  let stability: number;
  let difficulty: number;
  let lapses = card.lapses;
  let state: CardState = "review";

  if (card.state === "new" || card.reps === 0) {
    stability = initialStability(rating);
    difficulty = initialDifficulty(rating);
    if (rating === 1) lapses += 1;
  } else {
    const lastMs = card.lastReview ? Date.parse(card.lastReview) : nowMs;
    const elapsedDays = Math.max(0, (nowMs - lastMs) / DAY_MS);
    const r = retrievability(elapsedDays, card.stability);
    difficulty = nextDifficulty(card.difficulty, rating);
    if (rating === 1) {
      stability = nextStabilityForget(card.difficulty, card.stability, r);
      lapses += 1;
      state = "learning";
    } else {
      stability = nextStabilityRecall(card.difficulty, card.stability, r, rating);
    }
  }

  // Again on a card gets a short learning step; otherwise schedule by interval.
  let dueMs: number;
  if (rating === 1) {
    dueMs = nowMs + 10 * 60 * 1000; // 10 minutes
    state = "learning";
  } else {
    dueMs = nowMs + intervalDays(stability) * DAY_MS;
  }

  return {
    stability,
    difficulty,
    reps: card.reps + 1,
    lapses,
    state,
    lastReview: new Date(nowMs).toISOString(),
    due: new Date(dueMs).toISOString(),
  };
}

// Human-readable next interval for UI preview, without mutating the card.
export function previewInterval(card: CardScheduling, rating: Rating, nowMs: number): string {
  const next = review(card, rating, nowMs);
  const ms = Date.parse(next.due) - nowMs;
  if (ms < 60 * 60 * 1000) return `${Math.round(ms / 60000)}분`;
  if (ms < DAY_MS) return `${Math.round(ms / (60 * 60 * 1000))}시간`;
  return `${Math.round(ms / DAY_MS)}일`;
}
