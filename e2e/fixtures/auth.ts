import path from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { testEnv } from "../env";

export const adminState = path.resolve(import.meta.dirname, "../.auth/admin.json");
export const agentState = path.resolve(import.meta.dirname, "../.auth/agent.json");

export const apiUrl = `http://localhost:${testEnv.serverPort}`;

export const admin = { email: testEnv.adminEmail, password: testEnv.adminPassword };
export const agent = { email: testEnv.agentEmail, password: testEnv.agentPassword };

/** Better Auth rejects cross-origin POSTs, so API calls must send the trusted origin. */
export const originHeaders = { Origin: testEnv.trustedOrigin };

export async function loginViaUi(page: Page, creds: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(creds.email);
  await page.getByLabel("Password").fill(creds.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");
}

/** Sign in through the API; returns the raw Cookie header value for the new session. */
export async function apiSignIn(
  request: APIRequestContext,
  creds: { email: string; password: string },
): Promise<string> {
  const res = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
    headers: originHeaders,
    data: creds,
  });
  expect(res.status()).toBe(200);
  const setCookie = res
    .headersArray()
    .filter((h) => h.name.toLowerCase() === "set-cookie")
    .map((h) => h.value.split(";")[0]);
  expect(setCookie.length).toBeGreaterThan(0);
  return setCookie.join("; ");
}
