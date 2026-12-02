import path from "node:path";
import dotenv from "dotenv";

const envPath = path.resolve(import.meta.dirname, ".env.test");
const result = dotenv.config({ path: envPath, quiet: true });
if (result.error) {
  throw new Error(
    `Missing ${envPath}. Copy e2e/.env.test.example to e2e/.env.test.`,
  );
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set in e2e/.env.test`);
  return value;
}

const databaseUrl = required("DATABASE_URL");
const dbName = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));

// Safety net: global setup DROPs this database on every run.
if (!/-test$/.test(dbName)) {
  throw new Error(
    `Refusing to run: test database name "${dbName}" must end with "-test".`,
  );
}

export const testEnv = {
  databaseUrl,
  dbName,
  serverPort: Number(process.env.SERVER_PORT ?? 3100),
  clientPort: Number(process.env.CLIENT_PORT ?? 5174),
  adminEmail: required("SEED_ADMIN_EMAIL"),
  adminPassword: required("SEED_ADMIN_PASSWORD"),
  // Throwaway agent created by global setup in the disposable test DB only.
  agentEmail: process.env.E2E_AGENT_EMAIL ?? "agent@e2e.test",
  agentPassword: process.env.E2E_AGENT_PASSWORD ?? "e2e-agent-password-123",
  trustedOrigin: required("TRUSTED_ORIGIN"),
  // Shared secret for POST /api/inbound-email. Test-only default.
  inboundEmailSecret:
    process.env.INBOUND_EMAIL_SECRET ?? "e2e-inbound-email-secret",
} as const;

/** Env passed to every child process (server, prisma, seed). */
export const childEnv = {
  ...process.env,
  NODE_ENV: "test",
  PORT: String(testEnv.serverPort),
  DATABASE_URL: databaseUrl,
  BETTER_AUTH_SECRET: required("BETTER_AUTH_SECRET"),
  BETTER_AUTH_URL: required("BETTER_AUTH_URL"),
  TRUSTED_ORIGIN: required("TRUSTED_ORIGIN"),
  INBOUND_EMAIL_SECRET: testEnv.inboundEmailSecret,
  SEED_ADMIN_EMAIL: testEnv.adminEmail,
  SEED_ADMIN_PASSWORD: testEnv.adminPassword,
} as Record<string, string>;
