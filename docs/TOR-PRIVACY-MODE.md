# ONE AI Tor Privacy Mode

## Scope

Tor mode is an optional server-side egress route for external provider requests made by Live Web Search and Deep Research. Vercel calls a dedicated authenticated HTTPS relay; the relay runs a Tor client and sends approved provider requests through its local SOCKS5 connection.

It does not route the main chat API, browser traffic, authentication, Neon, GitHub, or all Vercel traffic through Tor. It does not provide a Tor Browser or general-purpose .onion browsing.

## Gateway

The isolated service lives in `tor-gateway/`. It should be deployed as its own Railway service with that directory as the root. It runs Tor and a small authenticated relay API. The Tor SOCKS listener binds only to 127.0.0.1 and is never exposed publicly. The relay allowlists only `generativelanguage.googleapis.com` and `api.tavily.com`.

Set `TOR_GATEWAY_TOKEN` as a long random secret on the gateway service. Expose only its HTTPS service domain. Do not expose port 9050 or the relay without authentication.

## Vercel Preview settings

- `TOR_ENABLED=true`
- `TOR_GATEWAY_URL=https://<gateway-domain>`
- `TOR_GATEWAY_TOKEN=<same-random-secret>`

Store secrets only in the respective platform environment-variable managers. Start with Preview; do not enable Production before testing.

## Behavior

- When `TOR_ENABLED` is not exactly `true`, existing provider calls use the current direct path.
- When enabled, Gemini and Tavily requests in `/api/search` and `/api/research` go through the authenticated gateway.
- If the gateway is missing or fails, the request fails closed; it is not silently sent directly.
- `GET /api/privacy/tor/status` reports configuration only, not a verified Tor circuit.

## Privacy limitations

Tor does not make an account anonymous and does not protect every part of ONE AI. The gateway operator can observe request metadata. Provider API credentials are relayed to their intended providers over HTTPS through Tor. Providers may rate-limit or block Tor exit nodes. Do not route login credentials, session cookies, or unrelated application traffic through this feature.
