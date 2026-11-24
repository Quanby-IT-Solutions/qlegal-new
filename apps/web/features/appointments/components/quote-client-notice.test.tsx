import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EnpSessionPolicyNotice, QuoteClientNotice } from "./quote-client-notice"

describe("EnpSessionPolicyNotice", () => {
	it("states the platform cancellation policy, then the ENP policy heading", () => {
		render(<EnpSessionPolicyNotice enpName="Atty. Cruz" />)

		expect(
			screen.getByText(
				"Paid platform fees, applicable eDST, and notarial service fees are non-refundable. You may reschedule or apply your service payment to another booking with the same ENP. Review your ENP's Payment Instructions & Policy in Review Quote."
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
			screen.getByText(
				/Paid platform fees, applicable eDST, and notarial service fees are non-refundable/i
			)
		).toBeVisible()
		expect(screen.getByText("Cancel 24 hours ahead for a full courtesy reschedule.")).toBeVisible()
		expect(screen.queryByText(/1 Qredit \(PHP 50\)/i)).not.toBeInTheDocument()
	})
})
