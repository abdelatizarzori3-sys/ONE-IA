# ONE AI — Vercel Connect setup

This branch contains read-only server routes for GitHub and Vercel. Provider credentials are requested at runtime with `@vercel/connect`; they are never returned to the browser or stored in the application database.

## Create and link the connectors

In the Vercel team that owns project `one-ai`:

1. Open **Connect** and create the managed **GitHub** connector with UID `github/one-ai-github`.
2. Authorize the GitHub account or organization and restrict the installation to only the repositories ONE AI should inspect. Grant read-only repository access for this phase.
3. Create the managed **Vercel** connector with UID `vercel/one-ai-vercel`.
4. Link both connectors to project `one-ai`. Start with the **Preview** environment only; do not enable Production until Preview checks pass.
5. Complete the provider authorization prompts in Vercel. Do not paste tokens or secrets into chat, source files, or GitHub.

Vercel Connect uses the deployment's OIDC identity and issues short-lived provider tokens at runtime. Connector creation, authorization, and project linking are account-level actions and must be completed by an authorized team member. Connect token requests may be billable beyond the plan's included allowance; review the team's current Connect pricing before enabling high-volume automations.

## Read-only endpoints

- `GET /api/integrations/github/repositories` — lists repositories available to the installed GitHub App.
- `GET /api/integrations/vercel/projects` — lists Vercel projects visible to the authorized Vercel connection.

Both endpoints require the existing signed-in session, return no credentials, disable caching, and only perform GET requests. They do not create, update, delete, deploy, or publish anything.

## Verification

After the two connectors are created and linked to Preview, open the endpoints while signed in. A successful response contains `connected: true` and a repository/project list. A 503 response means the connector is not linked, not authorized, or not available to the current deployment environment.

Production, write operations, GitHub issue/PR creation, repository changes, and deployments remain disabled until separately reviewed and explicitly approved.
