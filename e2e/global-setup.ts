import { spawnSync } from "node:child_process";
import path from "node:path";
import pg from "pg";
import { childEnv, testEnv } from "./env";

const serverDir = path.resolve(import.meta.dirname, "../server");

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, {
    cwd: serverDir,
    env: childEnv,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`"${command} ${args.join(" ")}" failed`);
  }
}

/** Recreate the test database from scratch, migrate it and seed the admin. */
export default async function globalSetup() {
  // Connect to the maintenance DB, never to the target DB we are dropping.
  const adminUrl = new URL(testEnv.databaseUrl);
  adminUrl.pathname = "/postgres";
  adminUrl.search = "";

  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const ident = `"${testEnv.dbName.replaceAll('"', '""')}"`;
    await client.query(`DROP DATABASE IF EXISTS ${ident} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${ident}`);
  } finally {
    await client.end();
  }

  run("bunx", ["prisma", "migrate", "deploy"]);
  run("bun", ["prisma/seed.ts"]);
  await createAgent();
}

/** Sign-up is disabled, so insert an agent user + credential account directly. */
async function createAgent() {
  const hashed = spawnSync(
    "bun",
    [
      "-e",
      'import { hashPassword } from "better-auth/crypto"; process.stdout.write(await hashPassword(process.env.AGENT_PW!));',
    ],
    {
      cwd: serverDir,
      env: { ...childEnv, AGENT_PW: testEnv.agentPassword },
      encoding: "utf8",
    },
  );
  if (hashed.status !== 0 || !hashed.stdout) {
    throw new Error(`Hashing agent password failed: ${hashed.stderr}`);
  }
  const id = crypto.randomUUID();
  const client = new pg.Client({ connectionString: testEnv.databaseUrl });
  await client.connect();
  try {
    await client.query(
      `INSERT INTO "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
       VALUES ($1, 'Agent', $2, true, 'agent', now(), now())`,
      [id, testEnv.agentEmail],
    );
    await client.query(
      `INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
      [crypto.randomUUID(), id, hashed.stdout],
    );
  } finally {
    await client.end();
  }
}
