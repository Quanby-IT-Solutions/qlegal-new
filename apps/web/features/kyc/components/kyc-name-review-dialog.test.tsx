import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { KycNameReviewDialog } from "@/features/kyc/components/kyc-name-review-dialog"

const mutateAsync = vi.fn()
const refetch = vi.fn()
let profileMeData: Partial<UserProfile> | undefined

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: profileMeData,
		refetch,
	}),
}))

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useUpdateAuthProfileMutation: () => ({
		mutateAsync,
		isPending: false,
	}),
}))

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}))

function profile(overrides: Partial<UserProfile> = {}): Partial<UserProfile> {
	return {
		firstName: "Jane",
		middleName: "Marie",
		lastName: "Doe",
		nameSuffix: "Jr.",
		kycNameReviewRequired: true,
		kycNameCaptureSettled: true,
		...overrides,
	}
}

describe("KycNameReviewDialog", () => {
	beforeEach(() => {
		mutateAsync.mockReset()
		mutateAsync.mockResolvedValue(undefined)
		refetch.mockReset()
		profileMeData = undefined
	})

	it("shows a reading state until the captured name settles", () => {
		profileMeData = profile({ kycNameCaptureSettled: false })
		render(<KycNameReviewDialog />)

		expect(screen.getByText(/used on documents you notarize/i)).toBeInTheDocument()
		expect(screen.queryByText(/automatic reading can miss a letter/i)).toBeNull()
		expect(screen.getByRole("status")).toHaveTextContent("Reading the name from your ID…")
		expect(screen.queryByLabelText("First name")).toBeNull()
		expect(screen.queryByRole("button", { name: /this name is correct|save name/i })).toBeNull()
	})

	it("prefills the captured name and confirms it without edits", async () => {
		const user = userEvent.setup()
		profileMeData = profile()
		render(<KycNameReviewDialog />)

		expect(screen.getByLabelText("First name")).toHaveValue("Jane")
		expect(screen.getByLabelText("Middle name")).toHaveValue("Marie")
		expect(screen.getByLabelText("Last name")).toHaveValue("Doe")

		await user.click(screen.getByRole("button", { name: "This name is correct" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			firstName: "Jane",
			middleName: "Marie",
			lastName: "Doe",
			suffix: "Jr.",
		})
	})

	it("saves a corrected name", async () => {
		const user = userEvent.setup()
		profileMeData = profile()
		render(<KycNameReviewDialog />)

		await user.clear(screen.getByLabelText("Last name"))
		await user.type(screen.getByLabelText("Last name"), "Cruz")

		await user.click(screen.getByRole("button", { name: "Save name" }))

		expect(mutateAsync).toHaveBeenCalledWith({
			firstName: "Jane",
			middleName: "Marie",
			lastName: "Cruz",
			suffix: "Jr.",
		})
	})
})
