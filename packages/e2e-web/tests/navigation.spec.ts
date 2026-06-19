import { test } from "@playwright/test"

import {
	expectLoginPageReady,
	expectProtectedRouteRedirectsHome,
	expectRegisterPageReady,
} from "./auth-helpers"

test.describe("protected route guards", () => {
	test("redirects /dashboard to home when unauthenticated", async ({ page }) => {
		await expectProtectedRouteRedirectsHome(page, "/dashboard")
	})

	test("redirects /examples/todos to home when unauthenticated", async ({ page }) => {
		await expectProtectedRouteRedirectsHome(page, "/examples/todos")
	})
})

test.describe("auth page cross-links", () => {
	test("login page Create an account link navigates to /register", async ({ page }) => {
		await page.goto("/login")
		await page.getByRole("link", { name: /^create an account$/i }).click()
		await expectRegisterPageReady(page)
	})

	test("register page Sign in link navigates to /login", async ({ page }) => {
		await page.goto("/register")
		await page.getByRole("link", { name: /^sign in$/i }).click()
		await expectLoginPageReady(page)
	})
})
