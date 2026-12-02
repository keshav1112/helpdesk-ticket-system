import { expect, test } from "@playwright/test";
import { admin, adminState, agent, agentState } from "../fixtures/auth";

test.describe("users list: admin", () => {
  test.use({ storageState: adminState });

  test("shows the table with both seeded users and role badges", async ({ page }) => {
    await page.goto("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
    for (const name of ["Name", "Email", "Role", "Created"]) {
      await expect(page.getByRole("columnheader", { name })).toBeVisible();
    }
    const adminRow = page.getByRole("row").filter({ hasText: admin.email });
    const agentRow = page.getByRole("row").filter({ hasText: agent.email });
    await expect(adminRow.getByText("admin", { exact: true })).toBeVisible();
    await expect(agentRow.getByText("agent", { exact: true })).toBeVisible();
  });

  test("shows the Users link in the navbar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Users" })).toBeVisible();
  });

  test("shows an error alert when the API returns 500", async ({ page }) => {
    await page.route("**/api/users", (route) =>
      route.fulfill({ status: 500, json: { error: "boom" } }),
    );
    await page.goto("/users");
    // TanStack Query's default retries (3, with exponential backoff, ~7s) run
    // before the error state renders, so allow longer than the default timeout.
    await expect(page.getByRole("alert")).toHaveText("Failed to load users.", {
      timeout: 15_000,
    });
    await expect(page.getByRole("table")).toHaveCount(0);
  });

  test("shows the empty state when there are no users", async ({ page }) => {
    await page.route("**/api/users", (route) => route.fulfill({ json: { users: [] } }));
    await page.goto("/users");
    await expect(page.getByText("No users found.")).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
  });
});

test.describe("users list: agent", () => {
  test.use({ storageState: agentState });

  test("is redirected to / and sees no user data", async ({ page }) => {
    await page.goto("/users");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("table")).toHaveCount(0);
    await expect(page.getByText(admin.email)).toHaveCount(0);
  });
});

test.describe("users list: signed out", () => {
  test("is redirected to /login", async ({ page }) => {
    await page.goto("/users");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("table")).toHaveCount(0);
  });
});
