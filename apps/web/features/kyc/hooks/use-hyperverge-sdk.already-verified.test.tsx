import { act, renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { KYC_ALREADY_VERIFIED_MESSAGE } from "@/features/kyc/lib/identity-reverification-copy"

const toastMessage = vi.fn()
const toastError = vi.fn()
const refetchProfile = vi.fn()
const syncAuthProfileCaches = vi.fn()
const startMutateAsync = vi.fn()
const onComplete = vi.fn()

let profileData: Pick<UserProfile, "identityStatus"> | undefined = {
	identityStatus: "unverified",
}

vi.mock("sonner", () => ({
	toast: {
		message: (...args: unknown[]) => toastMessage(...args),
		error: (...args: unknown[]) => toastError(...args),
		success: vi.fn(),
		loading: vi.fn(),
		dismiss: vi.fn(),
	},
}))

vi.mock("@tanstack/react-query", async () => {
	const actual = await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query")
	return {
		...actual,
		useQueryClient: () => ({}),
	}
})

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	syncAuthProfileCaches: (...args: unknown[]) => syncAuthProfileCaches(...args),
	useAuthProfileMeQuery: () => ({
		get data() {
			return profileData
		},
		refetch: refetchProfile,
	}),
}))

vi.mock("@/features/onboarding/api/onboarding.hooks", () => ({
	useHypervergeSdkConfigQuery: () => ({ data: undefined }),
	useStartHypervergeAttemptMutation: () => ({
		mutateAsync: startMutateAsync,
		isPending: false,
	}),
	useSyncHypervergeSdkCallbackMutation: () => ({
		mutateAsync: vi.fn(),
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

describe("useHyperVergeSdk already-verified heal", () => {
	beforeEach(() => {
		toastMessage.mockReset()
		toastError.mockReset()
		refetchProfile.mockReset()
		syncAuthProfileCaches.mockReset()
		startMutateAsync.mockReset()
		onComplete.mockReset()
		profileData = { identityStatus: "unverified" }
	})

	it("refetches profile and clears the stuck error when start says already verified", async () => {
		startMutateAsync.mockRejectedValue(new Error(KYC_ALREADY_VERIFIED_MESSAGE))
		refetchProfile.mockResolvedValue({
			data: { identityStatus: "verified" } satisfies Pick<UserProfile, "identityStatus">,
		})

		const { useHyperVergeSdk } = await import("./use-hyperverge-sdk")
		const { result } = renderHook(() => useHyperVergeSdk({ onComplete }))

		await act(async () => {
			await result.current.launch()
		})

		await waitFor(() => {
			expect(refetchProfile).toHaveBeenCalled()
		})
		expect(syncAuthProfileCaches).toHaveBeenCalled()
		expect(toastError).not.toHaveBeenCalled()
		expect(toastMessage).toHaveBeenCalledWith(
			"Identity already verified",
			expect.objectContaining({
				description: expect.stringMatching(/continue/i),
			})
		)
		expect(onComplete).toHaveBeenCalledWith("auto_approved")
		expect(result.current.error).toBeNull()
	})
})
