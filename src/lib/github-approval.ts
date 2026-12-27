import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type GitHubApprovalFile = { path: string; sha256: string };
export type GitHubApproval = {
  userId: string;
  repository: string;
  base: string;
  branch: string;
  files: GitHubApprovalFile[];
  expiresAt: number;
};

function signingKey() {
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!secret || secret.length < 32) throw new Error("GitHub approval signing is unavailable.");
  return createHmac("sha256", secret).update("ONE_AI_GITHUB_APPROVAL_V1").digest();
}

function signature(encodedPayload: string) {
  return createHmac("sha256", signingKey()).update(encodedPayload).digest();
}

export function hashApprovedContent(content: string) {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

export function createGitHubApprovalToken(input: Omit<GitHubApproval, "expiresAt">) {
  const payload: GitHubApproval = { ...input, expiresAt: Date.now() + 10 * 60 * 1000 };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return encoded + "." + signature(encoded).toString("base64url");
}

export function verifyGitHubApprovalToken(token: unknown): GitHubApproval | null {
  if (typeof token !== "string" || token.length > 12000) return null;
  const [encoded, supplied, extra] = token.split(".");
  if (!encoded || !supplied || extra) return null;
  try {
    const expected = signature(encoded);
    const actual = Buffer.from(supplied, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const value = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as GitHubApproval;
    if (!value || typeof value.userId !== "string" || typeof value.repository !== "string" ||
      typeof value.base !== "string" || typeof value.branch !== "string" ||
      !Array.isArray(value.files) || value.files.length < 1 || value.files.length > 5 ||
      !Number.isFinite(value.expiresAt) || value.expiresAt <= Date.now()) return null;
    if (value.files.some(file => !file || typeof file.path !== "string" || typeof file.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(file.sha256))) return null;
    return value;
  } catch {
    return null;
  }
}
