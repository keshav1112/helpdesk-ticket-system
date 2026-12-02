import { expect, test, type APIRequestContext } from "@playwright/test";
import { adminState, agentState, apiUrl, originHeaders } from "../fixtures/auth";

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

async function signInStatus(request: APIRequestContext, email: string, password: string) {
  const res = await request.post(`${apiUrl}/api/auth/sign-in/email`, {
    headers: originHeaders,
    data: { email, password },
  });
  return res.status();
}

test.describe("create user", () => {
  test("creates an agent, closes the dialog and lists the user", async ({ page, request }) => {
    const u = unique("create");
    await page.goto("/users");
    await page.getByRole("button", { name: "New user" }).click();
    const dialog = page.getByRole("dialog", { name: "Create user" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Name").fill(u.name);
    await dialog.getByLabel("Email").fill(u.email);
    await dialog.getByLabel("Password").fill(PASSWORD);
    await dialog.getByRole("button", { name: "Create user" }).click();

    await expect(dialog).toBeHidden();
    const row = page.getByRole("row", { name: new RegExp(u.email) });
    await expect(row).toBeVisible();
    await expect(row).toContainText(u.name);
    await expect(row).toContainText("agent");
    expect(await signInStatus(request, u.email, PASSWORD)).toBe(200);
  });

  test("shows inline validation errors for invalid input", async ({ page }) => {
    await page.goto("/users");
    await page.getByRole("button", { name: "New user" }).click();
    const dialog = page.getByRole("dialog", { name: "Create user" });
    await dialog.getByLabel("Name").fill("ab");
    await dialog.getByLabel("Email").fill("not-an-email");
    await dialog.getByLabel("Password").fill("short");
    await dialog.getByRole("button", { name: "Create user" }).click();

    await expect(dialog.getByText("Name must be at least 3 characters")).toBeVisible();
    await expect(dialog.getByText("Enter a valid email address")).toBeVisible();
    await expect(dialog.getByText("Password must be at least 8 characters")).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test("duplicate email shows an error and keeps the dialog open", async ({ page, request }) => {
    const existing = await createUserViaApi(request, "dup");
    await page.goto("/users");
    await page.getByRole("button", { name: "New user" }).click();
    const dialog = page.getByRole("dialog", { name: "Create user" });
    await dialog.getByLabel("Name").fill("Another Person");
    await dialog.getByLabel("Email").fill(existing.email);
    await dialog.getByLabel("Password").fill(PASSWORD);
    await dialog.getByRole("button", { name: "Create user" }).click();

    await expect(dialog.getByText("A user with this email already exists")).toBeVisible();
    await expect(dialog).toBeVisible();
  });
});

test.describe("edit user", () => {
  async function openEdit(page: import("@playwright/test").Page, name: string) {
    await page.goto("/users");
    await page.getByRole("button", { name: `Edit ${name}` }).click();
    const dialog = page.getByRole("dialog", { name: "Edit user" });
    await expect(dialog).toBeVisible();
    return dialog;
  }

  test("dialog is pre-filled with a blank password and a hint", async ({ page, request }) => {
    const u = await createUserViaApi(request, "prefill");
    const dialog = await openEdit(page, u.name);
    await expect(dialog.getByLabel("Name")).toHaveValue(u.name);
    await expect(dialog.getByLabel("Email")).toHaveValue(u.email);
    await expect(dialog.getByLabel("Password")).toHaveValue("");
    await expect(dialog.getByText("Leave blank to keep the current password.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Save changes" })).toBeVisible();
  });

  test("name and email changes show in the table; role stays agent", async ({ page, request }) => {
    const u = await createUserViaApi(request, "rename");
    const next = unique("renamed");
    const dialog = await openEdit(page, u.name);
    await dialog.getByLabel("Name").fill(next.name);
    await dialog.getByLabel("Email").fill(next.email);
    await dialog.getByRole("button", { name: "Save changes" }).click();

    await expect(dialog).toBeHidden();
    const row = page.getByRole("row", { name: new RegExp(next.email) });
    await expect(row).toContainText(next.name);
    await expect(row).toContainText("agent");
    await expect(page.getByRole("row", { name: new RegExp(u.email) })).toHaveCount(0);
    await expect(dialog.getByLabel("Role")).toHaveCount(0);
  });

  test("blank password keeps the existing password", async ({ page, request }) => {
    const u = await createUserViaApi(request, "keeppw");
    const dialog = await openEdit(page, u.name);
    await dialog.getByLabel("Name").fill(`${u.name} edited`);
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("cell", { name: `${u.name} edited`, exact: true })).toBeVisible();

    expect(await signInStatus(request, u.email, PASSWORD)).toBe(200);
  });

  test("a new password replaces the old one", async ({ page, request }) => {
    const u = await createUserViaApi(request, "newpw");
    const newPassword = "changed-pass-456";
    const dialog = await openEdit(page, u.name);
    await dialog.getByLabel("Password").fill(newPassword);
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toBeHidden();

    expect(await signInStatus(request, u.email, PASSWORD)).toBe(401);
    expect(await signInStatus(request, u.email, newPassword)).toBe(200);
  });

  test("a too-short new password is rejected inline", async ({ page, request }) => {
    const u = await createUserViaApi(request, "shortpw");
    const dialog = await openEdit(page, u.name);
    await dialog.getByLabel("Password").fill("short");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog.getByText("Password must be at least 8 characters")).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test("using another user's email shows a conflict and keeps the dialog open", async ({ page, request }) => {
    const a = await createUserViaApi(request, "conflictA");
    const b = await createUserViaApi(request, "conflictB");
    const dialog = await openEdit(page, b.name);
    await dialog.getByLabel("Email").fill(a.email);
    await dialog.getByRole("button", { name: "Save changes" }).click();

    await expect(dialog.getByText("A user with this email already exists")).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test("Esc discards unsaved changes", async ({ page, request }) => {
    const u = await createUserViaApi(request, "esc");
    const dialog = await openEdit(page, u.name);
    await dialog.getByLabel("Name").fill("Should Not Persist");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("cell", { name: u.name, exact: true })).toBeVisible();
    await expect(page.getByText("Should Not Persist")).toHaveCount(0);

    // Reopening shows the original values, not the discarded edit.
    await page.getByRole("button", { name: `Edit ${u.name}` }).click();
    await expect(page.getByRole("dialog", { name: "Edit user" }).getByLabel("Name")).toHaveValue(u.name);
  });
});

test.describe("users API authorization", () => {
  test("PATCH and POST /api/users require a session", async ({ playwright }) => {
    const anon = await playwright.request.newContext({ storageState: { cookies: [], origins: [] } });
    const patch = await anon.patch(`${apiUrl}/api/users/some-id`, {
      headers: originHeaders,
      data: { name: "Nobody", email: "nobody@e2e.test" },
    });
    expect(patch.status(), await patch.text()).toBe(401);
    const post = await anon.post(`${apiUrl}/api/users`, {
      headers: originHeaders,
      data: { name: "Nobody", email: "nobody@e2e.test", password: PASSWORD },
    });
    expect(post.status()).toBe(401);
    await anon.dispose();
  });

  test("an agent gets 403 on PATCH and POST /api/users", async ({ playwright }) => {
    const ctx = await playwright.request.newContext({ storageState: agentState });
    const patch = await ctx.patch(`${apiUrl}/api/users/some-id`, {
      headers: originHeaders,
      data: { name: "Nobody", email: "nobody@e2e.test" },
    });
    expect(patch.status()).toBe(403);
    const post = await ctx.post(`${apiUrl}/api/users`, {
      headers: originHeaders,
      data: { name: "Nobody", email: "nobody@e2e.test", password: PASSWORD },
    });
    expect(post.status()).toBe(403);
    await ctx.dispose();
  });
});
