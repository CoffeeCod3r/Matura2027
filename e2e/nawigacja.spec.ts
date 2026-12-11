import { expect, test } from "@playwright/test";

test("dashboard ładuje się po polsku", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
});
