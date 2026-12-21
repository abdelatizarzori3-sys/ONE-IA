import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getTorConfigurationStatus } from "@/lib/privacy/tor";

export const runtime = "nodejs";

export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
  }

  return NextResponse.json(getTorConfigurationStatus(), {
    headers: { "Cache-Control": "no-store" }
  });
}
