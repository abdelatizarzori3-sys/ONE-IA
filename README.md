# ONE AI

**Your world, in one assistant.**

ONE AI is a web-based AI assistant workspace for chat, research, writing, planning, and project workflows.

## Rebuild branch

The `rebuild/one-ai-v1` branch contains a clean-room reconstruction based on the verified live interface and available deployment behavior. It is a new implementation, not a claim that the original truncated source was recovered byte-for-byte.

Included in this milestone:
- Responsive dark workspace UI based on the live ONE AI design.
- English and Arabic interface toggle with RTL layout.
- Interactive chat interface.
- Server-side chat API routed through Vercel AI Gateway using `moonshotai/kimi-k2.5`.
- Basic request validation, timeout handling, and safe error responses.

Not yet implemented or verified:
- Persistent conversation/message storage in Neon.
- Authentication and user accounts.
- Working web search, file attachments, app integrations, AI agents, billing, and admin console.
- Android application/package.

These features are not represented as complete until implemented and tested.

## Existing production

- Vercel project: `one-ai`
- Production URL: https://one-ai-seven.vercel.app
- Framework: Next.js 15 / React 19
- Database: Neon Postgres
- AI integration: Vercel AI Gateway

The production deployment and database have not been changed by this rebuild. The current branch is being validated through a separate preview deployment before any production promotion.

## Environment variables

Configure secrets only in encrypted platform settings. Never commit values.

- `AI_GATEWAY_API_KEY` — required for chat responses.
- `DATABASE_URL` — reserved for the Neon persistence milestone; not yet used by this initial reconstruction.

## Validation and release policy

1. Run a clean dependency install and production build.
2. Verify the preview UI and chat API.
3. Implement and test persistence and the remaining capabilities.
4. Promote to production only after preview validation and a reviewed release decision.
5. Keep credentials, database URLs, and tokens out of Git.
