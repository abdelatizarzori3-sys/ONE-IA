import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    }
    const sql = neon(process.env.DATABASE_URL!);
    const conversations = await sql`
      SELECT id::text, title, created_at, updated_at
      FROM conversations
      WHERE user_id = ${session.user.id}
      ORDER BY updated_at DESC
      LIMIT 100
    `;
    return NextResponse.json({ conversations });
  } catch (error) {
    console.error("Conversation list error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر تحميل سجل المحادثات." }, { status: 500 });
  }
}
