# ONE AI — Web and execution workspace

## Routes

- `/execution`: unified workspace and GitHub execution controls.
- `/search`: grounded live web search.
- `/research`: three parallel research angles followed by a synthesized report.
- `/integrations`: connected-provider overview.

## Required provider configuration

### Web search and deep research

Set `GEMINI_API_KEY` in Vercel for Preview first. Optional model override: `WEB_SEARCH_MODEL` (default: `gemini-3.5-flash-lite`). For deep-research resilience, optionally set `TAVILY_API_KEY` as a separate fallback credential. Keep both credentials server-side in Vercel; never commit them.

The routes require a signed-in user. `/search` continues to use Google Gemini with Google Search grounding. `/research` first runs its three Gemini research stages and synthesis; if Gemini is unavailable, rate-limited, or over quota, it runs three independent Tavily searches and returns a clearly labeled fallback report with source links. The Tavily fallback uses Tavily's generated answers and search-result snippets; it is not identical to Google Search grounding and may have different coverage. Research is not a crawler of every private or unindexed database.

### GitHub actions

The server uses Vercel Connect provider id `github/one-ai-github`; provider credentials remain server-side. Install/configure the GitHub App for the account and select the repositories ONE AI should access. Grant only the permissions needed:
- Metadata: read
- Contents: read and write
- Pull requests: read and write

The current installation-token flow supports listing installed repositories, creating a branch, creating/updating a file on a branch, and opening a Pull Request. It does not create brand-new repositories because that requires a separate user-authorized OAuth flow with repository-creation permission. Never place GitHub tokens in browser code or chat.

## Execution safeguards

- Every GitHub write action requires a user click and a confirmation prompt.
- Files are written to the selected working branch.
- Pull Requests are opened for review; ONE AI does not merge them automatically.
- The chat endpoint, authentication implementation, and database schema are not modified by these additions.
- Access to private resources requires an explicit connection and authorization. No login or paywall bypass is implemented.
