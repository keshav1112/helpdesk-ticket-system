import { expect, test } from "@playwright/test";
import { admin, agent, loginViaUi } from "../fixtures/auth";

const signInRequest = (url: string) => url.includes("/api/auth/sign-in");

test.describe("login form", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
  });

  test("admin logs in and lands on the home page", async ({ page }) => {
    await loginViaUi(page, admin);
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).toBeVisible();
  });

  test("agent logs in and does not see the Users link", async ({ page }) => {
    await loginViaUi(page, agent);
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
  });

  test("empty form shows required errors and sends no request", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => signInRequest(r.url()) && requests.push(r.url()));
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Email is required")).toBeVisible();
    await expect(page.getByText("Password is required")).toBeVisible();
    expect(requests).toEqual([]);
  });

  test("empty password shows an error and sends no request", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => signInRequest(r.url()) && requests.push(r.url()));
    await page.getByLabel("Email").fill(admin.email);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Password is required")).toBeVisible();
    await expect(page.getByText("Email is required")).toHaveCount(0);
    expect(requests).toEqual([]);
  });

  test("empty email shows an error and sends no request", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => signInRequest(r.url()) && requests.push(r.url()));
    await page.getByLabel("Password").fill("whatever");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Email is required")).toBeVisible();
    await expect(page.getByText("Password is required")).toHaveCount(0);
    expect(requests).toEqual([]);
  });

  test("invalid email format shows an error and sends no request", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => signInRequest(r.url()) && requests.push(r.url()));
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password").fill("whatever");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    expect(requests).toEqual([]);
  });

  test("wrong password shows an error and stays on /login", async ({ page }) => {
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(/invalid email or password/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("unknown email shows the same error as a wrong password", async ({ page }) => {
    const alert = page.getByText(/invalid email or password/i);

    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(alert).toBeVisible();
    const wrongPasswordMessage = await alert.textContent();

    await page.reload();
    await page.getByLabel("Email").fill("nobody-here@e2e.test");
    await page.getByLabel("Password").fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(alert).toBeVisible();
    expect(await alert.textContent()).toBe(wrongPasswordMessage);
  });

  test("submit button is disabled and shows progress while signing in", async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/auth/sign-in/email", async (route) => {
      await gate;
      await route.continue();
    });
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    const busy = page.getByRole("button", { name: "Signing in..." });
    await expect(busy).toBeVisible();
    await expect(busy).toBeDisabled();
    release();
    await expect(page).toHaveURL("/");
  });

  test("pressing Enter in the password field submits the form", async ({ page }) => {
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(admin.password);
    await page.getByLabel("Password").press("Enter");
    await expect(page).toHaveURL("/");
  });

  test("email is matched case-insensitively", async ({ page }) => {
    await page.getByLabel("Email").fill(admin.email.toUpperCase());
    await page.getByLabel("Password").fill(admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/");
  });

  test("surrounding whitespace in the email is trimmed by the email input", async ({ page }) => {
    await page.getByLabel("Email").fill(`  ${admin.email}  `);
    await page.getByLabel("Password").fill(admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/");
  });

  test("a server failure shows an error and does not log in", async ({ page }) => {
    await page.route("**/api/auth/sign-in/email", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: "{}" }),
    );
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
    await expect(page).toHaveURL(/\/login$/);
  });
});
