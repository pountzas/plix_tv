# Plix TV landing page

Next.js App Router site for [Plix TV](https://github.com/pountzas/plix_tv): product overview and download links for Windows desktop, Android phone, and Android TV.

## Local development

Requirements: Node.js 22 (matches CI).

```bash
cd apps/landing
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve production build |
| `npm run lint` | ESLint (`@pountzas/eslint-config/next-app`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest unit and component tests |

Release metadata is fetched on the server from the GitHub API (`get-downloads.ts`) with hourly revalidation. No client-side GitHub calls.

## Vercel

Create a Vercel project for this repo with:

- **Root Directory:** `apps/landing`
- **Framework Preset:** Next.js (default build/output settings)

Disable Vercel Git auto-deploys for branches other than `main`, or limit deploys to `main`. Production deploys run from GitHub Actions (`deploy-landing.yml`) using the prebuilt flow (`vercel pull`, `vercel build --prod`, `vercel deploy --prebuilt --prod`).

### GitHub secrets (names only)

Add these repository secrets before the workflow can deploy:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

### First production deploy

Nikos creates the Vercel project, adds the secrets above, and runs the first production deploy manually (or via `workflow_dispatch` on `main`). Agents do not create the Vercel project or store secret values.