const ALLOWED_HOSTS = new Set(["api.tavily.com", "generativelanguage.googleapis.com"]);

export function isTorEnabled(): boolean {
  return process.env.TOR_ENABLED === "true";
}

export function getTorConfigurationStatus() {
  const enabled = isTorEnabled();
  const configured = Boolean(process.env.TOR_GATEWAY_URL && process.env.TOR_GATEWAY_TOKEN);
  return {
    enabled,
    configured,
    ready: enabled && configured,
    connectionVerified: false,
    message: !enabled
      ? "Tor mode is disabled."
      : !configured
        ? "Tor mode is enabled but gateway URL/token is missing."
        : "Tor gateway credentials are configured; a live Tor circuit has not yet been verified."
  };
}

function encodeBody(body: BodyInit | null | undefined): string | undefined {
  if (body == null) return undefined;
  if (typeof body === "string") return Buffer.from(body, "utf8").toString("base64");
  if (body instanceof URLSearchParams) return Buffer.from(body.toString(), "utf8").toString("base64");
  if (body instanceof ArrayBuffer) return Buffer.from(body).toString("base64");
  if (ArrayBuffer.isView(body)) return Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString("base64");
  throw new Error("Tor gateway supports string and binary request bodies only");
}

/**
 * Relays approved provider API requests through the authenticated Tor gateway.
 * When Tor is enabled, missing configuration or gateway failure is fail-closed:
 * the request is never retried directly.
 */
export async function fetchExternal(
  input: string | URL,
  init?: RequestInit
): Promise<Response> {
  if (!isTorEnabled()) return fetch(input, init);

  const target = new URL(input.toString());
  if (target.protocol !== "https:" || !ALLOWED_HOSTS.has(target.hostname)) {
    throw new Error("Tor mode only permits approved HTTPS search-provider endpoints");
  }

  const gatewayUrl = process.env.TOR_GATEWAY_URL;
  const gatewayToken = process.env.TOR_GATEWAY_TOKEN;
  if (!gatewayUrl || !gatewayToken) {
    throw new Error("Tor gateway is enabled but not configured");
  }

  const gateway = new URL("/relay", gatewayUrl);
  if (gateway.protocol !== "https:") {
    throw new Error("TOR_GATEWAY_URL must use HTTPS");
  }

  const headers: Record<string, string> = {};
  new Headers(init?.headers).forEach((value, key) => {
    if (["content-type", "authorization", "x-goog-api-key"].includes(key.toLowerCase())) {
      headers[key.toLowerCase()] = value;
    }
  });

  const relayResponse = await fetch(gateway, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${gatewayToken}`
    },
    body: JSON.stringify({
      url: target.toString(),
      method: init?.method || "GET",
      headers,
      body: encodeBody(init?.body)
    }),
    cache: "no-store"
  });

  const payload = await relayResponse.json() as {
    status?: number;
    headers?: Record<string, string>;
    body?: string;
    error?: string;
    message?: string;
  };

  if (!relayResponse.ok || typeof payload.body !== "string" || typeof payload.status !== "number") {
    throw new Error(payload.message || payload.error || `Tor gateway failed with HTTP ${relayResponse.status}`);
  }

  return new Response(Buffer.from(payload.body, "base64"), {
    status: payload.status,
    headers: payload.headers || {}
  });
}
