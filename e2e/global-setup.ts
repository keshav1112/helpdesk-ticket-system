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
}
