import { test } from "@playwright/test"

import {
	continueWithGoogleButton,
	expectLandingPageReady,
	expectLoginPageReady,
} from "./auth-helpers"

test.describe("home page", () => {
	test("landing page loads for unauthenticated users", async ({ page }) => {
		await page.goto("/")
		await expectLandingPageReady(page)
	})

	test("Sign in navigates to login with Continue with Google", async ({ page }) => {
		await page.goto("/")
		await page
			.getByRole("link", { name: /^sign in$/i })
			.first()
			.click()
		await expectLoginPageReady(page)
		await continueWithGoogleButton(page).waitFor({ state: "visible" })
	})
})
