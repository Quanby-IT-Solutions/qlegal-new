import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { ProfileKycRequiredDialog } from "@/features/kyc/components/profile-kyc-required-dialog"

const launchHyperverge = vi.fn()
const onOpenChange = vi.fn()
const onVerified = vi.fn()
let hypervergeOnComplete: ((status: string) => void) | undefined
let profileMeData: Partial<UserProfile> | undefined

vi.mock("@/features/kyc/hooks/use-hyperverge-sdk", () => ({
	useHyperVergeSdk: (options?: { onComplete?: (status: string) => void }) => {
		hypervergeOnComplete = options?.onComplete
		return {
			error: null,
			isLoading: false,
			launch: launchHyperverge,
		}
	},
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: profileMeData,
		refetch: vi.fn(),
	}),
}))

describe("ProfileKycRequiredDialog", () => {
	beforeEach(() => {
		launchHyperverge.mockReset()
		onOpenChange.mockReset()
		onVerified.mockReset()
		hypervergeOnComplete = undefined
		profileMeData = undefined
	})

	it("closes and continues apply when HyperVerge reports success", async () => {
		const user = userEvent.setup()
		render(
			<ProfileKycRequiredDialog
				open
				onOpenChange={onOpenChange}
				profile={{ role: "client" }}
				context="applyEnp"
				onVerified={onVerified}
			/>
		)

		await user.click(screen.getByRole("button", { name: /verify identity/i }))
		expect(launchHyperverge).toHaveBeenCalledTimes(1)

		hypervergeOnComplete?.("auto_approved")

		expect(onOpenChange).toHaveBeenCalledWith(false)
		expect(onVerified).toHaveBeenCalledTimes(1)
	})

	it("does not offer Verify identity when the identity is already registered", () => {
		profileMeData = {
			identityStatus: "rejected",
			identityReviewReason: "dedupe_match",
			identityBlockedReference: "HV-REF",
		}
		render(
			<ProfileKycRequiredDialog
				open
				onOpenChange={onOpenChange}
				profile={{ role: "client" }}
				context="applyEnp"
				onVerified={onVerified}
			/>
		)

		expect(screen.queryByRole("button", { name: /verify identity/i })).toBeNull()
		expect(screen.getByText(/already registered to another/i)).toBeInTheDocument()
		expect(screen.getByText("HV-REF")).toBeInTheDocument()
		expect(launchHyperverge).not.toHaveBeenCalled()
	})

	it("shows an in-progress state instead of a start button while verification is pending", () => {
		profileMeData = { identityStatus: "pending", identityReviewReason: null }
		render(
			<ProfileKycRequiredDialog
				open
				onOpenChange={onOpenChange}
				profile={{ role: "client" }}
				context="applyEnp"
				onVerified={onVerified}
			/>
		)

		expect(screen.queryByRole("button", { name: /verify identity/i })).toBeNull()
		expect(screen.getByRole("button", { name: /verification in progress/i })).toBeDisabled()
		expect(launchHyperverge).not.toHaveBeenCalled()
	})

	it("closes when live profile becomes verified", async () => {
		const { rerender } = render(
			<ProfileKycRequiredDialog
				open
				onOpenChange={onOpenChange}
				profile={{ role: "client" }}
				context="applyEnp"
				onVerified={onVerified}
			/>
		)

		profileMeData = { identityStatus: "verified" }
		rerender(
			<ProfileKycRequiredDialog
				open
				onOpenChange={onOpenChange}
				profile={{ role: "client" }}
				context="applyEnp"
				onVerified={onVerified}
			/>
		)

		await waitFor(() => {
			expect(onOpenChange).toHaveBeenCalledWith(false)
			expect(onVerified).toHaveBeenCalledTimes(1)
		})
	})
})
