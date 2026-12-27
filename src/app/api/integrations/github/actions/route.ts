import { NextRequest, NextResponse } from "next/server";
import { getToken } from "@vercel/connect";
import { auth } from "@/lib/auth/server";
import { createGitHubApprovalToken, hashApprovedContent, verifyGitHubApprovalToken } from "@/lib/github-approval";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const API = "https://api.github.com";
const WORK_BRANCH = /^one-ai\/delegated-[A-Za-z0-9._-]{1,80}$/;
const BLOCKED_PATHS = [
  /^\.env(?:\.|$)/i, /(^|\/)\.env(?:\.|$)/i, /(^|\/)(?:secrets?|credentials?)(\/|\.|$)/i,
  /(^|\/)(?:prisma|migrations?)(\/|$)/i, /(^|\/)(?:auth|authentication|security)(\/|$)/i,
  /(^|\/)src\/lib\/auth(\/|$)/i, /(^|\/)src\/app\/api\/chat\/route\.ts$/i,
  /(^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i,
  /^\.github\/workflows\//i,
  /(^|\/)(?:\.env(?:\..*)?|secrets?|credentials?|certs?|private[-_]?keys?)(\/|$)/i,
  /(^|\/)(?:[^/]*(?:secret|credential|private[-_]?key|service[-_]?account|firebase.*admin)[^/]*|id_rsa(?:\.pub)?|id_ed25519(?:\.pub)?|\.npmrc|\.netrc|\.pem|\.key|\.p12|\.pfx|\.keystore|\.jks)$/i
];

async function github(token: string, path: string, init?: RequestInit) {
  const response = await fetch(`${API}${path}`, {
    ...init, cache: "no-store",
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(typeof data?.message === "string" ? data.message : "GitHub request failed"), { status: response.status });
  return data;
}
function validRepo(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
}
function validBranch(value: unknown): value is string {
  return typeof value === "string" && WORK_BRANCH.test(value) && !value.includes("..");
}
function blockedPath(path: string) {
  return path.length > 240 || path.startsWith("/") || path.split("/").some(part => !part || part === "." || part === "..") || BLOCKED_PATHS.some(pattern => pattern.test(path));
}

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
    const body = await request.json();
    const action = body?.action;
    const repository = body?.repository;
    if (!validRepo(repository)) return NextResponse.json({ error: "المستودع غير مسموح." }, { status: 400 });
    const token = await getToken("github/one-ai-github", {
      subject: { type: "user", id: String(session.user.id) },
      installationId: "*",
    });
    await github(token, "/repos/" + repository);

    if (action === "approve_proposal") {
      const branch = typeof body?.branch === "string" ? body.branch.trim() : "";
      const base = typeof body?.base === "string" ? body.base.trim() : "";
      let requestedFiles: unknown = body?.files;
      if (typeof requestedFiles === "string") {
        try { requestedFiles = JSON.parse(requestedFiles); } catch { requestedFiles = null; }
      }
      if (!validBranch(branch) || !base || base.length > 120 || !/^[A-Za-z0-9._/-]+$/.test(base) || base.includes("..") || !Array.isArray(requestedFiles) || requestedFiles.length < 1 || requestedFiles.length > 5) {
        return NextResponse.json({ error: "بيانات الموافقة غير صالحة." }, { status: 400 });
      }
      const approvedFiles: Array<{ path: string; sha256: string }> = [];
      const seen = new Set<string>();
      for (const file of requestedFiles) {
        if (!file || typeof file.path !== "string" || typeof file.content !== "string" || blockedPath(file.path) || file.content.length < 1 || Buffer.byteLength(file.content, "utf8") > 120000 || seen.has(file.path)) {
          return NextResponse.json({ error: "تحتوي الموافقة على ملف غير صالح أو مكرر أو محظور." }, { status: 400 });
        }
        seen.add(file.path);
        approvedFiles.push({ path: file.path, sha256: hashApprovedContent(file.content) });
      }
      const approvalToken = createGitHubApprovalToken({
        userId: String(session.user.id), repository, base, branch, files: approvedFiles,
      });
      return NextResponse.json({ success: true, approvalToken, expiresInSeconds: 600 }, { headers: { "Cache-Control": "no-store" } });
    }

    const approval = verifyGitHubApprovalToken(body?.approvalToken);
    if (!approval || approval.userId !== String(session.user.id) || approval.repository !== repository) {
      return NextResponse.json({ error: "الموافقة غير صالحة أو انتهت صلاحيتها. اعرض الاقتراح ووافق عليه من جديد." }, { status: 403 });
    }

    if (action === "create_branch") {
      const name = typeof body?.branch === "string" ? body.branch.trim() : "";
      const base = typeof body?.base === "string" ? body.base.trim() : "";
      if (!validBranch(name) || !base || base.length > 120 || !/^[A-Za-z0-9._/-]+$/.test(base) || base.includes("..") || approval.branch !== name || approval.base !== base) {
        return NextResponse.json({ error: "فرع العمل أو الفرع الأساسي غير صالح." }, { status: 400 });
      }
      const source = await github(token, `/repos/${repository}/git/ref/heads/${encodeURIComponent(base)}`);
      const result = await github(token, `/repos/${repository}/git/refs`, { method: "POST", body: JSON.stringify({ ref: `refs/heads/${name}`, sha: source.object.sha }) });
      return NextResponse.json({ success: true, action, branch: result.ref?.replace("refs/heads/", "") || name });
    }

    if (action === "commit_file") {
      const branch = typeof body?.branch === "string" ? body.branch.trim() : "";
      const path = typeof body?.path === "string" ? body.path.trim() : "";
      const content = typeof body?.content === "string" ? body.content : "";
      const approvedFile = approval.files.find(file => file.path === path);
      if (!validBranch(branch) || approval.branch !== branch || !approvedFile || approvedFile.sha256 !== hashApprovedContent(content) || blockedPath(path) || content.length < 1 || Buffer.byteLength(content, "utf8") > 120000) {
        return NextResponse.json({ error: "الفرع أو المسار محظور أو أن محتوى الملف يتجاوز الحد المسموح." }, { status: 400 });
      }
      let sha: string | undefined;
      try {
        const existing = await github(token, `/repos/${repository}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`);
        if (existing?.type !== "file" || typeof existing?.sha !== "string") return NextResponse.json({ error: "المسار الموجود ليس ملفاً عادياً." }, { status: 409 });
        sha = existing.sha;
      } catch (error) { if ((error as { status?: number }).status !== 404) throw error; }
      const result = await github(token, `/repos/${repository}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
        method: "PUT", body: JSON.stringify({ message: `ONE AI: update ${path}`, content: Buffer.from(content, "utf8").toString("base64"), branch, ...(sha ? { sha } : {}) })
      });
      return NextResponse.json({ success: true, action, commit: result.commit?.sha, path, branch });
    }

    if (action === "create_pull_request") {
      const head = typeof body?.head === "string" ? body.head.trim() : "";
      const base = typeof body?.base === "string" ? body.base.trim() : "";
      const title = typeof body?.title === "string" ? body.title.trim().slice(0, 200) : "";
      const description = typeof body?.description === "string" ? body.description.slice(0, 5000) : "";
      if (!validBranch(head) || !base || base.length > 120 || !/^[A-Za-z0-9._/-]+$/.test(base) || base.includes("..") || !title || approval.branch !== head || approval.base !== base) {
        return NextResponse.json({ error: "بيانات Pull Request غير صالحة." }, { status: 400 });
      }
      const result = await github(token, `/repos/${repository}/pulls`, { method: "POST", body: JSON.stringify({ head, base, title, body: description }) });
      return NextResponse.json({ success: true, action, number: result.number, url: result.html_url });
    }
    return NextResponse.json({ error: "الإجراء غير مدعوم." }, { status: 400 });
  } catch (error) {
    const status = (error as { status?: number }).status;
    const message = error instanceof Error ? error.message : "تعذر تنفيذ عملية GitHub.";
    console.error("ONE AI GitHub action failed", { status, message });
    return NextResponse.json({ error: status === 401 || status === 403 ? "صلاحيات GitHub الحالية لا تسمح بهذه العملية." : status === 404 ? "المستودع أو الفرع غير موجود أو لا يمكن الوصول إليه." : status === 422 ? "رفض GitHub العملية؛ تحقق من وجود الفرع وصحة البيانات." : "تعذر تنفيذ عملية GitHub." }, { status: status && status >= 400 && status < 500 ? status : 502 });
  }
}
