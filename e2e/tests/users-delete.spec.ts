import { expect, test, type APIRequestContext } from "@playwright/test";
import { admin, adminState, apiSignIn, apiUrl, loginViaUi, originHeaders } from "../fixtures/auth";

test.use({ storageState: adminState });

const PASSWORD = "initial-pass-123";
let counter = 0;
const unique = (label: string) => {
  counter += 1;
  const id = `${label}-${Date.now()}-${counter}`;
  return { name: `E2E ${label} ${Date.now().toString(36)}${counter}`, email: `${id}@e2e.test` };
};

async function createUserViaApi(request: APIRequestContext, label: string) {
  const u = unique(label);
  const res = await request.post(`${apiUrl}/api/users`, {
    headers: originHeaders,
    data: { ...u, password: PASSWORD },
  });
  expect(res.status()).toBe(201);
  return { ...(await res.json()).user, ...u } as { id: string; name: string; email: string };
}

const del = (request: APIRequestContext, id: string) =>
  request.delete(`${apiUrl}/api/users/${id}`, { headers: originHeaders });

async function signInStatus(request: APIRequestContext, email: string, password: string) {
  const res = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
    headers: originHeaders,
    data: { email, password },
  });
  return res;
}

test.describe("delete user UI", () => {
  test("admin rows have no delete button", async ({ page }) => {
    await page.goto("/users");
    const adminRow = page.getByRole("row", { name: new RegExp(admin.email) });
    await expect(adminRow).toBeVisible();
    await expect(adminRow.getByRole("button", { name: /^Delete / })).toHaveCount(0);
  });

  test("dialog describes the user to be deleted", async ({ page, request }) => {
    const u = await createUserViaApi(request, "desc");
    await page.goto("/users");
    await page.getByRole("button", { name: `Delete ${u.name}` }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete user?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(`${u.name} (${u.email})`);
  });

  test("cancel closes the dialog and keeps the user", async ({ page, request }) => {
    const u = await createUserViaApi(request, "cancel");
    await page.goto("/users");
    await page.getByRole("button", { name: `Delete ${u.name}` }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete user?" });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("row", { name: new RegExp(u.email) })).toBeVisible();
    expect((await signInStatus(request, u.email, PASSWORD)).status()).toBe(200);
  });

  test("confirming removes the user, and it stays gone after reload", async ({ page, request }) => {
    const u = await createUserViaApi(request, "confirm");
    await page.goto("/users");
    await page.getByRole("button", { name: `Delete ${u.name}` }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete user?" });
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("row", { name: new RegExp(u.email) })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(admin.email) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(u.email) })).toHaveCount(0);
  });

  test("server error is shown and the dialog stays open", async ({ page, request }) => {
    const u = await createUserViaApi(request, "err");
    await page.goto("/users");
    await page.getByRole("button", { name: `Delete ${u.name}` }).click();
    // Delete it behind the UI's back so the UI's request gets a 404.
    expect((await del(request, u.id)).status()).toBe(204);
    const dialog = page.getByRole("alertdialog", { name: "Delete user?" });
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText("User not found");
    await expect(dialog).toBeVisible();
  });
});

test.describe("deleted user access", () => {
  test("deleted user cannot sign in via the UI", async ({ browser, request }) => {
    const u = await createUserViaApi(request, "login");
    expect((await del(request, u.id)).status()).toBe(204);

    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto("/login");
    await page.getByLabel("Email").fill(u.email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Invalid email or password")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await context.close();
  });

  test("deleted user cannot sign in via the API", async ({ request }) => {
    const u = await createUserViaApi(request, "apilogin");
    await del(request, u.id);
    const res = await signInStatus(request, u.email, PASSWORD);
    expect(res.status()).toBe(401);
  });

  test("existing session of a deleted user is revoked", async ({ browser, request }) => {
    const u = await createUserViaApi(request, "session");
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await loginViaUi(page, { email: u.email, password: PASSWORD });
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

    expect((await del(request, u.id)).status()).toBe(204);

    const me = await context.request.get(`${apiUrl}/api/me`);
    expect(me.status()).toBe(401);
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
    await context.close();
  });

  test("deleted user's email cannot be reused", async ({ request }) => {
    const u = await createUserViaApi(request, "reuse");
    await del(request, u.id);
    const res = await request.post(`${apiUrl}/api/users`, {
      headers: originHeaders,
      data: { name: "Someone Else", email: u.email, password: PASSWORD },
    });
    expect(res.status()).toBe(409);
  });
});

test.describe("DELETE /api/users/:id", () => {
  test("returns 204 and hides the user from GET /api/users; PATCH then 404s", async ({ request }) => {
    const u = await createUserViaApi(request, "api");
    expect((await del(request, u.id)).status()).toBe(204);

    const list = await request.get(`${apiUrl}/api/users`);
    const ids = ((await list.json()).users as { id: string }[]).map((x) => x.id);
    expect(ids).not.toContain(u.id);

    const patch = await request.patch(`${apiUrl}/api/users/${u.id}`, {
      headers: originHeaders,
      data: { name: "New Name Here", email: u.email },
    });
    expect(patch.status()).toBe(404);
  });

  test("returns 403 when the target is an admin", async ({ request }) => {
    const me = await request.get(`${apiUrl}/api/me`);
    const adminId = (await me.json()).id as string;
    const res = await del(request, adminId);
    expect(res.status()).toBe(403);
    expect(await res.json()).toEqual({ error: "Admin users cannot be deleted" });
  });

  test("returns 404 for an unknown user", async ({ request }) => {
    const res = await del(request, "does-not-exist");
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: "User not found" });
  });

  test("returns 404 when the user is already deleted", async ({ request }) => {
    const u = await createUserViaApi(request, "twice");
    expect((await del(request, u.id)).status()).toBe(204);
    const res = await del(request, u.id);
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: "User not found" });
  });

  test("returns 403 for an agent and does not delete", async ({ playwright, request }) => {
    const victim = await createUserViaApi(request, "victim");
    const actor = await createUserViaApi(request, "actor");
    const anon = await playwright.request.newContext({ storageState: { cookies: [], origins: [] } });
    const cookie = await apiSignIn(anon, { email: actor.email, password: PASSWORD });
    const res = await anon.delete(`${apiUrl}/api/users/${victim.id}`, {
      headers: { ...originHeaders, Cookie: cookie },
    });
    expect(res.status()).toBe(403);
    await anon.dispose();
    expect((await signInStatus(request, victim.email, PASSWORD)).status()).toBe(200);
  });

  test("returns 401 without a session", async ({ playwright, request }) => {
    const u = await createUserViaApi(request, "anon");
    const anon = await playwright.request.newContext({ storageState: { cookies: [], origins: [] } });
    const res = await anon.delete(`${apiUrl}/api/users/${u.id}`, { headers: originHeaders });
    expect(res.status()).toBe(401);
    await anon.dispose();
  });
});
