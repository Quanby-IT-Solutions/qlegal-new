import * as React from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { BookingQuotePaymentContent } from "./booking-quote-payment-content"

const mutate = vi.fn()

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAcceptBookingQuoteMutation: () => ({ mutate, isPending: false }),
	useAppointmentQuery: () => ({ data: undefined }),
	useBookingQuotePaymentStatusQuery: () => ({
		data: { totalFeePhp: 1500, billingArrangement: { termsDays: 30 } },
	}),
}))

vi.mock("./booking-quote-payment-panel", () => ({
	BookingQuotePaymentPanel: () => <div>E-invoice panel</div>,
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function appointment(overrides: Partial<Appointment> = {}): Appointment {
	return {
		id: "apt-1",
		status: "awaiting_client",
		sessionMode: "remote",
		enpName: "Atty. Reyes",
		quoteTotalPhp: 1500,
		quotePaymentChannel: "billing_arrangement",
		...overrides,
	} as Appointment
}

describe("BookingQuotePaymentContent billed quotes", () => {
	beforeEach(() => mutate.mockReset())

	it("shows billing terms instead of the e-invoice for a billing-arrangement quote", () => {
		render(<BookingQuotePaymentContent appointment={appointment()} />)

		expect(screen.getByText("Billed to your account")).toBeInTheDocument()
		expect(screen.getByText(/due 30 days after it is issued/)).toBeInTheDocument()
		expect(screen.getByText("Amount billed: ₱1,500")).toBeInTheDocument()
		expect(screen.queryByText("E-invoice panel")).not.toBeInTheDocument()
	})

	it("accepts the booking quote as billed", async () => {
		const user = userEvent.setup()
		render(<BookingQuotePaymentContent appointment={appointment()} />)

		await user.click(screen.getByRole("button", { name: "Accept and bill my account" }))
		expect(mutate).toHaveBeenCalledWith(
			{ id: "apt-1", paymentMethod: "billed" },
			expect.any(Object)
		)
	})

	it("delegates to onAcceptBilled for document review quotes", async () => {
		const user = userEvent.setup()
		const onAcceptBilled = vi.fn()
		render(
			<BookingQuotePaymentContent appointment={appointment()} onAcceptBilled={onAcceptBilled} />
		)

		await user.click(screen.getByRole("button", { name: "Accept and bill my account" }))
		expect(onAcceptBilled).toHaveBeenCalledTimes(1)
		expect(mutate).not.toHaveBeenCalled()
	})

	it("disables the button while a delegated billed accept is pending", () => {
		render(
			<BookingQuotePaymentContent
				appointment={appointment()}
				onAcceptBilled={vi.fn()}
				acceptBilledPending
			/>
		)

		expect(screen.getByRole("button", { name: "Confirming…" })).toBeDisabled()
	})
})
