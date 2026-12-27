import { NextRequest, NextResponse } from "next/server";
import { getToken, startAuthorization, UserAuthorizationRequiredError } from "@vercel/connect";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type GitHubRepository = { id: number; name: string; full_name: string; private: boolean; html_url: string; default_branch: string; updated_at: string };

async function githubGet(token: string, path: string) {
  const response = await fetch("https://api.github.com" + path, {
    headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + token, "X-GitHub-Api-Version": "2022-11-28" },
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error("GitHub API request failed"), { status: response.status });
  return data;
}

export async function GET(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const subject = { type: "user" as const, id: String(session.user.id) };
    // "*" avoids falling back to the connector owner installation for visitor accounts.
    const tokenParams = { subject, installationId: "*" };
    let token: string;
    try { token = await getToken("github/one-ai-github", tokenParams); }
    catch (error) {
      if (!(error instanceof UserAuthorizationRequiredError)) throw error;
      const { url } = await startAuthorization("github/one-ai-github", tokenParams, { callbackUrl: new URL("/?github=connected", request.url).toString() });
      return NextResponse.json({ connected: false, authorizationRequired: true, authorizationUrl: url, error: "اربط حساب GitHub الخاص بك للمتابعة." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    const installations: Array<{ id: number }> = [];
    for (let page = 1; page <= 10; page++) {
      const payload = await githubGet(token, "/user/installations?per_page=100&page=" + page) as { installations?: Array<{ id: number }> };
      const batch = payload.installations ?? [];
      installations.push(...batch);
      if (batch.length < 100) break;
    }
    const byId = new Map<number, GitHubRepository>();
    for (const installation of installations) {
      let installationCount = 0;
      for (let page = 1; page <= 10; page++) {
        const payload = await githubGet(token, "/user/installations/" + installation.id + "/repositories?per_page=100&page=" + page) as { repositories?: GitHubRepository[]; total_count?: number };
        const batch = payload.repositories ?? [];
        for (const repository of batch) byId.set(repository.id, repository);
        installationCount += batch.length;
        if (batch.length < 100 || installationCount >= (payload.total_count ?? 0)) break;
      }
    }
    const repositories = [...byId.values()].sort((a,b) => b.updated_at.localeCompare(a.updated_at)).map(repository => ({
      id: repository.id, name: repository.name, fullName: repository.full_name, private: repository.private, url: repository.html_url, defaultBranch: repository.default_branch, updatedAt: repository.updated_at,
    }));
    return NextResponse.json({ connected: true, provider: "github", repositories }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("ONE AI delegated GitHub repository request failed", { message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ connected: false, error: "تعذر تحميل مستودعات GitHub لهذا الحساب. أعد ربط GitHub أو تحقق من صلاحيات التطبيق." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}