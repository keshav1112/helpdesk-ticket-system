# CLAUDE.md

AI-powered helpdesk: support emails become tickets, which are classified, summarized and answered with help from the Claude API. See `project-scope.md` (features, statuses, categories, roles), `tech-stack.md`, and `implementation-plan.md` (phased checklist; tick items off as they're completed).

## Documentation lookup (Context7)

Always use the Context7 MCP tools (`resolve-library-id` → `query-docs`) to fetch current documentation before writing or changing code that uses a library, framework, SDK, or CLI — e.g. Express 5, React 19, Vite 8, React Router, Tailwind CSS, Prisma, Bun, the Anthropic SDK, SendGrid/Mailgun. Do this even for well-known libraries; versions here are recent and APIs may differ from training data. Prefer Context7 over web search for library docs.

## Repo layout

Bun workspaces monorepo:

- `client/` — React 19 + TypeScript, Shadcn/ui, Vite 8, linted with oxlint. Dev server proxies `/api` → `http://localhost:3000`.
- `server/` — Express 5 + TypeScript, run directly by Bun (`server/src/index.ts`). Listens on `PORT` (default 3000). All routes live under `/api`.

## Commands

Run from the repo root:

- `bun install` — install all workspace deps
- `bun run dev` — run client and server together (`dev:client` / `dev:server` for one)
- `bun run build` — build both
- `bun run typecheck` — typecheck both

Add a dependency to a single workspace with `bun add <pkg>` inside `client/` or `server/` (and `bun add -d @types/<pkg>` when the package ships no types).

Lint the client: `cd client && bun run lint`.

E2E (Playwright, `e2e/` workspace; no tests written yet, put them in `e2e/tests/`):

- `bun run test:e2e` / `bun run test:e2e:ui` — run the suite. Starts its own API (port 3100) and client (port 5174) against a separate database, `claude-helpdesk-test`.
- `bun run test:db:reset` — drop/recreate/migrate/seed the test database without running tests. Global setup does this on every run, so never point `e2e/.env.test` at a real database (the name must end in `-test`).
- `e2e/` is test-only: production Docker images must not install or copy it (use `bun install --production --filter server` or copy only the server/client manifests, and add `e2e` to `.dockerignore`).
- Config lives in `e2e/.env.test` (gitignored; copy from `e2e/.env.test.example`). The login rate limit is off when `NODE_ENV=test`.

Database (run inside `server/`):

- `bun run db:migrate` — create/apply a migration after editing `prisma/schema.prisma`
- `bun run db:generate` — regenerate the Prisma client (also runs on `bun install`)
- `bun run db:studio` — browse data in Prisma Studio

## Database

- PostgreSQL 19 (local install at `/Library/PostgreSQL/19`, port 5432), database `claude-helpdesk`.
- Prisma 7 with the `prisma-client` generator → `server/src/generated/prisma` (gitignored; never edit). Connection config lives in `server/prisma.config.ts`; `DATABASE_URL` comes from `server/.env`.
- Import the shared client from `server/src/lib/db.ts` (uses the `@prisma/adapter-pg` driver adapter); don't create new `PrismaClient` instances.
- Keep `prisma` and `@prisma/client` on the same version. npm's `latest` tag for `prisma` currently points to an 8.0 RC, so pin explicitly (`bun add -d prisma@<client version>`).

## Conventions

- TypeScript everywhere; keep `bun run typecheck` clean.
- Use Bun as the package manager and runtime (not npm/yarn/node).
- Secrets (DB URL, Anthropic API key, email provider keys) go in `.env`, which is gitignored. Never commit them.
- Auth: Better Auth (email/password, Prisma-backed sessions) is configured in `server/src/lib/auth.ts` and mounted at `/api/auth/*`.
  - Sign-up is disabled (`disableSignUp: true`); users are created only by `bun run db:seed` in `server/` (`prisma/seed.ts`), which upserts an admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `server/.env`.
  - Roles: `user.role` is `admin` or `agent` (default `agent`, `input: false` so clients can't set it).
  - `TRUSTED_ORIGIN` must be set in `server/.env` (the server throws on startup without it).
  - Server: protect routes with `requireAuth` (`server/src/middleware/requireAuth.ts`); it responds 401 `{ error: "Unauthorized" }` and sets `res.locals.user` / `res.locals.session`. Example: `GET /api/me`.
  - Client: `client/src/lib/auth-client.ts` exports `signIn`, `signOut`, `useSession` (same-origin; Vite proxies `/api`). `ProtectedRoute` wraps authenticated routes and redirects to `/login`; `LoginPage` (react-hook-form + zod) redirects signed-in users to `/`.
- Client styling: Tailwind with semantic theme tokens defined in `client/src/index.css` (light/dark via `.dark` on `<html>`, managed by `client/src/lib/theme.tsx` / `theme-context.ts`). Use `bg-background`, `text-foreground`, `border-border`, etc.; never raw palette colors like `bg-neutral-900`, so both themes work automatically.
- UI components: shadcn/ui (`base-nova` style, neutral theme; config in `client/components.json`, components in `client/src/components/ui/`, `@/` alias → `client/src/`). Add components from `client/` with `bunx --bun shadcn@latest add <name>`; prefer them over hand-rolled markup. Use shadcn tokens (`text-muted-foreground`, `bg-card`, `text-destructive`, `border-input`). Note `--muted` is a background color, so never use `text-muted`. Don't hand-edit generated files in `components/ui/` unless customizing on purpose.
- Planned stack not yet installed: Anthropic SDK, SendGrid or Mailgun, Docker.
