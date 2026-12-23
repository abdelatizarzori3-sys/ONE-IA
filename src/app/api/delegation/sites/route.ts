import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";
import {
  isMissingAuthorizedSitesTable,
  normalizePublicHttpsOrigin,
} from "@/lib/security/public-site-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = new Set(["read", "create", "edit", "publish"]);
const sql = () => neon(process.env.DATABASE_URL!);

function unavailableSchema() {
  return NextResponse.json(
    { error: "ميزة تفويض المواقع غير مهيأة بعد. يلزم ترحيل قاعدة بيانات معتمد؛ لم يجرِ التطبيق أي تغيير تلقائي على المخطط." },
    { status: 503, headers: { "Cache-Control": "no-store" } }
  );
}

async function currentUser() {
  const { data } = await auth.getSession();
  return data?.user ?? null;
}

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const sites = await sql()`
      SELECT id::text, origin, label, permissions, created_at, updated_at
      FROM authorized_sites WHERE user_id = ${user.id}
      ORDER BY updated_at DESC
    `;
    return NextResponse.json({ sites }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isMissingAuthorizedSitesTable(error)) return unavailableSchema();
    console.error("Authorized sites read failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر تحميل المواقع المصرّح بها." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const body = await request.json();
    const raw = typeof body?.url === "string" ? body.url.trim() : "";
    const label = typeof body?.label === "string" ? body.label.trim().slice(0, 80) : "";
    const permissions = Array.isArray(body?.permissions)
      ? [...new Set(body.permissions.filter((item: unknown): item is string => typeof item === "string" && ALLOWED.has(item)))]
      : [];
    if (!raw || !label || permissions.length === 0) {
      return NextResponse.json({ error: "أدخل رابط الموقع واسماً وحدد صلاحية واحدة على الأقل." }, { status: 400 });
    }
    const origin = normalizePublicHttpsOrigin(raw);
    if (!origin) {
      return NextResponse.json({ error: "يسمح فقط بمواقع عامة تستخدم HTTPS، دون عناوين محلية أو بيانات دخول في الرابط." }, { status: 400 });
    }
    const rows = await sql()`
      INSERT INTO authorized_sites (user_id, origin, label, permissions)
      VALUES (${user.id}, ${origin}, ${label}, ${JSON.stringify(permissions)}::jsonb)
      ON CONFLICT (user_id, origin)
      DO UPDATE SET label = EXCLUDED.label, permissions = EXCLUDED.permissions, updated_at = NOW()
      RETURNING id::text, origin, label, permissions, created_at, updated_at
    `;
    return NextResponse.json({ site: rows[0] }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isMissingAuthorizedSitesTable(error)) return unavailableSchema();
    console.error("Authorized site save failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر حفظ التفويض." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const id = request.nextUrl.searchParams.get("id");
    if (!id || !/^\d+$/.test(id)) return NextResponse.json({ error: "معرّف التفويض غير صالح." }, { status: 400 });
    const rows = await sql()`DELETE FROM authorized_sites WHERE id = ${id} AND user_id = ${user.id} RETURNING id`;
    if (!rows.length) return NextResponse.json({ error: "لم يتم العثور على التفويض." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (isMissingAuthorizedSitesTable(error)) return unavailableSchema();
    console.error("Authorized site revoke failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر إلغاء التفويض." }, { status: 500 });
  }
}
