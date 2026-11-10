import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EnpSessionPolicyNotice, QuoteClientNotice } from "./quote-client-notice"

describe("EnpSessionPolicyNotice", () => {
	it("says only consumed Qredits are non-refundable, then the in-session cancellation rule", () => {
		render(<EnpSessionPolicyNotice enpName="Atty. Cruz" />)

		expect(screen.getByText(/Qredits already consumed in a transaction are/i)).toBeVisible()
		expect(screen.getByText(/platform fee and EDST are non-refundable/i)).toBeVisible()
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

		expect(screen.getByText(/platform fee and EDST are non-refundable/i)).toBeVisible()
		expect(screen.getByText("Cancel 24 hours ahead for a full courtesy reschedule.")).toBeVisible()
		expect(screen.queryByText(/1 Qredit \(PHP 50\)/i)).not.toBeInTheDocument()
	})
})
