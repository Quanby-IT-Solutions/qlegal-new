import { expect, test } from "@playwright/test"

test.describe("home page", () => {
	test("unauthenticated users are redirected to /login", async ({ page }) => {
		await page.goto("/")
		await expect(page).toHaveURL(/\/login/)
		await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible()
	})

	test("login page exposes Continue with Google", async ({ page }) => {
		await page.goto("/")
		await expect(page.getByRole("button", { name: /continue with google/i })).toBeVisible()
	})
})
