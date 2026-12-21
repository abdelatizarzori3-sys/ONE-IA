import { NextResponse } from "next/server";
import { getToken } from "@vercel/connect";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type GitHubRepository = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  html_url: string;
  default_branch: string;
  updated_at: string;
};

export async function GET() {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    }

    // Vercel Connect owns provider credentials; tokens are never returned to the browser.
    const token = await getToken("github/one-ai-github", {
      subject: { type: "app" },
    });
    const response = await fetch(
      "https://api.github.com/installation/repositories?per_page=30",
      {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!response.ok) {
      console.error("ONE AI GitHub connector request failed", { status: response.status });
      return NextResponse.json(
        { error: "تعذر قراءة مستودعات GitHub. تحقق من تثبيت التطبيق وصلاحياته." },
        { status: response.status === 401 || response.status === 403 ? 503 : 502 }
      );
    }

    const payload = await response.json() as { repositories?: GitHubRepository[] };
    const repositories = (payload.repositories ?? []).map((repository) => ({
      id: repository.id,
      name: repository.name,
      fullName: repository.full_name,
      private: repository.private,
      url: repository.html_url,
      defaultBranch: repository.default_branch,
      updatedAt: repository.updated_at,
    }));

    return NextResponse.json(
      { connected: true, provider: "github", repositories },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("ONE AI GitHub connector unavailable", { message });
    return NextResponse.json(
      { connected: false, error: "موصل GitHub غير مهيأ أو لم تتم الموافقة على الاتصال بعد." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
