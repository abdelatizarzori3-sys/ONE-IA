# ONE AI

**Your world, in one assistant.**

ONE AI is a web-based AI assistant project intended to bring chat, research, writing, planning, and project workflows into one workspace.

## Current deployment

- Production project: `one-ai` on Vercel
- Production URL: https://one-ai-seven.vercel.app
- Framework: Next.js 15
- UI runtime: React 19
- Database service: Neon Postgres
- AI provider integration: Vercel AI Gateway

## Repository status

This repository is the designated source-control home for ONE AI.

The production deployment's source tree has been identified. The source-file retrieval endpoint returned incomplete content for several larger files during recovery, so the application source has **not** been imported yet. No reconstructed or placeholder application code is being presented as the original source.

## Recovery and integration principles

1. Preserve existing application behavior.
2. Recover and verify complete source files before importing them.
3. Keep production deployment and database unchanged during source recovery.
4. Validate the project with a clean dependency install and production build before connecting automatic deployments.
5. Never commit API keys, database URLs, tokens, or other secrets.

## Configuration

Set credentials only in the deployment platform's encrypted environment-variable settings. Do not commit secret values to this repository.

Expected integration variable names currently identified:

- `AI_GATEWAY_API_KEY`
- `DATABASE_URL`

Additional variables should be documented only after confirming their use in the recovered source.

## Next milestone

Complete source recovery from the existing Vercel deployment, verify the files, import the application, run build checks, then connect this repository to the existing Vercel project without creating a replacement project.
