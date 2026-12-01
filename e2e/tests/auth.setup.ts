import { test as setup } from "@playwright/test";
import { admin, adminState, agent, agentState, loginViaUi } from "../fixtures/auth";

setup("save admin session", async ({ page }) => {
  await loginViaUi(page, admin);
  await page.context().storageState({ path: adminState });
});

setup("save agent session", async ({ page }) => {
  await loginViaUi(page, agent);
  await page.context().storageState({ path: agentState });
});
