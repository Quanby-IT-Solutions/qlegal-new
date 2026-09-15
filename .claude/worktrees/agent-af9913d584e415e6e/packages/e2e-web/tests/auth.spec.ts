import { expect, test } from "@playwright/test"

import {
	authModeTab,
	continueWithGoogleButton,
	expectLoginPageReady,
	expectRegisterPageReady,
	loginHeading,
	registerHeading,
} from "./auth-helpers"

test.describe("login page", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/login")
	})

	test("displays the login heading", async ({ page }) => {
		await expect(loginHeading(page)).toBeVisible()
	})

	test("has a Continue with Google button", async ({ page }) => {
		await expect(continueWithGoogleButton(page)).toBeVisible()
	})

	test("has a Sign up tab to switch to register", async ({ page }) => {
		const tab = authModeTab(page, "register")
		await expect(tab).toBeVisible()
		await expect(tab).toHaveAttribute("aria-selected", "false")
	})

	test("navigates to register when Sign up is selected", async ({ page }) => {
		await authModeTab(page, "register").click()
		await expectRegisterPageReady(page)
	})
})

test.describe("register page", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/register")
	})

	test("displays the register heading", async ({ page }) => {
		await expect(registerHeading(page)).toBeVisible()
	})

	test("has a Continue with Google button", async ({ page }) => {
		await expect(continueWithGoogleButton(page)).toBeVisible()
	})

	test("has a Sign in tab to switch to login", async ({ page }) => {
		const tab = authModeTab(page, "login")
		await expect(tab).toBeVisible()
		await expect(tab).toHaveAttribute("aria-selected", "false")
	})

	test("navigates to login when Sign in is selected", async ({ page }) => {
		await authModeTab(page, "login").click()
		await expectLoginPageReady(page)
	})
})
