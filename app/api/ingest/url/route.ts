import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ingest } from "@/lib/ingest";
import { fetchUrlAsIngest } from "@/lib/fetchUrl";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const url = typeof body?.url === "string" ? body.url : "";
  if (!url.trim()) {
    return NextResponse.json({ error: "URL이 필요합니다" }, { status: 400 });
  }
  try {
    const input = await fetchUrlAsIngest(url);
    const db = getDb();
    const result = ingest(db, input);
    return NextResponse.json({ ok: true, item: result, sourceType: input.sourceType, url: input.url }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? e) }, { status: 400 });
  }
}
