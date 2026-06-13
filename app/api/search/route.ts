import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { search, type SearchFilters } from "@/lib/search";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const query = typeof body?.query === "string" ? body.query : "";
  if (!query.trim()) {
    return NextResponse.json({ error: "query is required" }, { status: 400 });
  }
  const filters: SearchFilters = {
    yearFrom: typeof body?.yearFrom === "number" ? body.yearFrom : undefined,
    yearTo: typeof body?.yearTo === "number" ? body.yearTo : undefined,
    tags: Array.isArray(body?.tags) ? body.tags : undefined,
    sourceType: typeof body?.sourceType === "string" ? body.sourceType : undefined,
  };
  const db = getDb();
  const { hits, answer } = search(db, query, filters);
  return NextResponse.json({ query, answer, hits, count: hits.length });
}
