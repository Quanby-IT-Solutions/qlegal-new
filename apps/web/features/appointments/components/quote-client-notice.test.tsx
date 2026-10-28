import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"

import { EnpSessionPolicyNotice, QuoteClientNotice } from "./quote-client-notice"

describe("EnpSessionPolicyNotice", () => {
	it("names the facility and eDST as non-refundable, then the four-hour default", () => {
		render(<EnpSessionPolicyNotice enpName="Atty. Cruz" />)

		expect(
			screen.getByText(
				new RegExp(`${brand.notarialFacility} and eDST fees are strictly non-refundable`)
			)
		).toBeVisible()
		expect(screen.getByText("Atty. Cruz's payment & cancellation policy")).toBeVisible()
		expect(
			screen.getByText(/at least four \(4\) hours before your scheduled appointment/i)
		).toBeVisible()
	})

	it("shows the ENP policy under the platform notice when one is saved", () => {
		render(
			<QuoteClientNotice
				feeRequired={false}
				enpName="Atty. Cruz"
				enpPolicy="Cancel 24 hours ahead for a full courtesy reschedule."
			/>
		)

		expect(screen.getByText(/eDST fees are strictly non-refundable/i)).toBeVisible()
		expect(screen.getByText("Cancel 24 hours ahead for a full courtesy reschedule.")).toBeVisible()
		expect(
			screen.queryByText(/at least four \(4\) hours before your scheduled appointment/i)
		).not.toBeInTheDocument()
	})
})
