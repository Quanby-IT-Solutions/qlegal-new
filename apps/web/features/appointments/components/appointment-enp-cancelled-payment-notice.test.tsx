import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { AppointmentEnpCancelledPaymentNotice } from "./appointment-enp-cancelled-payment-notice"

describe("AppointmentEnpCancelledPaymentNotice", () => {
	it("does not show client wallet copy to an ENP", () => {
		render(
			<AppointmentEnpCancelledPaymentNotice
				viewer="enp"
				appointment={{
					status: "cancelled",
					bookingPaymentMethod: "online",
					refundRequestStatus: null,
					releasedPaymentCredit: null,
					declineReason: "Personal emergency",
					quoteTotalPhp: 1500,
				}}
			/>
		)

		expect(screen.getByText(/appointment was cancelled/i)).toBeVisible()
		expect(screen.queryByText(/available in your wallet/i)).not.toBeInTheDocument()
		expect(screen.queryByText(/is not returned/i)).not.toBeInTheDocument()
	})

	it("tells the client that online payment is not returned", () => {
		render(
			<AppointmentEnpCancelledPaymentNotice
				viewer="client"
				appointment={{
					status: "cancelled",
					bookingPaymentMethod: "online",
					refundRequestStatus: null,
					releasedPaymentCredit: null,
					declineReason: "Personal emergency",
					quoteTotalPhp: 1500,
				}}
			/>
		)

		expect(screen.getByText(/not refundable under the platform policy/i)).toBeVisible()
		expect(screen.getByText(/not returned to your original payment method/i)).toBeVisible()
		expect(screen.getByText(/contact support/i)).toBeVisible()
	})
})
