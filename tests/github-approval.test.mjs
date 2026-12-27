import test from "node:test";
import assert from "node:assert/strict";
import {
  createGitHubApprovalToken,
  hashApprovedContent,
  verifyGitHubApprovalToken,
} from "../src/lib/github-approval.ts";

process.env.NEON_AUTH_COOKIE_SECRET = "test-only-neon-auth-cookie-secret-with-sufficient-length";

const proposal = {
  userId: "user-123",
  repository: "owner/repo",
  base: "main",
  branch: "one-ai/delegated-test",
  files: [{ path: "src/example.ts", sha256: hashApprovedContent("export const ok = true;") }],
};

test("creates a verifiable approval bound to the exact proposal", () => {
  const token = createGitHubApprovalToken(proposal);
  const verified = verifyGitHubApprovalToken(token);
  assert.ok(verified);
  assert.equal(verified.userId, proposal.userId);
  assert.equal(verified.repository, proposal.repository);
  assert.equal(verified.base, proposal.base);
  assert.equal(verified.branch, proposal.branch);
  assert.deepEqual(verified.files, proposal.files);
  assert.ok(verified.expiresAt > Date.now());
});

test("rejects modified or malformed approval tokens", () => {
  const token = createGitHubApprovalToken(proposal);
  const [payload, signature] = token.split(".");
  const changed = (signature[0] === "a" ? "b" : "a") + signature.slice(1);
  assert.equal(verifyGitHubApprovalToken(payload + "." + changed), null);
  assert.equal(verifyGitHubApprovalToken("not-a-token"), null);
  assert.equal(verifyGitHubApprovalToken(null), null);
});

test("hashes exact file contents deterministically", () => {
  assert.equal(hashApprovedContent("same"), hashApprovedContent("same"));
  assert.notEqual(hashApprovedContent("same"), hashApprovedContent("different"));
});
