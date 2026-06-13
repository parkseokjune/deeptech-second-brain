import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ingest } from "@/lib/ingest";
import { extractFile } from "@/lib/extract";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "expected multipart/form-data" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file field is required" }, { status: 400 });
  }
  const titleOverride = (form.get("title") as string | null)?.trim();

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const extracted = await extractFile(file.name, file.type, bytes);
    if (!extracted.text || extracted.text.length < 20) {
      return NextResponse.json(
        { error: "추출된 텍스트가 너무 짧습니다 (스캔 PDF이거나 빈 파일일 수 있음)" },
        { status: 422 }
      );
    }
    const db = getDb();
    const result = ingest(db, {
      title: titleOverride || extracted.title,
      content: extracted.text,
      sourceType: extracted.sourceType,
    });
    return NextResponse.json(
      { ok: true, item: result, chars: extracted.text.length, filename: file.name },
      { status: 201 }
    );
  } catch (e: any) {
    return NextResponse.json({ error: `파싱 실패: ${String(e?.message ?? e)}` }, { status: 500 });
  }
}
