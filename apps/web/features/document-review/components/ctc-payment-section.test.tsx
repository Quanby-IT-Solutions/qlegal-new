import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { CTC_NO_PAYMENT_METHOD_TEXT, CtcPaymentSection } from "./ctc-payment-section"

const contentProps = vi.fn()
let appointmentData: Record<string, unknown> | undefined

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({ data: appointmentData }),
}))

vi.mock("@/features/appointments/components/booking-quote-payment-content", () => ({
	BookingQuotePaymentContent: (props: Record<string, unknown>) => {
		contentProps(props)
		return <div data-testid="quote-payment-content">payment content</div>
	},
}))

const status = (over: Partial<BookingQuotePaymentStatus>) =>
	({ paid: false, externalPayment: null, ...over }) as unknown as BookingQuotePaymentStatus

describe("CtcPaymentSection (RON-141)", () => {
	beforeEach(() => {
		contentProps.mockReset()
		appointmentData = { id: "apt-1", status: "quote_sent", quotePaymentChannel: null }
	})

	it("shows the fee and the method chooser with cash disabled", () => {
		render(
			<CtcPaymentSection
				quoteAppointmentId="apt-1"
				feePhp={200}
				paymentStatus={status({ availablePaymentChannels: ["external", "altpaynet"] })}
			/>
		)
		expect(screen.getByRole("region", { name: "Pay the Certified True Copy fee" })).toBeVisible()
		expect(screen.getByText("₱200")).toBeVisible()
		expect(screen.getByTestId("quote-payment-content")).toBeVisible()
		expect(contentProps).toHaveBeenCalledWith(expect.objectContaining({ allowCash: false }))
	})

	it("works with a single channel", () => {
		render(
			<CtcPaymentSection
				quoteAppointmentId="apt-1"
				feePhp={200}
				paymentStatus={status({ availablePaymentChannels: ["external"] })}
			/>
		)
		expect(screen.getByTestId("quote-payment-content")).toBeVisible()
	})

	it("explains when the notary has no payment method", () => {
		render(
			<CtcPaymentSection
				quoteAppointmentId="apt-1"
				feePhp={200}
				paymentStatus={status({ availablePaymentChannels: [] })}
			/>
		)
		expect(screen.getByText(CTC_NO_PAYMENT_METHOD_TEXT)).toBeVisible()
		expect(screen.queryByTestId("quote-payment-content")).not.toBeInTheDocument()
	})

	it("keeps the payment flow once a direct-payment proof exists", () => {
		appointmentData = { id: "apt-1", status: "quote_sent", quotePaymentChannel: "external" }
		render(
			<CtcPaymentSection
				quoteAppointmentId="apt-1"
				feePhp={200}
				paymentStatus={status({
					externalPayment: { proofStatus: "rejected" } as never,
				})}
			/>
		)
		expect(screen.getByTestId("quote-payment-content")).toBeVisible()
	})

	it("shows the notarial fee, the eDST and the total for a CTC quoted with eDST (RON-223)", () => {
		render(
			<CtcPaymentSection
				quoteAppointmentId="apt-1"
				feePhp={360}
				edstAmountPhp={60}
				paymentStatus={status({ availablePaymentChannels: ["external", "altpaynet"] })}
			/>
		)
		const breakdown = screen.getByLabelText("Quote breakdown")
		expect(breakdown).toHaveTextContent("Notarial fee₱300")
		expect(breakdown).toHaveTextContent("eDST (documentary stamp tax)₱60")
		expect(breakdown).toHaveTextContent("Total to pay₱360")
	})
})
