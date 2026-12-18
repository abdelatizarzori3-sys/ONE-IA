import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const sql = neon(process.env.DATABASE_URL!);
    const agents = await sql`
      SELECT id::text, name, description, instructions, model, created_at, updated_at
      FROM agents WHERE user_id = ${session.user.id}
      ORDER BY updated_at DESC LIMIT 100
    `;
    return NextResponse.json({ agents });
  } catch (error) {
    console.error("Agent list error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر تحميل الوكلاء." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    const instructions = typeof body?.instructions === "string" ? body.instructions.trim() : "";
    if (!name || name.length > 80 || description.length > 240 || !instructions || instructions.length > 12000) {
      return NextResponse.json({ error: "تحقق من الاسم والوصف والتعليمات. الحد الأقصى للتعليمات 12,000 حرف." }, { status: 400 });
    }
    const sql = neon(process.env.DATABASE_URL!);
    const created = await sql`
      INSERT INTO agents (user_id, name, description, instructions)
      VALUES (${session.user.id}, ${name}, ${description}, ${instructions})
      RETURNING id::text, name, description, instructions, model, created_at, updated_at
    `;
    return NextResponse.json({ agent: created[0] }, { status: 201 });
  } catch (error) {
    console.error("Agent create error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر إنشاء الوكيل." }, { status: 500 });
  }
}
