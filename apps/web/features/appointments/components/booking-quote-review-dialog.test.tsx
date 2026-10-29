import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { Appointment, AppointmentAttachment } from "@repo/contracts"

import { BookingQuoteReviewDialog } from "./booking-quote-review-dialog"
import { BILLING_ARRANGEMENT_CLIENT_NOTICE } from "./quote-client-notice"

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAcceptBookingQuoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useAppointmentQuery: () => ({ data: undefined }),
	useBookingQuotePaymentStatusQuery: () => ({ data: undefined }),
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({
		isLoading: false,
		data: [
			{
				fileObjectId: "file_1",
				documentName: "Affidavit of Loss",
				documentType: "acknowledgment",
				feePhp: 1800,
				edstCount: 1,
				edstAmountPhp: 30,
			},
		] as unknown as AppointmentAttachment[],
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { id: "client_1", paymentsModuleEnabled: true },
	}),
}))

vi.mock("@/features/edst/components/edst-quote-attach", () => ({
	EdstQuoteAttach: () => <div data-testid="edst-attach">eDST</div>,
}))

vi.mock("./booking-quote-payment-content", () => ({
	BookingQuotePaymentContent: () => <div data-testid="inline-payment">Payment</div>,
}))

describe("BookingQuoteReviewDialog", () => {
	it("hides peso figures for a billing arrangement and shows the internal-billing notice", () => {
		render(
			<BookingQuoteReviewDialog
				open
				onOpenChange={vi.fn()}
				appointment={
					{
						id: "apt_1",
						clientId: "client_1",
						quotePaymentChannel: "billing_arrangement",
						quoteTotalPhp: 1800,
						quoteExternalPaidFeePhp: 1800,
						sessionMode: "in_person",
						appointmentPurpose: "notarization",
					} as unknown as Appointment
				}
			/>
		)

		expect(screen.getByText(BILLING_ARRANGEMENT_CLIENT_NOTICE)).toBeVisible()
		expect(
			screen.queryByText(
				"This quote is covered by your billing arrangement. Nothing is due on the platform."
			)
		).not.toBeInTheDocument()
		expect(screen.queryByText(/₱/)).not.toBeInTheDocument()
		expect(screen.queryByText(/PHP /)).not.toBeInTheDocument()
		expect(screen.queryByText("Quotation for review")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Billing arrangement receipt")).not.toBeInTheDocument()
		expect(screen.queryByTestId("edst-attach")).not.toBeInTheDocument()
		expect(screen.queryByTestId("inline-payment")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Accept quote" })).toBeVisible()
		expect(screen.getByText("Affidavit of Loss")).toBeVisible()
	})
})
