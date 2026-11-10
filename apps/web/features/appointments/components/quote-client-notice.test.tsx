import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EnpSessionPolicyNotice, QuoteClientNotice } from "./quote-client-notice"

describe("EnpSessionPolicyNotice", () => {
	it("says only consumed Qredits are non-refundable, then the in-session cancellation rule", () => {
		render(<EnpSessionPolicyNotice enpName="Atty. Cruz" />)

		expect(screen.getByText(/only Qredits already consumed in a transaction are/i)).toBeVisible()
		expect(screen.getByText(/eDST fees are non-refundable/i)).toBeVisible()
		expect(screen.getByText("Atty. Cruz's payment & cancellation policy")).toBeVisible()
		expect(screen.getByText(/first cancellation during a notarization session is free/i)).toBeVisible()
	})

	it("shows the ENP policy under the platform notice when one is saved", () => {
		render(
			<QuoteClientNotice
				feeRequired={false}
				enpName="Atty. Cruz"
				enpPolicy="Cancel 24 hours ahead for a full courtesy reschedule."
			/>
		)

		expect(screen.getByText(/eDST fees are non-refundable/i)).toBeVisible()
		expect(screen.getByText("Cancel 24 hours ahead for a full courtesy reschedule.")).toBeVisible()
		expect(
			screen.queryByText(/first cancellation during a notarization session is free/i)
		).not.toBeInTheDocument()
	})
})
