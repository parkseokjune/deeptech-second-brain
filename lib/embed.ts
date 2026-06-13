// Deterministic local embedding — a hashed bag-of-features vector.
// Zero network, zero API key, fully reproducible. This is the default "local-first"
// embedding provider; a real model (Claude / on-device) can be swapped behind the
// same `embed()` interface later without changing callers.

import { tokenize } from "./text";

export const EMBED_DIM = 256;

// FNV-1a 32-bit hash → stable bucket index.
function hashToBucket(s: string, dim: number): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % dim;
}

// Build an L2-normalized vector from word unigrams + bigrams (captures a bit of
// phrase structure so "solid electrolyte" ≠ "electrolyte solid" entirely).
export function embed(text: string, dim: number = EMBED_DIM): Float64Array {
  const vec = new Float64Array(dim);
  const tokens = tokenize(text);
  if (tokens.length === 0) return vec;

  const add = (feature: string, weight: number) => {
    vec[hashToBucket(feature, dim)] += weight;
  };

  // Unigrams with sublinear term-frequency weighting.
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  for (const [t, c] of tf) add(t, 1 + Math.log(c));

  // Bigrams (lighter weight).
  for (let i = 0; i < tokens.length - 1; i++) {
    add(`${tokens[i]}_${tokens[i + 1]}`, 0.5);
  }

  // L2 normalize.
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm > 0) for (let i = 0; i < dim; i++) vec[i] /= norm;
  return vec;
}

export function cosine(a: Float64Array, b: Float64Array): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot; // vectors are already L2-normalized
}

// Mean of several vectors, renormalized — used for an item-level vector from chunks.
export function meanVector(vecs: Float64Array[], dim: number = EMBED_DIM): Float64Array {
  const out = new Float64Array(dim);
  if (vecs.length === 0) return out;
  for (const v of vecs) for (let i = 0; i < dim; i++) out[i] += v[i];
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += out[i] * out[i];
  norm = Math.sqrt(norm);
  if (norm > 0) for (let i = 0; i < dim; i++) out[i] /= norm;
  return out;
}

// (De)serialize for SQLite storage as compact JSON.
export function vecToJson(v: Float64Array): string {
  return JSON.stringify(Array.from(v, (x) => Math.round(x * 1e6) / 1e6));
}
export function vecFromJson(s: string): Float64Array {
  return Float64Array.from(JSON.parse(s) as number[]);
}
