# Vercel project setup — `apps/landing`

Production deploys run only from GitHub Actions ([`.github/workflows/deploy-landing.yml`](../../../.github/workflows/deploy-landing.yml)) on pushes to `main` (prebuilt: `vercel pull` → `vercel build --prod` → `vercel deploy --prebuilt --prod`). **Do not rely on Vercel Git auto-deploys** for production.

Related: [issue #363](https://github.com/pountzas/plix_tv/issues/363).

## Suggested project name

`plix-tv-landing` (alternate: `plix_tv-landing`)

## One-time: create / link the project

### Option A — Vercel dashboard

1. [New Project](https://vercel.com/new) → import **GitHub** repo `pountzas/plix_tv`.
2. **Root Directory:** `apps/landing` (required for the monorepo).
3. **Framework Preset:** Next.js (default build/output settings).
4. Link the repo so `vercel pull` in CI can read project settings.
5. **Git deployments:** turn off automatic deployments from Git for this project so `dev` and PR branches do not deploy. Either:
   - **Project → Settings → Git:** disable automatic deployments from the connected repository, **or**
   - Add to `apps/landing/vercel.json` (optional, keeps CLI/Actions deploys working):

     ```json
     {
       "git": {
         "deploymentEnabled": false
       }
     }
     ```

     See [Git configuration](https://vercel.com/docs/project-configuration/git-configuration).

### Option B — Vercel CLI (non-interactive)

From a machine where you are logged in (`vercel login`) or `VERCEL_TOKEN` is set:

```bash
cd apps/landing
vercel link --yes --project plix-tv-landing
# Monorepo: from repo root you can use vercel link --repo instead.
```

Do **not** commit `.vercel/` (it is gitignored). CI uses secrets, not this folder.

### Option C — Vercel MCP (T3 / Cursor)

The Vercel MCP server is registered at `https://mcp.vercel.com`. Complete OAuth in the environment where MCP tools are available, then create/link the project with **Root Directory** `apps/landing` and the settings above.

## IDs for GitHub Actions

After the project exists, collect:

| Secret | Where to find it |
| --- | --- |
| `VERCEL_ORG_ID` | Vercel **Team / account Settings → General → Team ID** (personal accounts use the user team id). Also appears in `.vercel/project.json` after `vercel link` as `orgId`. |
| `VERCEL_PROJECT_ID` | **Project → Settings → General → Project ID**. Also `projectId` in `.vercel/project.json`. |

Record them here for your own notes (do not commit real tokens):

```
VERCEL_ORG_ID=<paste after setup>
VERCEL_PROJECT_ID=<paste after setup>
```

## GitHub repository secrets

Add in **pountzas/plix_tv → Settings → Secrets and variables → Actions**:

| Secret | How to obtain |
| --- | --- |
| `VERCEL_TOKEN` | [Vercel account tokens](https://vercel.com/account/tokens) — create a token with access to the team that owns the project. **Never commit or paste this value into the repo.** |
| `VERCEL_ORG_ID` | See table above. |
| `VERCEL_PROJECT_ID` | See table above. |

The deploy workflow fails fast with named errors if any of these are missing.

## First production deploy

**Deferred until secrets exist and this branch is on `main`.** After merge:

1. Add the three secrets.
2. Run **Actions → Deploy landing → Run workflow** (`workflow_dispatch`), or push a change under `apps/landing/**` to `main`.

Expect a URL like `https://plix-tv-landing.vercel.app` (exact hostname depends on the project name and team).

Optionally set that URL as the GitHub repo **homepage**.

## Agent / automation note

Automated linking via Vercel MCP did not complete in the delegated run: the `vercel` MCP namespace was not available for tool calls in the local SDK harness (`mcp_auth` is not supported there), and the Vercel CLI reported `login_required` without `VERCEL_TOKEN`. Complete Option A, B, or C above manually, then fill in the IDs locally.

**Production deploy was intentionally not run** as part of issue #363 automation.