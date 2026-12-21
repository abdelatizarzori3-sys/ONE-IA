import { fetch as undiciFetch, ProxyAgent } from "undici";

let torAgent: ProxyAgent | undefined;

function getTorAgent(): ProxyAgent {
  if (torAgent) return torAgent;

  const rawProxyUrl = process.env.TOR_HTTP_PROXY_URL;
  if (!rawProxyUrl) throw new Error("TOR_HTTP_PROXY_URL is not configured");

  let proxyUrl: URL;
  try {
    proxyUrl = new URL(rawProxyUrl);
  } catch {
    throw new Error("TOR_HTTP_PROXY_URL must be a valid HTTPS proxy URL");
  }

  // Require TLS to the remote proxy. Credentials stay server-side in Vercel env vars.
  if (proxyUrl.protocol !== "https:" || !proxyUrl.hostname || proxyUrl.hostname === "localhost" ||
      proxyUrl.hostname.endsWith(".localhost") || proxyUrl.hostname === "127.0.0.1" ||
      proxyUrl.hostname === "::1") {
    throw new Error("TOR_HTTP_PROXY_URL must use a remote HTTPS proxy endpoint");
  }

  torAgent = new ProxyAgent(proxyUrl.toString());
  return torAgent;
}

export function isTorEnabled(): boolean {
  return process.env.TOR_ENABLED === "true";
}

export function getTorConfigurationStatus() {
  const enabled = isTorEnabled();
  const configured = Boolean(process.env.TOR_HTTP_PROXY_URL);
  return {
    enabled,
    configured,
    ready: enabled && configured,
    connectionVerified: false,
    message: !enabled
      ? "Tor mode is disabled."
      : !configured
        ? "Tor mode is enabled but TOR_HTTP_PROXY_URL is missing."
        : "Tor proxy is configured; a live connection has not yet been verified."
  };
}

/**
 * Sends provider API traffic through a configured HTTPS CONNECT gateway that
 * forwards connections into Tor. When Tor mode is enabled, failures are
 * surfaced instead of silently falling back to a direct connection.
 */
export async function fetchExternal(
  input: string | URL,
  init?: RequestInit
): Promise<Response> {
  if (!isTorEnabled()) return fetch(input, init);

  const target = new URL(input.toString());
  if (target.protocol !== "https:") {
    throw new Error("Tor mode only permits HTTPS provider requests");
  }

  const response = await undiciFetch(target, {
    ...init,
    dispatcher: getTorAgent()
  } as Parameters<typeof undiciFetch>[1]);

  return response as unknown as Response;
}
