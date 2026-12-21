import { NextRequest, NextResponse } from "next/server";
import { getToken } from "@vercel/connect";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const OWNER = "abdelatizarzori3-sys";
const API = "https://api.github.com";

async function github(token: string, path: string, init?: RequestInit) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data?.message === "string" ? data.message : "GitHub request failed";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}

function validRepo(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
}

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });

    const body = await request.json();
    const action = body?.action;
    const repository = body?.repository;
    if (!validRepo(repository) || !repository.startsWith(`${OWNER}/`)) {
      return NextResponse.json({ error: "اختر مستودعاً متاحاً ضمن حساب GitHub المرتبط." }, { status: 400 });
    }

    const token = await getToken("github/one-ai-github", { subject: { type: "app" } });

    if (action === "create_branch") {
      const name = typeof body?.branch === "string" ? body.branch.trim() : "";
      const base = typeof body?.base === "string" ? body.base.trim() : "";
      if (!/^[A-Za-z0-9._/-]{1,100}$/.test(name) || name.includes("..") || name.startsWith("/") || !base) {
        return NextResponse.json({ error: "اسم الفرع أو الفرع الأساسي غير صالح." }, { status: 400 });
      }
      const source = await github(token, `/repos/${repository}/git/ref/heads/${encodeURIComponent(base)}`);
      const result = await github(token, `/repos/${repository}/git/refs`, {
        method: "POST",
        body: JSON.stringify({ ref: `refs/heads/${name}`, sha: source.object.sha }),
      });
      return NextResponse.json({ success: true, action, branch: result.ref?.replace("refs/heads/", "") || name });
    }

    if (action === "commit_file") {
      const branch = typeof body?.branch === "string" ? body.branch.trim() : "";
      const path = typeof body?.path === "string" ? body.path.trim() : "";
      const content = typeof body?.content === "string" ? body.content : "";
      if (!branch || !/^[A-Za-z0-9._/-]{1,100}$/.test(branch) || branch.includes("..") ||
          !path || path.length > 240 || path.startsWith("/") || path.split("/").some((part: string) => !part || part === "." || part === "..") ||
          content.length < 1 || Buffer.byteLength(content, "utf8") > 120000) {
        return NextResponse.json({ error: "تحقق من الفرع والمسار ومحتوى الملف (الحد الأقصى 120 كيلوبايت)." }, { status: 400 });
      }
      let sha: string | undefined;
      try {
        const existing = await github(token, `/repos/${repository}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`);
        if (existing?.type !== "file" || typeof existing?.sha !== "string") {
          return NextResponse.json({ error: "المسار موجود لكنه ليس ملفاً عادياً." }, { status: 409 });
        }
        sha = existing.sha;
      } catch (error) {
        if ((error as { status?: number }).status !== 404) throw error;
      }
      const result = await github(token, `/repos/${repository}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
        method: "PUT",
        body: JSON.stringify({
          message: `ONE AI: update ${path}`,
          content: Buffer.from(content, "utf8").toString("base64"),
          branch,
          ...(sha ? { sha } : {}),
        }),
      });
      return NextResponse.json({ success: true, action, commit: result.commit?.sha, path, branch });
    }

    if (action === "create_pull_request") {
      const head = typeof body?.head === "string" ? body.head.trim() : "";
      const base = typeof body?.base === "string" ? body.base.trim() : "";
      const title = typeof body?.title === "string" ? body.title.trim().slice(0, 200) : "";
      const description = typeof body?.description === "string" ? body.description.slice(0, 5000) : "";
      if (!head || !base || !title) return NextResponse.json({ error: "الفرع المصدر والهدف وعنوان طلب الدمج مطلوبة." }, { status: 400 });
      const result = await github(token, `/repos/${repository}/pulls`, {
        method: "POST",
        body: JSON.stringify({ head, base, title, body: description }),
      });
      return NextResponse.json({ success: true, action, number: result.number, url: result.html_url });
    }

    return NextResponse.json({ error: "الإجراء غير مدعوم." }, { status: 400 });
  } catch (error) {
    const status = (error as { status?: number }).status;
    const message = error instanceof Error ? error.message : "تعذر تنفيذ عملية GitHub.";
    console.error("ONE AI GitHub action failed", { status, message });
    return NextResponse.json(
      { error: status === 401 || status === 403
          ? "صلاحيات GitHub الحالية لا تسمح بهذه العملية. تحقق من تثبيت التطبيق وصلاحيات Contents وPull requests."
          : status === 404
            ? "المستودع أو الفرع غير موجود، أو أن التطبيق لا يملك صلاحية الوصول إليه."
            : status === 422
              ? "رفض GitHub العملية؛ قد يكون الفرع موجوداً مسبقاً أو أن البيانات غير صالحة."
              : "تعذر تنفيذ عملية GitHub. تحقق من الاتصال والصلاحيات ثم حاول مجدداً." },
      { status: status && status >= 400 && status < 500 ? status : 502 }
    );
  }
}
