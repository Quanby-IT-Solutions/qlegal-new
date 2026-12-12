import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const toastError = vi.fn()
const launch = vi.fn()
const viewport = vi.hoisted(() => ({ mobile: false }))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => viewport.mobile,
}))

vi.mock("sonner", () => ({
	toast: {
		message: vi.fn(),
		error: (...args: unknown[]) => toastError(...args),
		success: vi.fn(),
		loading: vi.fn(),
		dismiss: vi.fn(),
	},
}))

vi.mock("@tanstack/react-query", async () => {
	const actual =
		await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query")
	return { ...actual, useQueryClient: () => ({}) }
})

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	syncAuthProfileCaches: vi.fn(),
	useAuthProfileMeQuery: () => ({
		data: { identityStatus: "unverified", firstName: "Ana", lastName: "Cruz" },
		refetch: () => Promise.resolve({ data: { identityStatus: "rejected" } }),
	}),
}))

vi.mock("@/features/onboarding/api/onboarding.hooks", () => ({
	useHypervergeSdkConfigQuery: () => ({ data: undefined }),
	useStartHypervergeAttemptMutation: () => ({
		mutateAsync: () =>
			Promise.resolve({
				sdkToken: "token",
				appId: "app",
				workflowId: "workflow",
				transactionId: "txn_1",
				sdkVersion: null,
			}),
		isPending: false,
	}),
	useSyncHypervergeSdkCallbackMutation: () => ({
		mutateAsync: () => Promise.resolve({}),
		isPending: false,
	}),
	useDismissIdentityExpiryNoticeMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
}))

vi.mock("@/features/kyc/lib/kyc-verification-gate", () => ({
	KYC_VERIFICATION_TEMPORARILY_DISABLED: false,
	KYC_VERIFICATION_COMING_SOON_MESSAGE: "Coming soon",
}))

describe("useHyperVergeSdk declined and failed checks", () => {
	beforeEach(() => {
		toastError.mockReset()
		launch.mockReset()
		viewport.mobile = false
		vi.spyOn(document.head, "appendChild").mockImplementation(node => {
			queueMicrotask(() => (node as HTMLScriptElement).onload?.(new Event("load")))
			return node
		})
		window.HyperKycConfig = class {} as unknown as typeof window.HyperKycConfig
		window.HyperKYCModule = { launch }
	})

	afterEach(() => {
		vi.restoreAllMocks()
		delete window.HyperKycConfig
		delete window.HyperKYCModule
	})

	async function finishWith(status: string) {
		launch.mockImplementation(
			(_config: unknown, callback: (result: { status: string }) => void) => {
				callback({ status })
				return Promise.resolve()
			}
		)
		const { useHyperVergeSdk } = await import("./use-hyperverge-sdk")
		const { result } = renderHook(() => useHyperVergeSdk())
		await act(async () => {
			await result.current.launch()
		})
		return result
	}

	it("shows the declined message in the flow's error text on phones", async () => {
		viewport.mobile = true
		const result = await finishWith("auto_declined")

		await waitFor(() => expect(result.current.error).toBe("Verification was declined."))
		expect(toastError).toHaveBeenCalled()
	})

	it("shows the failure message in the flow's error text on phones", async () => {
		viewport.mobile = true
		const result = await finishWith("error")

		await waitFor(() =>
			expect(result.current.error).toBe("Something went wrong during verification.")
		)
	})

	it("adds no inline error on desktop", async () => {
		const result = await finishWith("auto_declined")

		await waitFor(() => expect(toastError).toHaveBeenCalled())
		expect(result.current.error).toBeNull()
	})
})
