import { beforeEach, describe, expect, it, vi } from "vitest"

import { navigateAfterAuth } from "./navigate-after-auth"

const mocks = vi.hoisted(() => ({
	authProfileMe: vi.fn(),
	flushPartnerReferral: vi.fn(),
	recoverInvalidPlatformSession: vi.fn(),
	replace: vi.fn(),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		getSession: vi.fn(),
	},
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		authProfile: {
			me: mocks.authProfileMe,
		},
	},
}))

vi.mock("@/features/partner-connect/lib/partner-referral", () => ({
	flushPartnerReferral: mocks.flushPartnerReferral,
}))

vi.mock("./recover-invalid-platform-session", () => ({
	recoverInvalidPlatformSession: mocks.recoverInvalidPlatformSession,
}))

describe("navigateAfterAuth", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.flushPartnerReferral.mockResolvedValue(undefined)
		mocks.recoverInvalidPlatformSession.mockResolvedValue(undefined)
	})

	it("cleans up an invalid platform session instead of navigating to dashboard", async () => {
		const error = { status: 401 }
		mocks.authProfileMe.mockRejectedValue(error)
		const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)

		await expect(navigateAfterAuth({ replace: mocks.replace } as never)).rejects.toBe(error)

		expect(mocks.recoverInvalidPlatformSession).toHaveBeenCalledWith({
			redirectToLogin: false,
		})
		expect(mocks.flushPartnerReferral).not.toHaveBeenCalled()
		expect(mocks.replace).not.toHaveBeenCalled()

		consoleError.mockRestore()
	})
})
