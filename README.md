# ONE AI

**Your world, in one assistant.**

ONE AI is a multilingual AI workspace built with Next.js, Neon Managed Auth, and Neon Postgres.

## Development branch

All work in this milestone is isolated on `rebuild/one-ai-v1`. Production aliases are not changed automatically.

## Implemented in this branch

- Responsive dark workspace UI with English / Arabic direction toggle.
- Email/password sign-up and sign-in using Neon Managed Auth.
- Account page with session check and sign-out.
- Authenticated chat API with bounded input validation and safe provider error handling.
- User-owned conversation history with loading, search, rename, and deletion.
- Personal AI agent CRUD: create, edit, delete, list, and select an agent for a chat.
- Text-file attachments in the chat composer (TXT, MD, CSV, JSON, XML, LOG; 10 KB file limit; content is included in the submitted message).
- Postgres ownership checks on conversations and agents.
- Neon database indexes for user-scoped conversation and agent lists.
- Next.js 16.5.3 security patch line.

## Environment variables

Configured in Vercel for Preview and Production:

- `DATABASE_URL`
- `NEON_AUTH_BASE_URL`
- `NEON_AUTH_COOKIE_SECRET`
- `GROQ_API_KEY` (required for chat responses)
- `GEMINI_API_KEY` (primary provider for live web search and deep research)\n- `TAVILY_API_KEY` (optional fallback for deep research when Gemini is unavailable or over quota)

GitHub execution uses the Vercel Connect provider `github/one-ai-github`. Its GitHub App installation must be granted repository Contents (read/write) and Pull requests (read/write) permissions for each target repository.

Never commit secret values to this repository.

## Current limitations / not yet verified

- A real sign-up / sign-in / sign-out browser session test is still required.
- Chat responses depend on a valid Groq API key; the current configured key is invalid.
- Web search and multi-stage deep research pages are implemented at `/search` and `/research`. Live web search at `/search` still uses `GEMINI_API_KEY`; deep research at `/research` can fall back to `TAVILY_API_KEY` when Gemini fails.
- A unified web and execution workspace is available at `/execution`, with GitHub repository listing, branch creation, file commits, and Pull Request creation for repositories accessible to the installed GitHub App.
- Creating brand-new GitHub repositories requires a separate user-authorized OAuth flow; it is not enabled by the current installation-token connector.
- Deep research covers indexed/public web sources. Private databases and login-protected content require explicit provider connections and user authorization; no access-control bypass is provided.
- Binary/PDF/Office/image uploads, billing, subscription management, and admin console are not implemented yet.
- Personal agent management is implemented; agent execution depends on the chat provider being available.
- No Android application/package is included in this repository.

## Database

The Neon `oneai` database contains `conversations`, `messages`, and `agents`. Each conversation and agent is queried with the authenticated user's ID; no public history endpoint is intended.

## Local development

```bash
npm install
npm run dev
```

Required local environment values must be configured in `.env.local`. Do not commit that file.
