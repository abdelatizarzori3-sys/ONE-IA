# ONE AI Tor Privacy Mode

## Scope

Tor mode is an optional server-side egress route for the external provider requests made by the Live Web Search and Deep Research APIs. It does not route the main chat API, browser traffic, authentication, Neon, GitHub, or all Vercel traffic through Tor. It does not currently implement a Tor Browser, a general-purpose browser proxy, or direct `.onion` browsing.

## Deployment requirements

Vercel serverless functions do not run a persistent local Tor daemon as part of this feature. Configure a trusted, private HTTPS forward-proxy gateway that accepts HTTP CONNECT and forwards the tunnel through a Tor client/network. The Tor Project documents HTTP CONNECT support for Tor proxies and recommends that proxy ports not be exposed publicly.

Set these Vercel environment variables on Preview first:

- `TOR_ENABLED=true`
- `TOR_HTTP_PROXY_URL=https://<private-proxy-host>:<port>`

If the gateway requires authentication, include credentials in the URL and store the complete value only in Vercel Environment Variables. Never commit it, expose it to client-side code, or paste it into chat. Use a provider you trust and restrict the gateway to the Vercel project where possible.

The proxy URL must use HTTPS. When Tor mode is enabled, provider API requests require HTTPS and are sent through the proxy. If the proxy is missing or unavailable, requests fail closed; the application does not silently send those requests directly.

## Behavior

- With `TOR_ENABLED` unset or not equal to `true`, existing direct provider behavior remains unchanged.
- With Tor enabled, Gemini and Tavily requests in `/api/search` and `/api/research` use the configured proxy.
- The response includes `privacy.tor` so the UI can indicate whether Tor routing was requested.
- `GET /api/privacy/tor/status` (authenticated) reports configuration state only. It does not claim that a live Tor circuit has been verified.

## Important privacy limitations

Tor does not make an account anonymous and does not protect every part of ONE AI. The proxy operator can observe connection metadata and destination hostnames. HTTPS protects request contents between ONE AI and the provider, but the provider still receives the request and API key as the intended endpoint. Some AI/search providers may reject Tor exit-node traffic, rate-limit it, or require additional verification. Do not route login credentials, session cookies, or unrelated application traffic through this feature.

Test only on a Preview deployment with a trusted gateway before enabling it elsewhere.
