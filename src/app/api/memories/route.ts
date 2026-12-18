import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";

const categories = new Set(["general", "preferences", "projects", "work", "goals"]);

export async function GET() {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const sql = neon(process.env.DATABASE_URL!);
    const memories = await sql`
      SELECT id::text, category, content, created_at, updated_at
      FROM public.user_memories
      WHERE user_id = ${session.user.id}
      ORDER BY updated_at DESC
      LIMIT 100
    `;
    return NextResponse.json({ memories });
  } catch (error) {
    console.error("Memory list error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر تحميل الذاكرة حالياً." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const body = await request.json();
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    const category = typeof body?.category === "string" && categories.has(body.category) ? body.category : "general";
    if (!content || content.length > 2000) {
      return NextResponse.json({ error: "اكتب معلومة من حرف واحد إلى 2000 حرف." }, { status: 400 });
    }
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`
      INSERT INTO public.user_memories (user_id, category, content)
      VALUES (${session.user.id}, ${category}, ${content})
      RETURNING id::text, category, content, created_at, updated_at
    `;
    return NextResponse.json({ memory: rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Memory create error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر حفظ المعلومة حالياً." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    const category = typeof body?.category === "string" && categories.has(body.category) ? body.category : "general";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !content || content.length > 2000) {
      return NextResponse.json({ error: "تحقق من المعلومة المطلوبة." }, { status: 400 });
    }
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`
      UPDATE public.user_memories
      SET content = ${content}, category = ${category}, updated_at = now()
      WHERE id = ${id}::uuid AND user_id = ${session.user.id}
      RETURNING id::text, category, content, created_at, updated_at
    `;
    if (!rows.length) return NextResponse.json({ error: "المعلومة غير موجودة." }, { status: 404 });
    return NextResponse.json({ memory: rows[0] });
  } catch (error) {
    console.error("Memory update error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر تعديل المعلومة حالياً." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: "معرّف المعلومة غير صالح." }, { status: 400 });
    }
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`
      DELETE FROM public.user_memories
      WHERE id = ${id}::uuid AND user_id = ${session.user.id}
      RETURNING id::text
    `;
    if (!rows.length) return NextResponse.json({ error: "المعلومة غير موجودة." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Memory delete error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر حذف المعلومة حالياً." }, { status: 500 });
  }
}
