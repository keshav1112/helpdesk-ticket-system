# CLAUDE.md

AI-powered helpdesk: support emails become tickets, which are classified, summarized and answered with help from the Claude API. See `project-scope.md` (features, statuses, categories, roles), `tech-stack.md`, and `implementation-plan.md` (phased checklist; tick items off as they're completed).

## Documentation lookup (Context7)

Always use the Context7 MCP tools (`resolve-library-id` → `query-docs`) to fetch current documentation before writing or changing code that uses a library, framework, SDK, or CLI — e.g. Express 5, React 19, Vite 8, React Router, Tailwind CSS, Prisma, Bun, the Anthropic SDK, SendGrid/Mailgun. Do this even for well-known libraries; versions here are recent and APIs may differ from training data. Prefer Context7 over web search for library docs.

## Repo layout

Bun workspaces monorepo:

- `client/` — React 19 + TypeScript, Vite 8, linted with oxlint. Dev server proxies `/api` → `http://localhost:3000`.
- `server/` — Express 5 + TypeScript, run directly by Bun (`server/src/index.ts`). Listens on `PORT` (default 3000). All routes live under `/api`.

## Commands

Run from the repo root:

- `bun install` — install all workspace deps
- `bun run dev` — run client and server together (`dev:client` / `dev:server` for one)
- `bun run build` — build both
- `bun run typecheck` — typecheck both

Add a dependency to a single workspace with `bun add <pkg>` inside `client/` or `server/` (and `bun add -d @types/<pkg>` when the package ships no types).

Lint the client: `cd client && bun run lint`.

Database (run inside `server/`):

- `bun run db:migrate` — create/apply a migration after editing `prisma/schema.prisma`
- `bun run db:generate` — regenerate the Prisma client (also runs on `bun install`)
- `bun run db:studio` — browse data in Prisma Studio

## Database

- PostgreSQL 19 (local install at `/Library/PostgreSQL/19`, port 5432), database `claude-helpdesk`.
- Prisma 7 with the `prisma-client` generator → `server/src/generated/prisma` (gitignored; never edit). Connection config lives in `server/prisma.config.ts`; `DATABASE_URL` comes from `server/.env`.
- Import the shared client from `server/src/lib/prisma.ts` (uses the `@prisma/adapter-pg` driver adapter); don't create new `PrismaClient` instances.
- Keep `prisma` and `@prisma/client` on the same version. npm's `latest` tag for `prisma` currently points to an 8.0 RC, so pin explicitly (`bun add -d prisma@<client version>`).

## Conventions

- TypeScript everywhere; keep `bun run typecheck` clean.
- Use Bun as the package manager and runtime (not npm/yarn/node).
- Secrets (DB URL, Anthropic API key, email provider keys) go in `.env`, which is gitignored. Never commit them.
- Auth: Better Auth (email/password, Prisma-backed sessions) is set up in `server/src/lib/auth.ts`, mounted at `/api/auth/*`; use `requireAuth` middleware for protected routes.
- Client styling: Tailwind with semantic theme tokens defined in `client/src/index.css` (light/dark via `.dark` on `<html>`, managed by `client/src/lib/theme.tsx` / `theme-context.ts`). Use `bg-background`, `text-foreground`, `border-border`, etc.; never raw palette colors like `bg-neutral-900`, so both themes work automatically.
- Planned stack not yet installed: Tailwind CSS, React Router, Anthropic SDK, SendGrid or Mailgun, Docker.
