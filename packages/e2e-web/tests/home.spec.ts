import { expect, test } from "@playwright/test"

test.describe("home page", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/")
	})

	test("displays the main heading", async ({ page }) => {
		await expect(page.getByRole("heading", { level: 1 })).toContainText(/legal services/i)
	})

	test("shows the product description", async ({ page }) => {
		await expect(page.getByText(/notarization/i)).toBeVisible()
		await expect(page.getByText(/e-signatures/i)).toBeVisible()
	})

	test("shows Get Started and Sign In CTAs when logged out", async ({ page }) => {
		await expect(page.getByRole("link", { name: /get started/i }).first()).toHaveAttribute(
			"href",
			"/register"
		)
		const signIn = page.getByRole("link", { name: /sign in/i })
		await expect(signIn.first()).toBeVisible()
		await expect(signIn.first()).toHaveAttribute("href", "/login")
	})
})
