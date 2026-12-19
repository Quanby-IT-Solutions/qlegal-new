import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { TermsIdentityVerificationSection } from "@/features/kyc/components/terms-identity-verification-section"

const launchHyperverge = vi.fn()
const workflowFlagsRefetch = vi.fn()
let workflowFlagsData: { workflowFlags: string[] } = { workflowFlags: [] }
let workflowFlagsLoading = false
let profileData: Pick<UserProfile, "identityStatus" | "identityReviewReason"> | undefined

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
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/kyc/hooks/use-pending-identity-status-refresh", () => ({
	usePendingIdentityStatusRefresh: vi.fn(),
}))

vi.mock("@/features/kyc/api/identity-workflow-flags.hooks", () => ({
	useIdentityLatestWorkflowFlagsQuery: () => ({
		get data() {
			return workflowFlagsData
		},
		get isLoading() {
			return workflowFlagsLoading
		},
		refetch: workflowFlagsRefetch,
	}),
}))

describe("TermsIdentityVerificationSection", () => {
	beforeEach(() => {
		launchHyperverge.mockReset()
		workflowFlagsRefetch.mockReset()
		workflowFlagsData = { workflowFlags: [] }
		workflowFlagsLoading = false
		profileData = undefined
	})

	it("shows Start verification when identity is unverified", () => {
		render(<TermsIdentityVerificationSection initialIdentityStatus="unverified" role="client" />)
		expect(screen.getByRole("button", { name: /start verification/i })).toBeInTheDocument()
	})

	it("hides Start verification when identity is verified", () => {
		render(<TermsIdentityVerificationSection initialIdentityStatus="verified" role="client" />)
		expect(screen.queryByRole("button", { name: /start verification/i })).not.toBeInTheDocument()
		expect(screen.getByText("Verified")).toBeInTheDocument()
	})

	it("prefers a live verified profile over a stale unverified bootstrap status", () => {
		profileData = { identityStatus: "verified" }
		const onIdentityStatusChange = vi.fn()

		render(
			<TermsIdentityVerificationSection
				initialIdentityStatus="unverified"
				role="client"
				onIdentityStatusChange={onIdentityStatusChange}
			/>
		)

		expect(screen.queryByRole("button", { name: /start verification/i })).not.toBeInTheDocument()
		expect(screen.getByText("Verified")).toBeInTheDocument()
		expect(onIdentityStatusChange).toHaveBeenCalledWith("verified")
	})

	it("hides Start verification while the verification awaits review", () => {
		render(<TermsIdentityVerificationSection initialIdentityStatus="pending" role="client" />)
		expect(screen.queryByRole("button", { name: /start verification/i })).not.toBeInTheDocument()
		expect(screen.getByText("In progress")).toBeInTheDocument()
		expect(screen.getByText(/being reviewed/i)).toBeInTheDocument()
		expect(screen.getByText(/within a few minutes during business hours/i)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /chat with support/i })).toBeInTheDocument()
	})

	it("does not offer Try again when identity is already registered to another account", () => {
		profileData = { identityStatus: "rejected", identityReviewReason: "dedupe_match" }

		render(<TermsIdentityVerificationSection initialIdentityStatus="rejected" role="client" />)

		expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /start verification/i })).not.toBeInTheDocument()
		expect(screen.getByText(/already registered to another/i)).toBeInTheDocument()
		expect(screen.getByText("Blocked")).toBeInTheDocument()
	})

	it("still offers Start verification when a decline is not a duplicate identity", () => {
		profileData = { identityStatus: "rejected", identityReviewReason: null }

		render(<TermsIdentityVerificationSection initialIdentityStatus="rejected" role="client" />)

		expect(screen.getByRole("button", { name: /start verification/i })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument()
	})

	it("shows HyperVerge workflow flags when identity is declined", () => {
		workflowFlagsData = {
			workflowFlags: ["Face Match: Face match failed with high confidence"],
		}

		render(<TermsIdentityVerificationSection initialIdentityStatus="rejected" role="client" />)
		expect(screen.getByText(/selfie did not match the photo on your ID/i)).toBeInTheDocument()
		expect(screen.queryByText("Why verification was declined")).not.toBeInTheDocument()
	})
})
