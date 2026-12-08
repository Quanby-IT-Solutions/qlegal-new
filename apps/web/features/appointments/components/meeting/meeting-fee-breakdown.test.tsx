import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { MeetingFeeBreakdown } from "@repo/contracts"

import { MeetingFeeBreakdownView } from "./meeting-fee-breakdown"

const breakdown: MeetingFeeBreakdown = {
	notarialFeePhp: 100,
	qreditsFeePhp: 100,
	processingFeePhp: 0,
	vatPhp: 0,
	totalPhp: 200,
}

describe("meeting fee labels", () => {
	it("shows the consultation ENP fee once, with the unchanged platform fee and total", () => {
		render(<MeetingFeeBreakdownView breakdown={breakdown} isConsultation />)
		expect(screen.getAllByText("ENP Consultation Fee")).toHaveLength(1)
		expect(screen.queryByText(/notarial/i)).not.toBeInTheDocument()
		expect(
			within(screen.getByLabelText("Session fee breakdown")).getAllByText("₱100")
		).toHaveLength(2)
		expect(screen.getByText("Platform fee")).toBeInTheDocument()
		expect(screen.getByText("₱200")).toBeInTheDocument()
	})
	it("keeps the notarial label and amounts for notarization", () => {
		render(<MeetingFeeBreakdownView breakdown={breakdown} />)
		expect(screen.getByText("ENP notarial act fee")).toBeInTheDocument()
		expect(screen.queryByText("ENP Consultation Fee")).not.toBeInTheDocument()
		expect(screen.getByText("₱200")).toBeInTheDocument()
	})
	it("shows no Platform fee for a Certified True Copy quote: the ENP fee is the total (RON-238)", () => {
		render(
			<MeetingFeeBreakdownView
				breakdown={{ ...breakdown, notarialFeePhp: 300, qreditsFeePhp: 0, totalPhp: 300 }}
			/>
		)
		expect(screen.queryByText("Platform fee")).not.toBeInTheDocument()
		expect(
			within(screen.getByLabelText("Session fee breakdown")).getAllByText("₱300")
		).toHaveLength(2)
	})
	it("uses the consultation label for zero-fee billing arrangements too", () => {
		render(
			<MeetingFeeBreakdownView
				breakdown={{ ...breakdown, notarialFeePhp: 0, qreditsFeePhp: 0, totalPhp: 0 }}
				isConsultation
				indicateBillingArrangement
			/>
		)
		expect(screen.getByText("ENP Consultation Fee")).toBeInTheDocument()
		expect(screen.getByText("Billing arrangement")).toBeInTheDocument()
		expect(screen.queryByText(/notarial/i)).not.toBeInTheDocument()
	})
})
