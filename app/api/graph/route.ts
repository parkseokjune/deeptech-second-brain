import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { buildGraph } from "@/lib/graph";

export const runtime = "nodejs";

export async function GET() {
  const db = getDb();
  const { nodes, edges, stats } = buildGraph(db);
  return NextResponse.json({ nodes, edges, stats });
}
