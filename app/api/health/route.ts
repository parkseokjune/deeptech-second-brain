import { NextResponse } from "next/server";
import { DatabaseSync } from "node:sqlite";

export const runtime = "nodejs";

export async function GET() {
  // Verify the built-in SQLite engine is reachable.
  let sqliteOk = false;
  let sqliteVersion = "";
  try {
    const db = new DatabaseSync(":memory:");
    const row = db.prepare("SELECT sqlite_version() AS v").get() as { v: string };
    sqliteVersion = row.v;
    sqliteOk = true;
    db.close();
  } catch (e) {
    sqliteOk = false;
  }
  return NextResponse.json({
    status: "ok",
    service: "deeptech-second-brain",
    node: process.version,
    sqlite: sqliteOk ? `ok (v${sqliteVersion})` : "unavailable",
    time: new Date().toISOString(),
  });
}
