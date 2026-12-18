# Vercel and Neon Demo Deployment

The hosted demo at https://clearcents.vercel.app runs on a serverless stack that is separate from the AWS deployment:

| Piece | Technology | Location |
|---|---|---|
| Web client | React + Vite, served as a static site | `frontend/` (built to `frontend/dist`) |
| API | TypeScript Vercel Function exposing the same `/api/v1/...` REST contract | `api/` |
| Database | Neon Postgres | `scripts/` holds migration and seed scripts |
| Routing | `/api/*` goes to the function, everything else to `index.html` | `vercel.json` |

The Spring Boot services in `services/` are **not** part of this deployment. They are deployed to AWS, see [AWS deployment](aws-deployment.md).

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Pooled Neon connection string used by the function |
| `DATABASE_URL_UNPOOLED` | Direct connection used by the migration and seed scripts (they fall back to `DATABASE_URL`) |
| `JWT_SECRET` | Token signing secret, at least 16 characters. Set it in production; if missing, the function falls back to a value derived from `DATABASE_URL` |

Pull them locally with `vercel env pull .env.local`. Never commit `.env.local`.

## Database scripts

```bash
npm run db:migrate   # create or update the schema
npm run db:seed      # create the demo user and sample data (safe to re-run)
```

The seed script (re)creates the `demo` user with five accounts, six months of transactions, ten budgets, three alerts, and two CSV imports. Credentials default to `demo` / `ClearCents#2026` and can be overridden with `CLEARCENTS_DEMO_USERNAME`, `CLEARCENTS_DEMO_EMAIL`, and `CLEARCENTS_DEMO_PASSWORD`.

> Local runs read the same database as production when `.env.local` points at it. Seeding resets the demo user's data.

## CI/CD

`.github/workflows/deploy-frontend.yml` runs on every push and pull request:

1. **Verify**: type-check the API, lint the frontend, and build it.
2. **Deploy to Vercel**: `vercel pull`, `vercel build`, and `vercel deploy --prebuilt`. Pushes to `main` deploy to production; pull requests from this repository get a preview URL. The URL is written to the run summary.

One-time setup:

1. Create a token at https://vercel.com/account/tokens, scoped to the team that owns the project.
2. Add it to the repository as the `VERCEL_TOKEN` Actions secret (`gh secret set VERCEL_TOKEN`).

The Vercel organization and project IDs are set at the top of the workflow. If the Vercel project is also connected to the Git repository in the Vercel dashboard, you will get duplicate deployments, so use one or the other.

The workflow also contains an optional S3 and CloudFront deployment job that only runs when the AWS repository variables are configured.

## Running the client against the demo API

```properties
# frontend/.env.local
VITE_API_PROXY_TARGET=https://clearcents.vercel.app
```

Then run `npm run dev` inside `frontend/` and sign in with the demo account.

## Behavior specific to the demo API

- The username is changeable from the profile page; the email address is read-only.
- Access tokens carry the numeric user ID, so renaming does not invalidate a session. (The Spring Boot API identifies users by username in its tokens and currently only supports email changes on `/users/me`.)
