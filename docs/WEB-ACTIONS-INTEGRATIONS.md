# ONE AI — Web Actions and Integrations

## Goal
Add an isolated integration layer so ONE AI can carry out user-authorized work in GitHub, Vercel, Railway, and Render, then report verifiable outcomes.

## Scope
- GitHub: inspect repositories, create branches, propose changes, open pull requests, and read CI results.
- Vercel: inspect projects and deployments, trigger only explicitly approved deploys, and verify deployment URLs.
- Railway and Render: inspect services, deployment history, and logs; perform mutations only after explicit approval.
- Job receipts: record provider, requested action, target, approval, status, timestamps, and result URL. Never store secret values in logs.

## Security requirements
1. Use per-user OAuth where supported. Store refresh/access tokens encrypted on the server; never expose tokens to browser code, model prompts, logs, or Git.
2. Request least-privilege scopes and provide disconnect/revoke controls.
3. Require explicit confirmation for writes, deploys, deletes, billing-impacting actions, and production changes.
4. Validate ownership and authorization server-side on every request; do not trust client-supplied provider IDs.
5. Add rate limits, CSRF/state validation for OAuth, audit events, and safe error redaction.
6. Keep provider adapters isolated from the chat route. The chat engine must not be modified as part of this integration milestone.

## Proposed implementation phases
- Phase 1 — Integration center UI (added at /integrations): explanatory status only; no provider accounts are connected.
- Phase 2 — OAuth and encrypted credential storage: requires provider app credentials and an approved storage design. Do not reuse ChatGPT's own connected accounts.
- Phase 3 — Read-only provider adapters and connection health checks.
- Phase 4 — Approval-gated write actions, initially on a test repository/project.
- Phase 5 — End-to-end tests, CI verification, deployment verification, and only then a separately approved production rollout.

## Explicitly out of scope
- Changes to `src/app/api/chat/route.ts`, chat response behavior, auth implementation, database schema, production aliases, or the backup branch.
- Any secret values committed to this repository.
- Automatic production deployment without a per-action approval.

## Current state
The integration center is informational. GitHub, Vercel, Railway, and Render are not yet connected from within ONE AI. OAuth credentials, encrypted token persistence, provider adapters, and action execution remain future phases.
