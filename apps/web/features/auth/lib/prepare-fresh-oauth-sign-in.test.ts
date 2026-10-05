import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
	signOut: vi.fn(),
	clearBetterAuthBrowserState: vi.fn(),
	notify: vi.fn(),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	platformAuthFetchOptions: () => ({ headers: { "x-qlegal-platform-id": "notarioph" } }),
	authClient: {
		signOut: mocks.signOut,
		$store: {
			notify: mocks.notify,
		},
	},
}))

vi.mock("@/features/auth/lib/clear-better-auth-cookies", () => ({
	clearBetterAuthBrowserState: mocks.clearBetterAuthBrowserState,
}))

describe("prepareFreshAuthSignIn", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.signOut.mockResolvedValue({ data: null, error: null })
		vi.resetModules()
	})

	it("coalesces concurrent cleanup calls into a single signOut", async () => {
		let resolveSignOut: (() => void) | undefined
		mocks.signOut.mockImplementation(
			() =>
				new Promise(resolve => {
					resolveSignOut = () => resolve({ data: null, error: null })
				})
		)

		const { prepareFreshAuthSignIn } = await import("./prepare-fresh-oauth-sign-in")

		const first = prepareFreshAuthSignIn()
		const second = prepareFreshAuthSignIn()

		expect(mocks.signOut).toHaveBeenCalledTimes(1)

		resolveSignOut?.()
		await Promise.all([first, second])

		expect(mocks.signOut).toHaveBeenCalledTimes(1)
		expect(mocks.clearBetterAuthBrowserState).toHaveBeenCalledTimes(1)
	})
})
