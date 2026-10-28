import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER } from "@/features/appointments/components/quote-client-notice"

import { EnpPaymentPolicyCard } from "./enp-payment-policy-card"

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useUpdateAuthProfileMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

describe("EnpPaymentPolicyCard", () => {
	it("shows the four-hour default until the ENP writes a disclosure", async () => {
		const user = userEvent.setup()
		render(<EnpPaymentPolicyCard saved="" />)

		expect(screen.getByText(PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER)).toBeVisible()

		await user.click(screen.getByRole("button", { name: "Edit" }))

		expect(screen.getByLabelText("What clients read before they book")).toHaveAttribute(
			"placeholder",
			PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER
		)
		expect(screen.getByText(/disclosure/i)).toBeVisible()
		expect(screen.getByText(/not a pricing engine/i)).toBeVisible()
	})
})
