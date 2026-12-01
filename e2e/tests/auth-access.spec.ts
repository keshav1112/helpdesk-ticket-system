import { expect, test } from "@playwright/test";
import { admin, adminState, agentState, loginViaUi, agent } from "../fixtures/auth";

test.describe("unauthenticated access", () => {
  for (const path of ["/", "/users", "/some/unknown/path"]) {
    test(`visiting ${path} redirects to /login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    });
  }
});

test.describe("admin session", () => {
  test.use({ storageState: adminState });

  test("visiting /login while signed in redirects to /", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL("/");
  });

  test("session persists across reload", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  });

  test("admin can open the Users page", async ({ page }) => {
    await page.goto("/users");
    await expect(page).toHaveURL(/\/users$/);
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  });
});

test.describe("agent session", () => {
  test.use({ storageState: agentState });

  test("agent visiting /users is redirected to /", async ({ page }) => {
    await page.goto("/users");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Users" })).toHaveCount(0);
  });

  test("agent has no Users link in the navbar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
  });
});

test.describe("invalid session cookie", () => {
  test("tampered session cookie is treated as unauthenticated", async ({ browser }) => {
    const context = await browser.newContext({ storageState: adminState });
    const cookies = await context.cookies();
    const session = cookies.find((c) => c.name.includes("session_token"));
    expect(session).toBeDefined();
    await context.clearCookies({ name: session!.name });
    await context.addCookies([{ ...session!, value: "tampered.value" }]);
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    await context.close();
  });

  test("garbage cookie value on /login does not redirect or crash", async ({ browser }) => {
    const context = await browser.newContext({ storageState: adminState });
    const session = (await context.cookies()).find((c) => c.name.includes("session_token"))!;
    await context.clearCookies({ name: session.name });
    await context.addCookies([{ ...session, value: "x" }]);
    const page = await context.newPage();
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await context.close();
  });
});

// These log in fresh (no shared storageState) because signing out revokes the session server-side.
test.describe("sign out", () => {
  test("sign out returns to /login and protected pages stay locked", async ({ page }) => {
    await loginViaUi(page, admin);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.reload();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/users");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("back button after sign out does not expose protected content", async ({ page }) => {
    await loginViaUi(page, agent);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Home" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  });

  test("signing out in one tab locks the other tab on next load", async ({ browser }) => {
    const context = await browser.newContext();
    const first = await context.newPage();
    await loginViaUi(first, admin);
    const second = await context.newPage();
    await second.goto("/");
    await expect(second.getByRole("heading", { name: "Home" })).toBeVisible();

    await first.getByRole("button", { name: "Sign out" }).click();
    await expect(first).toHaveURL(/\/login$/);

    await second.reload();
    await expect(second).toHaveURL(/\/login$/);
    await context.close();
  });

  test("can sign in again after signing out", async ({ page }) => {
    await loginViaUi(page, admin);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await loginViaUi(page, admin);
  });
});
