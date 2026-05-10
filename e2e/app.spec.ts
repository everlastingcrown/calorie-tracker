import { test, expect } from "@playwright/test";

test("loads the app home screen", async ({ page }) => {
  await page.goto("/");
  // The app should load without errors
  await expect(page).not.toHaveTitle("Error");
  // The root element should exist
  await expect(page.locator("#root")).toBeVisible();
});

test("shows tab navigation", async ({ page }) => {
  await page.goto("/");
  // The tab bar should be present with Diary, Search, Settings tabs
  await expect(page.getByRole("tab", { name: /Diary/i }).first()).toBeVisible();
  await expect(
    page.getByRole("tab", { name: /Search/i }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: /Settings/i }).first(),
  ).toBeVisible();
});
