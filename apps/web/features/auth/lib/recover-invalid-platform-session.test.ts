import { beforeEach, describe, expect, it, vi } from "vitest"

import { recoverInvalidPlatformSession } from "./recover-invalid-platform-session"

const mocks = vi.hoisted(() => ({
	signOut: vi.fn(),
	clearBetterAuthBrowserState: vi.fn(),
	replace: vi.fn(),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		signOut: mocks.signOut,
	},
}))

vi.mock("./clear-better-auth-cookies", () => ({
	clearBetterAuthBrowserState: mocks.clearBetterAuthBrowserState,
}))

describe("recoverInvalidPlatformSession", () => {
	beforeEach(() => {
		mocks.signOut.mockReset()
		mocks.clearBetterAuthBrowserState.mockReset()
		mocks.replace.mockReset()
		Object.defineProperty(window, "location", {
			configurable: true,
			value: { replace: mocks.replace },
		})
	})

	it("signs out, clears browser auth state, and redirects to login", async () => {
		mocks.signOut.mockResolvedValue({ data: null, error: null })

		await recoverInvalidPlatformSession()

		expect(mocks.signOut).toHaveBeenCalled()
		expect(mocks.clearBetterAuthBrowserState).toHaveBeenCalled()
		expect(mocks.replace).toHaveBeenCalledWith("/login")
	})

	it("does not reload when already on login", async () => {
		Object.defineProperty(window, "location", {
			configurable: true,
			value: { pathname: "/login", replace: mocks.replace },
		})
		mocks.signOut.mockResolvedValue({ data: null, error: null })

		await recoverInvalidPlatformSession()

		expect(mocks.clearBetterAuthBrowserState).toHaveBeenCalled()
		expect(mocks.replace).not.toHaveBeenCalled()
	})

	it("can skip redirect while cleaning up an invalid session", async () => {
		mocks.signOut.mockResolvedValue({ data: null, error: null })

		await recoverInvalidPlatformSession({ redirectToLogin: false })

		expect(mocks.clearBetterAuthBrowserState).toHaveBeenCalled()
		expect(mocks.replace).not.toHaveBeenCalled()
	})

	it("still clears browser auth state when Better Auth sign-out fails", async () => {
		mocks.signOut.mockRejectedValue(new Error("stale session"))

		await recoverInvalidPlatformSession()

		expect(mocks.clearBetterAuthBrowserState).toHaveBeenCalled()
		expect(mocks.replace).toHaveBeenCalledWith("/login")
	})
})
