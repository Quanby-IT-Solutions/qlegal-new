import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EnpSessionPolicyNotice, QuoteClientNotice } from "./quote-client-notice"

describe("EnpSessionPolicyNotice", () => {
	it("states the platform cancellation policy, then the ENP policy heading", () => {
		render(<EnpSessionPolicyNotice enpName="Atty. Cruz" />)

		expect(
			screen.getByText(
				"Once payment has been made, the platform fee and applicable eDST fees are non-refundable. Notarial service fees are also non-refundable; however, you may reschedule your appointment or choose another service offered by your ENP and apply your payment toward the new booking. Check the Payment Instructions & Policy of the ENP when you Review Quote."
			)
		).toBeVisible()
		expect(screen.getByText("Atty. Cruz's payment & cancellation policy")).toBeVisible()
		expect(screen.getByText(/1 Qredit \(PHP 50\)/i)).toBeVisible()
	})

	it("shows the ENP policy under the platform notice when one is saved", () => {
		render(
			<QuoteClientNotice
				feeRequired={false}
				enpName="Atty. Cruz"
				enpPolicy="Cancel 24 hours ahead for a full courtesy reschedule."
			/>
		)

		expect(
			screen.getByText(/platform fee and applicable eDST fees are non-refundable/i)
		).toBeVisible()
		expect(screen.getByText("Cancel 24 hours ahead for a full courtesy reschedule.")).toBeVisible()
		expect(screen.queryByText(/1 Qredit \(PHP 50\)/i)).not.toBeInTheDocument()
	})
})
