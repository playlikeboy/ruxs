# QA screenshot harness

Signed-in screenshots of every household route (`src/app/(shop)/app/**`) against a
throwaway local Postgres. Only one thing touches a real service: the single QA user
`qa-bot@ruxs.in` ("QA Parent") in the Hexclave project from `.env`. All data writes go
to the QA database, and the scripts refuse any non-local database host.

Everything generated (tokens, logs, screenshots) goes to `.qa/`, which is gitignored.

## One-time setup

```bash
# 1. QA database (any local Postgres; the default is a Docker container on :55440)
docker run -d --name ruxs-qa-pg -e POSTGRES_PASSWORD=postgres -p 55440:5432 postgres:16
export QA=postgres://postgres:postgres@localhost:55440/postgres
DATABASE_URL=$QA bun scripts/apply-sql-migrations.ts        # migrations 0000–0025
DATABASE_URL=$QA bun run db:seed
DATABASE_URL=$QA bun run db:seed:vendor-types
DATABASE_URL=$QA bun run db:seed:store
DATABASE_URL=$QA bun run db:seed:storefronts                # kids services, profiles, workshops

# 2. QA user in Hexclave (finds it or creates it once; writes .qa/user.json)
bun scripts/qa/hexclave.ts

# 3. QA data: activates store products and collections, then seeds the QA household
bun scripts/qa/seed-qa.ts            # --store-only, --user-id <id>, --dry-run
```

Set `DATABASE_URL` on the command line every time. Bun also loads `.env`, and
`.env` points at production.

## Every run

```bash
scripts/qa/dev.sh                               # next dev --webpack -p 3100 on the QA DB; reuses a running one
bun scripts/qa/screens.ts --out before          # all routes
bun scripts/qa/screens.ts --out after --only kids/shop,cart,/app
scripts/qa/dev.sh stop
```

`screens.ts` flags:

| Flag | Meaning |
| --- | --- |
| `--out <name>` | Output folder `.qa/screens/<name>/` (default: a timestamp) |
| `--only a,b` | Only routes whose pattern contains one of these. `/app` alone matches only the home route |
| `--base <url>` | Server to test (default `http://localhost:3100`) |
| `--signed-out` | Skip the session (every route shows the sign-in redirect) |

Output per route, named after the route pattern (`/app/kids/shop/p/[slug]` becomes `app__kids__shop__p__slug`):

- `<name>.png`: 390x844 viewport at 2x
- `<name>.full.png`: the full page
- `<name>.desktop.png`: 1280px wide, for `/app` and `/app/kids` only
- `manifest.json`: status, final URL, console error count and errors for each route

The script exits 1 if any route fails. A route fails on HTTP 400 or higher, a redirect to `/sign-in`, the Next error overlay, or a dynamic param it could not resolve.

## How it works

- **Session:** `hexclave.ts` mints a fresh one-day session with `user.createSession()`. `screens.ts` sets the cookies that `client-app-impl.ts` reads:
  - `hexclave-refresh-<projectId>--default`, set to `{"refresh_token","updated_at_millis"}`
  - `hexclave-access`, set to `["<refreshToken>","<accessToken>"]`

  Both values are URI-encoded. The script then opens `/app` and stops if it lands on `/sign-in`.
- **Database:** `getDb()` uses the Cloudflare `HYPERDRIVE` binding, or `DATABASE_URL` when the binding is missing. `dev.sh` points both `DATABASE_URL` and `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` at the QA DB. On hosts with old glibc, workerd cannot start, so the binding is missing and `DATABASE_URL` is used.
- **Dynamic routes:** ids and slugs come from the QA DB. The QA rows have fixed ids, `md5('ruxs-qa:<key>')::uuid`.
- **Browser storage:** an init script fills `ruxs-cart-v1` (2 items from one kitchen) and `ruxs-store-bag-v1` (2 Store products). It also dismisses the location and install prompts.
- **Browsers:** if Chromium is missing, run `bunx playwright install chromium`.
