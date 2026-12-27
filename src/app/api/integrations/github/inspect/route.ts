import { NextRequest, NextResponse } from "next/server";
import { getToken } from "@vercel/connect";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

const API = "https://api.github.com";
const MAX_FILES = 10;
const MAX_TOTAL_CHARS = 6500;
const TEXT_FILE = /\.(tsx?|jsx?|mjs|cjs|json|md|yml|yaml|toml|css|scss|html|sql|prisma|py|go|rs|sh|txt)$/i;
const SENSITIVE_PATH = /(^|\/)(?:\.env(?:\..*)?|secrets?|credentials?|certs?|private[-_]?keys?)(\/|$)|(^|\/)(?:[^/]*(?:secret|credential|private[-_]?key|service[-_]?account|firebase.*admin)[^/]*|id_rsa(?:\.pub)?|id_ed25519(?:\.pub)?|\.npmrc|\.netrc|\.pem|\.key|\.p12|\.pfx|\.keystore|\.jks)$/i;

function validRepo(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
}
function validRef(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 120 && /^[A-Za-z0-9._/-]+$/.test(value) && !value.includes("..");
}
async function github(token: string, path: string) {
  const response = await fetch(API + path, {
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" },
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(typeof data.message === "string" ? data.message : "GitHub request failed"), { status: response.status });
  return data;
}

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const body = await request.json();
    const repository = body?.repository;
    const ref = body?.ref;
    if (!validRepo(repository) || !validRef(ref)) return NextResponse.json({ error: "المستودع أو الفرع غير صالح." }, { status: 400 });

    const token = await getToken("github/one-ai-github", {
      subject: { type: "user", id: String(session.user.id) },
      installationId: "*",
    });
    await github(token, "/repos/" + repository);
    const tree = await github(token, `/repos/${repository}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
    const entries = Array.isArray(tree.tree) ? tree.tree : [];
    const priority = (path: string) => /^(README\.md|package\.json|pnpm-lock\.yaml|yarn\.lock|package-lock\.json|tsconfig\.json|next\.config\.[^/]+|src\/app\/page\.tsx)$/i.test(path) ? 0 : 1;
    const files = entries
      .filter((item: any) => item.type === "blob" && typeof item.path === "string" && TEXT_FILE.test(item.path) && !SENSITIVE_PATH.test(item.path) && (item.size || 0) <= 18000)
      .sort((a: any, b: any) => priority(a.path) - priority(b.path) || a.path.localeCompare(b.path))
      .slice(0, MAX_FILES);

    const collected: { path: string; content: string; sha: string }[] = [];
    let total = 0;
    for (const item of files) {
      if (total >= MAX_TOTAL_CHARS) break;
      const file = await github(token, `/repos/${repository}/contents/${item.path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`);
      if (file.encoding !== "base64" || typeof file.content !== "string") continue;
      const content = Buffer.from(file.content.replace(/\n/g, ""), "base64").toString("utf8");
      const remaining = MAX_TOTAL_CHARS - total;
      const trimmed = content.slice(0, remaining);
      collected.push({ path: item.path, content: trimmed, sha: file.sha });
      total += trimmed.length;
    }

    return NextResponse.json({
      success: true,
      repository,
      ref,
      truncated: entries.length > files.length || total >= MAX_TOTAL_CHARS,
      fileCount: collected.length,
      files: collected,
      note: "تم جلب عينة نصية محدودة من المستودع؛ ليست مراجعة كاملة لكل ملف أو تشغيل للاختبارات.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = (error as { status?: number }).status;
    console.error("ONE AI GitHub inspection failed", { status, message: error instanceof Error ? error.message : "unknown" });
    return NextResponse.json({ error: status === 401 || status === 403 ? "صلاحيات GitHub لا تسمح بقراءة هذا المستودع." : "تعذر فحص المستودع. تحقق من اتصال GitHub والفرع." }, { status: status && status >= 400 && status < 500 ? status : 502 });
  }
}
