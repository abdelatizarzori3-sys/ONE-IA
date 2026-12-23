import { isIP } from "node:net";

/**
 * Normalize a user-supplied public HTTPS site URL to its origin.
 * Returns null for malformed, credential-bearing, local, or IP-literal URLs.
 */
export function normalizePublicHttpsOrigin(raw: string): string | null {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 2048) return null;

  let parsed: URL;
  try {
    const value = raw.trim();
    parsed = new URL(value.includes("://") ? value : `https://${value}`);
  } catch {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  const ipHost = hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname;

  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    isIP(ipHost) !== 0
  ) {
    return null;
  }

  return parsed.origin;
}

/** Detect the expected not-yet-provisioned table without running DDL. */
export function isMissingAuthorizedSitesTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; message?: unknown };
  return candidate.code === "42P01" ||
    (typeof candidate.message === "string" &&
      candidate.message.includes('relation "authorized_sites" does not exist'));
}
