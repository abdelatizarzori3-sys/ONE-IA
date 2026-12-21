# ONE AI Tor relay gateway

This isolated service runs a Tor client and a narrowly scoped HTTPS relay for ONE AI's web-search providers.

## Security
- Keep the Railway service private to the project if possible; if it needs a public HTTPS domain, protect `/relay` with a long random `TOR_GATEWAY_TOKEN`.
- Never expose the Tor SOCKS port. Only the local Node process can reach 127.0.0.1:9050.
- The relay only permits HTTPS requests to Google Generative Language and Tavily.
- Request and response bodies are relayed through the service; provider API keys are sent to their intended provider through Tor.
- The gateway is not an anonymous browser and does not relay chat, authentication, Neon, or GitHub traffic.

## Railway
Deploy this directory as the service root with its Dockerfile. Set `TOR_GATEWAY_TOKEN` as a secret environment variable. Expose port 8080 using Railway's HTTPS domain. Check `/health` before configuring Vercel.

## Vercel
Configure `TOR_ENABLED=true`, `TOR_GATEWAY_URL=https://<gateway-domain>`, and `TOR_GATEWAY_TOKEN=<same-secret>` in Preview only until tested.
