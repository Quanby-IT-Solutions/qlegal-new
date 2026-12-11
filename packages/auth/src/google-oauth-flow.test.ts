import type * as BetterAuth from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { afterEach, expect, it, vi } from "vitest"

import { clearAuthLifecycleHandlers, createAuth, setAuthLifecycleHandlers } from "./config.js"

vi.mock("better-auth", async importOriginal => {
	const actual = await importOriginal<typeof BetterAuth>()
	return {
		...actual,
		betterAuth: (options: Parameters<typeof actual.betterAuth>[0]) =>
			actual.betterAuth({
				...options,
				database: memoryAdapter({ user: [], account: [], session: [], verification: [] }),
				socialProviders: {
					google: { clientId: "test.apps.googleusercontent.com", clientSecret: "test-secret" },
				},
			}),
	}
})
vi.mock("@repo/db/client", () => ({
	createDBClient: () => ({
		update: () => ({ set: () => ({ where: async () => undefined }) }),
		select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
	}),
}))
vi.mock("./claim-pending-sub-org-admin.js", () => ({
	claimPendingSubOrgAdminInvite: async () => undefined,
}))
vi.mock("./mfa-requirement.js", () => ({
	isEmailMfaRequiredForUser: async () => true,
	getEmailMfaDefaultEnabled: async () => true,
}))

afterEach(clearAuthLifecycleHandlers)
it("provisions during a real Google callback before MFA verification", async () => {
	const auth = createAuth()
	const handler = vi.fn()
	setAuthLifecycleHandlers({ onGoogleSignUp: handler })
	const ctx = await auth.$context
	const google = ctx.socialProviders.find(provider => provider.id === "google")!
	google.validateAuthorizationCode = async () => ({
		idToken: "fresh-google-token",
		accessToken: "test-access-token",
	})
	google.getUserInfo = async () => ({
		user: { id: "google-subject", email: "new@example.com", name: "Person", emailVerified: true },
		data: {},
	})
	const start = await auth.api.signInSocial({
		body: { provider: "google", callbackURL: "http://localhost:3001/dashboard" },
		returnHeaders: true,
	})
	const state = new URL(start.response.url!).searchParams.get("state")!
	const cookie = start.headers
		.getSetCookie()
		.map(value => value.split(";")[0])
		.join("; ")
	const result = await auth.api.callbackOAuth({
		params: { id: "google" },
		query: { code: "test-code", state },
		headers: new Headers({ cookie }),
		asResponse: true,
	})
	expect(result.status).toBe(302)
	expect(result.headers.get("location")).toBe("http://localhost:3001/dashboard")
	await Promise.resolve()
	expect(handler).toHaveBeenCalledTimes(1)
	expect(handler).toHaveBeenCalledWith({
		user: expect.objectContaining({ email: "new@example.com" }),
		googleIdToken: "fresh-google-token",
	})
	const second = await auth.api.signInSocial({
		body: { provider: "google", callbackURL: "http://localhost:3001/dashboard" },
		returnHeaders: true,
	})
	const secondState = new URL(second.response.url!).searchParams.get("state")!
	const secondCookie = second.headers
		.getSetCookie()
		.map(value => value.split(";")[0])
		.join("; ")
	await auth.api.callbackOAuth({
		params: { id: "google" },
		query: { code: "new-test-code", state: secondState },
		headers: new Headers({ cookie: secondCookie }),
		asResponse: true,
	})
	await Promise.resolve()
	expect(handler).toHaveBeenCalledTimes(2)
})

it("dispatches manual signup provisioning before MFA verification", async () => {
	const auth = createAuth()
	const handler = vi.fn()
	setAuthLifecycleHandlers({ onEmailSignUp: handler })
	const password = "Signup-test-password-42!"
	const result = await auth.api.signUpEmail({
		body: {
			name: "Manual Signup",
			email: "manual@example.com",
			password,
			// Runtime body schema accepts this field; the generated call type does not list it.
			mobileNumber: "09171234567",
		} as { name: string; email: string; password: string },
	})
	await Promise.resolve()
	expect(result.user.email).toBe("manual@example.com")
	expect(handler).toHaveBeenCalledTimes(1)
	expect(handler).toHaveBeenCalledWith({
		user: expect.objectContaining({ id: result.user.id, email: "manual@example.com" }),
		password,
		signupSource: null,
	})
})
