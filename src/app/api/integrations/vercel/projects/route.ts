import { NextResponse } from "next/server";
import { getToken } from "@vercel/connect";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VercelProject = {
  id: string;
  name: string;
  framework?: string | null;
  updatedAt?: number;
  link?: { type?: string; repo?: string };
};

export async function GET() {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    }

    // Vercel Connect owns OAuth credentials; tokens never leave this server route.
    const token = await getToken("vercel/one-ai-vercel", {
      subject: { type: "app" },
    });
    const response = await fetch("https://api.vercel.com/v9/projects?limit=30&teamId=team_BZsWx2tesHgMANbY8y8uwpS0", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.error("ONE AI Vercel connector request failed", { status: response.status });
      return NextResponse.json(
        { error: "تعذر قراءة مشاريع Vercel. تحقق من التفويض وصلاحيات القراءة." },
        { status: response.status === 401 || response.status === 403 ? 503 : 502 }
      );
    }

    const payload = await response.json() as { projects?: VercelProject[] };
    const projects = (payload.projects ?? []).map((project) => ({
      id: project.id,
      name: project.name,
      framework: project.framework ?? null,
      updatedAt: project.updatedAt ?? null,
      repository: project.link?.repo ?? null,
    }));

    return NextResponse.json(
      { connected: true, provider: "vercel", projects },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("ONE AI Vercel connector unavailable", { message });
    return NextResponse.json(
      { connected: false, error: "موصل Vercel غير مهيأ أو لم تتم الموافقة على الاتصال بعد." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
