import { test } from "@playwright/test"

import {
	authModeTab,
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
	test("login page Sign up tab navigates to /register", async ({ page }) => {
		await page.goto("/login")
		await authModeTab(page, "register").click()
		await expectRegisterPageReady(page)
	})

	test("register page Sign in tab navigates to /login", async ({ page }) => {
		await page.goto("/register")
		await authModeTab(page, "login").click()
		await expectLoginPageReady(page)
	})
})
