import { expect, request, test } from "@playwright/test"

import { clearSessionMfaForEmail } from "../clear-session-mfa"
import { cookiesForWebOrigin } from "../cookies-for-web-origin"
import { ensureE2eClientReady } from "../ensure-e2e-client"
import { expectLoginPageReady, loginHeading } from "./auth-helpers"

// All tests in this file run with stored auth session (chromium-authenticated project)

test.describe("authenticated home page", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/")
	})

	test("shows the signed-in state", async ({ page }) => {
		await expect(page.getByRole("link", { name: /go to dashboard/i })).toBeVisible()
		await expect(page.getByText(/you're signed in/i)).toBeVisible()
	})

	test("shows dashboard CTA in the hero instead of Get started", async ({ page }) => {
		const hero = page.locator("section").first()
		await expect(hero.getByRole("link", { name: /go to dashboard/i })).toBeVisible()
		await expect(hero.getByRole("link", { name: /^get started$/i })).toHaveCount(0)
	})

	test("login page is reachable when already authenticated", async ({ page }) => {
		await page.goto("/login")
		await expect(page).toHaveURL(/\/login/)
		await expect(loginHeading(page)).toBeVisible()
	})

	test("logout returns to logged-out state", async ({ page }) => {
		// Important: this suite uses a shared `storageState` file. Clicking Logout invalidates the
		// session token server-side, which can make other authenticated tests flaky when run in parallel.
		// Refresh the session token for THIS test only before logging out.
		const authApi = process.env.E2E_AUTH_API_URL ?? "http://localhost:3000/api/v1/auth/"
		const webOrigin = process.env.BASE_URL ?? "http://localhost:3001"
		const testEmail = process.env.E2E_TEST_EMAIL ?? "test@gmail.com"
		const testPassword = process.env.E2E_TEST_PASSWORD ?? "Password123"

		const api = await request.newContext({
			baseURL: authApi,
			extraHTTPHeaders: {
				"Content-Type": "application/json",
				"Origin": webOrigin,
			},
		})

		await api.post("sign-in/email", { data: { email: testEmail, password: testPassword } })
		await clearSessionMfaForEmail(testEmail)
		const { cookies } = await api.storageState()
		await ensureE2eClientReady({ email: testEmail })
		await page.context().addCookies(cookiesForWebOrigin(cookies, webOrigin))
		await api.dispose()

		await page.goto("/dashboard")
		await page.locator("header button.rounded-full").click()
		await page.getByRole("menuitem", { name: /sign out/i }).click()
		await expectLoginPageReady(page)

		await page.goto("/dashboard")
		await expect(page).not.toHaveURL(/\/dashboard/)
	})
})

test.describe("authenticated dashboard", () => {
	test("is accessible without redirect", async ({ page }) => {
		await page.goto("/dashboard")
		await expect(page).toHaveURL(/\/dashboard/)
	})

	test("shows the Dashboard page heading", async ({ page }) => {
		await page.goto("/dashboard")
		await expect(page.getByRole("heading", { name: /^dashboard$/i })).toBeVisible()
	})
})

test.describe("authenticated client workflow entry points", () => {
	test("shows the empty Book Appointment workspace", async ({ page }) => {
		await page.goto("/book-appointments")

		await expect(page.getByRole("heading", { name: /book appointment/i })).toBeVisible()
		await expect(page.getByRole("tab", { name: /uploads/i })).toBeVisible()
		await expect(page.getByText(/no review requests yet/i)).toBeVisible()
	})

	test("shows the empty appointments state", async ({ page }) => {
		await page.goto("/book-appointments?tab=appointments")

		await expect(page.getByText(/no appointments yet/i)).toBeVisible()
	})

	test("redirects legacy appointment routes to the client workspace", async ({ page }) => {
		await page.goto("/appointments")

		await expect(page).toHaveURL(/\/book-appointments\?tab=appointments/)
	})

	test("shows the empty messaging workspace", async ({ page }) => {
		await page.goto("/messages")

		await expect(page.getByText(/^messages$/i).first()).toBeVisible()
		await expect(page.getByText(/no conversations yet/i)).toBeVisible()
		await expect(page.getByText("Select a conversation", { exact: true })).toBeVisible()
	})

	test("redirects completed client onboarding to the dashboard", async ({ page }) => {
		await page.goto("/onboarding")

		await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 })
	})

	test("denies client access to the ENP registry", async ({ page }) => {
		await page.goto("/registry")

		await expect(page.getByRole("heading", { name: /access restricted/i })).toBeVisible()
		await expect(page.getByText(/electronic notarial book/i)).toBeVisible()
	})

	test("denies client access to admin payments", async ({ page }) => {
		await page.goto("/admin/payments")

		await expect(page.getByRole("heading", { name: /access denied/i })).toBeVisible()
		await expect(page.getByRole("link", { name: /return to dashboard/i })).toBeVisible()
	})
})

test.describe("authenticated session page", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/session")
	})

	test("loads without redirecting to login", async ({ page }) => {
		await expect(page).toHaveURL(/\/session/)
	})

	test("displays session information", async ({ page }) => {
		await expect(page.getByText("Server Session")).toBeVisible()
		await expect(page.getByText("Client Session")).toBeVisible()
	})

	test("server session is not null", async ({ page }) => {
		// Session JSON is rendered inside a <pre> in the Server Session card.
		await expect(page.locator("pre").first()).not.toContainText('"null"')
	})

	test("server session includes user email", async ({ page }) => {
		const testEmail = process.env.E2E_TEST_EMAIL ?? "test@gmail.com"
		await expect(page.locator("pre").first()).toContainText(testEmail)
	})
})

test.describe("authenticated todos example", () => {
	test("shows the todos API example docs page", async ({ page }) => {
		await page.goto("/examples/todos")
		await expect(page.getByText(/todos api example/i)).toBeVisible()
		await expect(page.getByRole("link", { name: /go to dashboard/i })).toBeVisible()
	})
})
