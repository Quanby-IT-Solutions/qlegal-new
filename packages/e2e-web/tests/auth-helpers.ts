import { expect, type Page } from "@playwright/test"

/**
 * Auth column heading on the full-page login/register layout.
 * Prefer data-testid; fall back to h1 text because gradient spans (text-transparent)
 * are omitted from the accessibility name in Chromium.
 */
export function loginHeading(page: Page) {
	return page
		.getByTestId("auth-heading")
		.or(page.locator("h1").filter({ hasText: /sign in to/i }))
}

export function registerHeading(page: Page) {
	return page
		.getByTestId("auth-heading")
		.or(page.locator("h1").filter({ hasText: /create your.*account/i }))
}

export function continueWithGoogleButton(page: Page) {
	return page
		.getByTestId("continue-with-google")
		.or(page.getByRole("button", { name: /continue with google/i }))
}

/** Login ↔ register switcher on the full-page auth layout (`AuthModeSegment`). */
export function authModeTab(page: Page, mode: "login" | "register") {
	return page.getByRole("tab", { name: mode === "login" ? /^sign in$/i : /^sign up$/i })
}

export async function expectLoginPageReady(page: Page) {
	await expect(page).toHaveURL(/\/login/)
	await page.waitForLoadState("domcontentloaded")
	await expect(loginHeading(page)).toBeVisible()
	await expect(continueWithGoogleButton(page)).toBeVisible()
}

export async function expectRegisterPageReady(page: Page) {
	await expect(page).toHaveURL(/\/register/)
	await page.waitForLoadState("domcontentloaded")
	await expect(registerHeading(page)).toBeVisible()
	await expect(continueWithGoogleButton(page)).toBeVisible()
}

export async function expectLandingPageReady(page: Page) {
	await expect(page).toHaveURL(/\/$/)
	await expect(page.getByRole("link", { name: /^sign in$/i }).first()).toBeVisible()
}

export async function expectProtectedRouteRedirectsHome(page: Page, path: string) {
	await page.goto(path)
	await expect(page).toHaveURL(/\/$/)
	await expect(page.getByRole("link", { name: /^sign in$/i }).first()).toBeVisible()
}
