import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { LobbyGuestKycCheck } from "@/features/appointments/components/lobby-guest-kyc-check"

const launchHyperverge = vi.fn()
let profileData: Partial<UserProfile> | undefined

vi.mock("@/features/kyc/hooks/use-hyperverge-sdk", () => ({
	useHyperVergeSdk: () => ({
		error: null,
		isLoading: false,
		launch: launchHyperverge,
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		get data() {
			return profileData
		},
		isLoading: false,
		refetch: vi.fn(),
	}),
}))

describe("LobbyGuestKycCheck", () => {
	beforeEach(() => {
		launchHyperverge.mockReset()
		profileData = { identityStatus: "unverified", identityReviewReason: null }
	})

	it("offers HyperVerge verification when identity is not on file", () => {
		render(<LobbyGuestKycCheck onVerifiedChange={vi.fn()} />)
		expect(
			screen.getByRole("button", { name: /verify identity with hyperverge/i })
		).toBeInTheDocument()
	})

	it("does not offer a new verification when the identity is already registered", () => {
		profileData = {
			identityStatus: "rejected",
			identityReviewReason: "dedupe_match",
			identityBlockedReference: "HV-REF",
		}

		render(<LobbyGuestKycCheck onVerifiedChange={vi.fn()} />)

		expect(
			screen.queryByRole("button", { name: /verify identity with hyperverge/i })
		).not.toBeInTheDocument()
		expect(screen.getByText(/already registered to another/i)).toBeInTheDocument()
		expect(screen.getByText("HV-REF")).toBeInTheDocument()
	})
})
