# CLAUDE.md

AI-powered helpdesk: support emails become tickets, which are classified, summarized and answered with help from the Claude API. See `project-scope.md` (features, statuses, categories, roles), `tech-stack.md`, and `implementation-plan.md` (phased checklist; tick items off as they're completed).

## Documentation lookup (Context7)

Always use the Context7 MCP tools (`resolve-library-id` → `query-docs`) to fetch current documentation before writing or changing code that uses a library, framework, SDK, or CLI — e.g. Express 5, React 19, Vite 8, React Router, Tailwind CSS, Prisma, Bun, the Anthropic SDK, SendGrid/Mailgun. Do this even for well-known libraries; versions here are recent and APIs may differ from training data. Prefer Context7 over web search for library docs.

## Repo layout

Bun workspaces monorepo:

- `client/` — React 19 + TypeScript, Shadcn/ui, Vite 8, linted with oxlint. Dev server proxies `/api` → `http://localhost:3000`.
- `core/` — shared code used by both client and server: zod schemas + inferred types and the `Role` enum in `core/schemas/users.ts`, ticket schemas (`inboundEmailSchema`) in `core/schemas/tickets.ts`, and the ticket enums (`TicketStatus`, `TicketCategory`) in `core/constants/tickets.ts`. Everything is re-exported from `core/index.ts` (the package entry); add new files there. Consumed as TypeScript source via `"core": "workspace:*"` (no build step); import with `import { ... } from "core"`.
- `server/` — Express 5 + TypeScript, run directly by Bun (`server/src/index.ts`). Listens on `PORT` (default 3000). All routes live under `/api`.

## Commands

Run from the repo root:

- `bun install` — install all workspace deps
- `bun run dev` — run client and server together (`dev:client` / `dev:server` for one)
- `bun run build` — build both
- `bun run typecheck` — typecheck both

Add a dependency to a single workspace with `bun add <pkg>` inside `client/` or `server/` (and `bun add -d @types/<pkg>` when the package ships no types).

Lint the client: `cd client && bun run lint`.

Client component tests (Vitest + React Testing Library + jsdom, `*.test.tsx` next to the component, setup in `client/src/test/setup.ts`): `cd client && bun run test`. Mock HTTP with `vi.spyOn(axios, "get")` (or `"post"`, etc.). Render with `renderWithQueryClient` from `client/src/test/render.tsx` (fresh `QueryClientProvider`, `retry: false`) instead of building your own `QueryClient`; it returns the RTL result plus `queryClient`, e.g. for `vi.spyOn(queryClient, "invalidateQueries")`. Extend that helper if a test needs more, rather than duplicating it.

## E2E tests

Always delegate writing, updating, or fixing Playwright e2e tests (`e2e/tests/`) to the `e2e-test-writer` subagent (`.claude/agents/e2e-test-writer.md`) rather than writing them directly. It holds the harness rules, conventions and run commands (`bun run test:e2e`, `bun run test:db:reset`). When a new user-facing feature is finished, invoke it to cover that feature.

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
  - Sign-up is disabled (`disableSignUp: true`); users are created by `bun run db:seed` in `server/` (`prisma/seed.ts`), which upserts an admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `server/.env`, or by an admin via `POST /api/users` (UI: `CreateUserDialog`), which writes the user + credential account directly and always assigns the `agent` role. Admins edit users via `PATCH /api/users/:id` (UI: `EditUserDialog` per table row; both dialogs share `UserForm`): name/email always update, the password only when a non-empty one is sent (then the user's other sessions are revoked); role is not editable.
  - Deleting users is a soft delete: `DELETE /api/users/:id` (UI: `DeleteUserDialog` confirmation modal per non-admin row) sets `user.deletedAt`, revokes the user's sessions and unassigns their tickets; admins can't be deleted (403). Filter `deletedAt: null` in every user query that should only see active users. A `databaseHooks.session.create.before` hook in `lib/auth.ts` blocks sign-in for deleted users; `deletedAt` is also a Better Auth `additionalField` (`input: false`), and `requireAuth` rejects sessions whose user has it set. Deleted users keep their email, so it can't be reused.
  - Roles: `user.role` is `admin` or `agent` (default `agent`, `input: false` so clients can't set it).
  - Never write role names (or ticket status / category values) as string literals (`"admin"`, `"agent"`). In the client (components, types and tests alike) use `Role` from `"core"`: `Role.admin` for values and comparisons, the `Role` type for annotations (e.g. `UserRow.role`). On the server use Prisma's `Role` from `server/src/generated/prisma/client`. The `core` enum mirrors the Prisma enum, so when adding a role, update both `schema.prisma` and `roleSchema` in `core/schemas/users.ts`. Ticket status and category work the same way: `TicketStatus` / `TicketCategory` from `"core"` in the client, the Prisma enums on the server, and `core/constants/tickets.ts` mirrors `schema.prisma`.
  - `TRUSTED_ORIGIN` must be set in `server/.env` (the server throws on startup without it).
  - Server: protect routes with `requireAuth` (`server/src/middleware/requireAuth.ts`); it responds 401 `{ error: "Unauthorized" }` and sets `res.locals.user` / `res.locals.session`. Example: `GET /api/me`.
  - Client: `client/src/lib/auth-client.ts` exports `signIn`, `signOut`, `useSession` (same-origin; Vite proxies `/api`). `ProtectedRoute` wraps authenticated routes and redirects to `/login`; `LoginPage` (react-hook-form + zod) redirects signed-in users to `/`.
- Inbound email → tickets: `POST /api/inbound-email` (`server/src/routes/inboundEmail.ts`) is a provider-neutral webhook. No email provider is wired yet; a future SendGrid/Mailgun adapter should map its payload into this JSON shape: `{ senderEmail, senderName, subject?, text, html?, messageId? }` (`html` is stored in `Ticket.bodyHtml`; treat it as untrusted and sanitize before ever rendering it). Auth is the `X-Inbound-Secret` header checked against `INBOUND_EMAIL_SECRET` in `server/.env` (the server throws on startup without it), not a session. It creates an `open` ticket with no category (classification comes with the AI features). A repeated `messageId` returns the existing ticket (200) instead of a duplicate. The route has its own 2mb JSON parser and is mounted before the global 100kb `express.json()`. `Ticket.id` is an autoincrement `Int`, so parse `:id` params to numbers. `Ticket.assignedToId` (nullable, FK to `User`, `onDelete: SetNull`) is the assigned agent; new tickets start unassigned. Because users are soft-deleted, the FK never fires; `DELETE /api/users/:id` unassigns the user's tickets itself.
- Client styling: Tailwind with semantic theme tokens defined in `client/src/index.css` (light/dark via `.dark` on `<html>`, managed by `client/src/lib/theme.tsx` / `theme-context.ts`). Use `bg-background`, `text-foreground`, `border-border`, etc.; never raw palette colors like `bg-neutral-900`, so both themes work automatically.
- UI components: shadcn/ui (`base-nova` style, neutral theme; config in `client/components.json`, components in `client/src/components/ui/`, `@/` alias → `client/src/`). Add components from `client/` with `bunx --bun shadcn@latest add <name>`; prefer them over hand-rolled markup. Use shadcn tokens (`text-muted-foreground`, `bg-card`, `text-destructive`, `border-input`). Note `--muted` is a background color, so never use `text-muted`. Don't hand-edit generated files in `components/ui/` unless customizing on purpose.
- Zod schemas: define every schema that describes data crossing the client/server boundary (request bodies, forms) once in `core/schemas/` (one file per domain: `users.ts`, `tickets.ts`; every file is re-exported from `core/index.ts`, the package entry), with user-facing error messages, and export the inferred type (`z.infer`). Import it from `"core"` in both places: the server validates with `parseBody` (below), and the client passes it to `zodResolver(schema)`. Never redefine or duplicate such a schema in `client/` or `server/`. Example: `createUserSchema` in `core/schemas/users.ts`. Schemas used by only one side (e.g. the login form) may stay local.
- Server request validation: validate every request body with `parseBody(schema, req, res)` from `server/src/lib/validate.ts`; never repeat the `safeParse` + 400 block in a route. It returns the parsed data, or sends 400 `{ error: "Invalid input" }` and returns `undefined`, so the handler does `const data = parseBody(createUserSchema, req, res); if (!data) return;`. Example: `POST /api/users` in `server/src/routes/users.ts`.
- Server error handling: Express 5 forwards rejected async handlers to the error middleware (`errorHandler` in `server/src/middleware/errorHandler.ts`, registered last in `server/src/index.ts`) (500 `{ error: "Internal server error" }`; client errors from middleware like `express.json()`, which carry a 4xx `status` and `expose: true`, keep their status instead: 413 `{ error: "Payload too large" }`, other 4xx `{ error: "Invalid input" }`), so don't wrap route handlers in `try/catch` just to catch errors. Only catch when you map a specific error to a different response, and prefer an explicit pre-check (e.g. `findUnique` → 409) over catching Prisma error codes.
- Client data fetching: use `axios` for HTTP requests (never `fetch`) and TanStack Query (`@tanstack/react-query`) for server state (`useQuery` / `useMutation`) instead of `useEffect` + `useState`. `QueryClientProvider` is set up in `client/src/main.tsx`. Example: `client/src/pages/UsersPage.tsx`.
- Planned stack not yet installed: Anthropic SDK, SendGrid or Mailgun, Docker.
