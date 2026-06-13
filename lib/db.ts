// Local-first storage using Node's built-in SQLite (no native build step).
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const DATA_DIR = join(process.cwd(), ".data");
const DB_PATH = join(DATA_DIR, "brain.db");

// Cache the connection on globalThis so Next.js dev hot-reload doesn't open many.
declare global {
  // eslint-disable-next-line no-var
  var __brainDb: DatabaseSync | undefined;
}

function init(db: DatabaseSync) {
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      url TEXT,
      source_type TEXT NOT NULL DEFAULT 'note',
      authors TEXT NOT NULL DEFAULT '[]',
      year INTEGER,
      content TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      embedding TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      idx INTEGER NOT NULL,
      text TEXT NOT NULL,
      embedding TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      due TEXT NOT NULL,
      stability REAL NOT NULL DEFAULT 0,
      difficulty REAL NOT NULL DEFAULT 0,
      reps INTEGER NOT NULL DEFAULT 0,
      lapses INTEGER NOT NULL DEFAULT 0,
      state TEXT NOT NULL DEFAULT 'new',
      last_review TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_chunks_item ON chunks(item_id);
    CREATE INDEX IF NOT EXISTS idx_cards_due ON cards(due);
  `);
}

export function getDb(): DatabaseSync {
  if (globalThis.__brainDb) return globalThis.__brainDb;
  mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  init(db);
  globalThis.__brainDb = db;
  return db;
}

// Used by tests to run against an isolated in-memory database.
export function createMemoryDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  init(db);
  return db;
}
