import { expect, test } from "@playwright/test"

test.describe("protected route guards", () => {
	test("redirects /dashboard to home when unauthenticated", async ({ page }) => {
		await page.goto("/dashboard")
		await expect(page).not.toHaveURL(/\/dashboard/)
		await expect(page.getByRole("heading", { level: 1 })).toContainText(/legal services/i)
	})

	test("redirects /examples/todos to home when unauthenticated", async ({ page }) => {
		await page.goto("/examples/todos")
		await expect(page).not.toHaveURL(/\/examples\/todos/)
		await expect(page.getByRole("heading", { level: 1 })).toContainText(/legal services/i)
	})
})

test.describe("auth page cross-links", () => {
	test("Sign In CTA on home navigates to /login", async ({ page }) => {
		await page.goto("/")
		await page
			.getByRole("link", { name: /sign in/i })
			.first()
			.click()
		await expect(page).toHaveURL(/\/login/)
	})

	test("login page Create an account link navigates to /register", async ({ page }) => {
		await page.goto("/login")
		await page.getByRole("link", { name: /create an account/i }).click()
		await expect(page).toHaveURL(/\/register/)
	})

	test("register page Sign in link navigates to /login", async ({ page }) => {
		await page.goto("/register")
		await page.getByRole("link", { name: /sign in/i }).click()
		await expect(page).toHaveURL(/\/login/)
	})
})
