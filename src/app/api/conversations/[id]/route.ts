import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    }
    const { id } = await context.params;
    if (!uuidPattern.test(id)) {
      return NextResponse.json({ error: "معرّف المحادثة غير صالح." }, { status: 400 });
    }
    const sql = neon(process.env.DATABASE_URL!);
    const owned = await sql`
      SELECT id::text, title, created_at, updated_at
      FROM conversations
      WHERE id = ${id}::uuid AND user_id = ${session.user.id}
      LIMIT 1
    `;
    if (!owned.length) {
      return NextResponse.json({ error: "المحادثة غير موجودة." }, { status: 404 });
    }
    const messages = await sql`
      SELECT id::text, role, content, model, created_at
      FROM messages
      WHERE conversation_id = ${id}::uuid
      ORDER BY created_at ASC
    `;
    return NextResponse.json({ conversation: owned[0], messages });
  } catch (error) {
    console.error("Conversation detail error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر تحميل المحادثة." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    }
    const { id } = await context.params;
    if (!uuidPattern.test(id)) {
      return NextResponse.json({ error: "معرّف المحادثة غير صالح." }, { status: 400 });
    }
    const sql = neon(process.env.DATABASE_URL!);
    const deleted = await sql`
      DELETE FROM conversations
      WHERE id = ${id}::uuid AND user_id = ${session.user.id}
      RETURNING id::text
    `;
    if (!deleted.length) {
      return NextResponse.json({ error: "المحادثة غير موجودة." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Conversation delete error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر حذف المحادثة." }, { status: 500 });
  }
}
