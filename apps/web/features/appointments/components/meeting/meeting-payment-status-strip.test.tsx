import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { MeetingPaymentStatus } from "@repo/contracts"

import { MeetingPaymentStatusStrip } from "./meeting-payment-status-strip"

function status(overrides: Partial<MeetingPaymentStatus>): MeetingPaymentStatus {
	return {
		appointmentId: "appt-1",
		required: true,
		paid: false,
		totalFeePhp: 355,
		amountDuePhp: 355,
		status: null,
		paymentIntentId: null,
		qrCode: null,
		checkoutUrl: null,
		breakdown: {
			notarialFeePhp: 100,
			qreditsConsumed: 0,
			qreditsFeePhp: 0,
			convenienceFeePhp: 0,
			processingFeePhp: 0,
			vatPhp: 0,
			totalPhp: 355,
		},
		...overrides,
	}
}

describe("MeetingPaymentStatusStrip", () => {
	it("tells the notary a cash quote is paid in cash", () => {
		render(
			<MeetingPaymentStatusStrip
				role="enp"
				paymentStatus={status({ bookingPaymentMethod: "cash" })}
			/>
		)

		expect(screen.getByText("Cash payment")).toBeInTheDocument()
		expect(screen.getByText(/The client pays you in cash/)).toBeInTheDocument()
		expect(screen.queryByText(/Payment tab/)).not.toBeInTheDocument()
	})

	it("tells the client to pay a cash quote in cash", () => {
		render(
			<MeetingPaymentStatusStrip
				role="client"
				paymentStatus={status({ bookingPaymentMethod: "cash" })}
			/>
		)

		expect(screen.getByText("Pay ₱355 in cash")).toBeInTheDocument()
		expect(screen.queryByText(/Payment tab/)).not.toBeInTheDocument()
	})

	it("keeps the online payment copy for unpaid online quotes", () => {
		render(
			<MeetingPaymentStatusStrip
				role="enp"
				paymentStatus={status({ bookingPaymentMethod: "online" })}
			/>
		)

		expect(screen.getByText("Awaiting client payment")).toBeInTheDocument()
		expect(screen.getByText(/Payment tab on the client's screen/)).toBeInTheDocument()
	})

	it("tells both sides a billed retainer is settled outside the platform", () => {
		const { rerender } = render(
			<MeetingPaymentStatusStrip
				role="enp"
				paymentStatus={status({ bookingPaymentMethod: "billed", paid: true, amountDuePhp: 0 })}
			/>
		)

		expect(screen.getByText("Billing arrangement")).toBeInTheDocument()
		expect(screen.getByText(/settled outside the platform/)).toBeInTheDocument()
		expect(screen.queryByText(/Payment tab/)).not.toBeInTheDocument()
		expect(screen.queryByText("Awaiting client payment")).not.toBeInTheDocument()

		rerender(
			<MeetingPaymentStatusStrip
				role="client"
				paymentStatus={status({ bookingPaymentMethod: "billed", paid: true, amountDuePhp: 0 })}
			/>
		)
		expect(screen.getByText("Billing arrangement")).toBeInTheDocument()
		expect(screen.queryByText(/You can end the session/)).not.toBeInTheDocument()
	})

	it("keeps the received copy after a cash quote is marked paid", () => {
		render(
			<MeetingPaymentStatusStrip
				role="enp"
				paymentStatus={status({ bookingPaymentMethod: "cash", paid: true })}
			/>
		)

		expect(screen.getByText(/Client payment received/)).toBeInTheDocument()
	})
})
