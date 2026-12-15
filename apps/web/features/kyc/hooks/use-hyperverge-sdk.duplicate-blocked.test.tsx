import { act, renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import {
	IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION,
	IDENTITY_DUPLICATE_BLOCKED_TITLE,
} from "@/features/kyc/lib/identity-reverification-copy"

const toastMessage = vi.fn()
const toastError = vi.fn()
const refetchProfile = vi.fn()
const syncAuthProfileCaches = vi.fn()
const startMutateAsync = vi.fn()
const onComplete = vi.fn()

let profileData: Pick<UserProfile, "identityStatus" | "identityReviewReason"> = {
	identityStatus: "unverified",
	identityReviewReason: null,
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
	const actual =
		await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query")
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

describe("useHyperVergeSdk duplicate identity block", () => {
	beforeEach(() => {
		toastMessage.mockReset()
		toastError.mockReset()
		refetchProfile.mockReset()
		syncAuthProfileCaches.mockReset()
		startMutateAsync.mockReset()
		onComplete.mockReset()
		profileData = { identityStatus: "unverified", identityReviewReason: null }
		refetchProfile.mockResolvedValue({ data: profileData })
	})

	it("does not start verification when the profile is already blocked as a duplicate", async () => {
		profileData = { identityStatus: "rejected", identityReviewReason: "dedupe_match" }

		const { useHyperVergeSdk } = await import("./use-hyperverge-sdk")
		const { result } = renderHook(() => useHyperVergeSdk({ onComplete }))

		await act(async () => {
			await result.current.launch()
		})

		expect(startMutateAsync).not.toHaveBeenCalled()
		expect(toastError).toHaveBeenCalledWith(
			IDENTITY_DUPLICATE_BLOCKED_TITLE,
			expect.objectContaining({ description: IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION })
		)
		expect(onComplete).toHaveBeenCalledWith("blocked")
		expect(result.current.error).toBe(IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION)
	})

	it("shows Identity already registered when start refuses a duplicate-blocked account", async () => {
		startMutateAsync.mockRejectedValue(new Error(IDENTITY_DUPLICATE_BLOCKED_TITLE))
		refetchProfile.mockResolvedValue({
			data: { identityStatus: "rejected", identityReviewReason: "dedupe_match" },
		})

		const { useHyperVergeSdk } = await import("./use-hyperverge-sdk")
		const { result } = renderHook(() => useHyperVergeSdk({ onComplete }))

		await act(async () => {
			await result.current.launch()
		})

		await waitFor(() => {
			expect(toastError).toHaveBeenCalledWith(
				IDENTITY_DUPLICATE_BLOCKED_TITLE,
				expect.objectContaining({ description: IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION })
			)
		})
		expect(startMutateAsync).toHaveBeenCalledTimes(1)
		expect(refetchProfile).toHaveBeenCalled()
		expect(toastMessage).not.toHaveBeenCalled()
		expect(onComplete).toHaveBeenCalledWith("blocked")
		expect(result.current.error).toBe(IDENTITY_DUPLICATE_BLOCKED_DESCRIPTION)
	})
})
