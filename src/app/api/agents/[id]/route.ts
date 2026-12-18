import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const { id } = await context.params;
    if (!uuidPattern.test(id)) return NextResponse.json({ error: "معرّف الوكيل غير صالح." }, { status: 400 });
    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    const instructions = typeof body?.instructions === "string" ? body.instructions.trim() : "";
    if (!name || name.length > 80 || description.length > 240 || !instructions || instructions.length > 12000) {
      return NextResponse.json({ error: "بيانات الوكيل غير صالحة." }, { status: 400 });
    }
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`
      UPDATE agents SET name = ${name}, description = ${description},
        instructions = ${instructions}, updated_at = now()
      WHERE id = ${id}::uuid AND user_id = ${session.user.id}
      RETURNING id::text, name, description, instructions, model, created_at, updated_at
    `;
    if (!rows.length) return NextResponse.json({ error: "الوكيل غير موجود." }, { status: 404 });
    return NextResponse.json({ agent: rows[0] });
  } catch (error) {
    console.error("Agent update error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر تحديث الوكيل." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const { id } = await context.params;
    if (!uuidPattern.test(id)) return NextResponse.json({ error: "معرّف الوكيل غير صالح." }, { status: 400 });
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`
      DELETE FROM agents WHERE id = ${id}::uuid AND user_id = ${session.user.id}
      RETURNING id::text
    `;
    if (!rows.length) return NextResponse.json({ error: "الوكيل غير موجود." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Agent delete error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر حذف الوكيل." }, { status: 500 });
  }
}
