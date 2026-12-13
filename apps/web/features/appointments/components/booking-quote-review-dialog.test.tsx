import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment, AppointmentAttachment } from "@repo/contracts"

import { BookingQuoteReviewDialog } from "./booking-quote-review-dialog"
import { BILLING_ARRANGEMENT_CLIENT_NOTICE } from "./quote-client-notice"

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAcceptBookingQuoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useAppointmentQuery: () => ({ data: undefined }),
	useBookingQuotePaymentStatusQuery: () => ({ data: undefined }),
}))

const attachmentState = vi.hoisted(() => ({
	rows: [] as AppointmentAttachment[],
}))

const billingAttachment = {
	fileObjectId: "file_1",
	documentName: "Affidavit of Loss",
	documentType: "acknowledgment",
	feePhp: 1800,
	edstCount: 1,
	edstAmountPhp: 30,
} as unknown as AppointmentAttachment

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({
		isLoading: false,
		data: attachmentState.rows,
	}),
}))

const profileState = vi.hoisted(() => ({ paymentsModuleEnabled: true }))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { id: "client_1", paymentsModuleEnabled: profileState.paymentsModuleEnabled },
	}),
}))

vi.mock("@/features/edst/components/edst-quote-attach", () => ({
	EdstQuoteAttach: ({ count }: { count: number }) =>
		count > 0 ? <div data-testid="edst-attach">eDST ×{count}</div> : null,
}))

vi.mock("./booking-quote-payment-content", () => ({
	BookingQuotePaymentContent: () => <div data-testid="inline-payment">Payment</div>,
}))

describe("BookingQuoteReviewDialog", () => {
	beforeEach(() => {
		attachmentState.rows = [billingAttachment]
		profileState.paymentsModuleEnabled = true
	})

	it("keeps several waived documents free while the stamps stay attached", () => {
		attachmentState.rows = [
			{
				...billingAttachment,
				feePhp: 0,
				edstCount: 1,
				edstAmountPhp: 40,
			},
			{
				...billingAttachment,
				fileObjectId: "file_2",
				documentName: "Special Power of Attorney",
				feePhp: 0,
				edstCount: 2,
				edstAmountPhp: 55,
			},
		]
		render(
			<BookingQuoteReviewDialog
				open
				onOpenChange={vi.fn()}
				appointment={
					{
						id: "apt_waived",
						clientId: "client_1",
						quotePaymentChannel: "waived",
						quoteTotalPhp: 0,
						sessionMode: "remote",
						appointmentPurpose: "notarization",
					} as unknown as Appointment
				}
			/>
		)

		expect(screen.getByText("Platform due: ₱0")).toBeVisible()
		expect(screen.queryByText("Electronic Documentary Stamp Tax (eDST)")).not.toBeInTheDocument()
		expect(screen.queryByText(/₱-/)).not.toBeInTheDocument()
		expect(screen.getAllByTestId("edst-attach").map(stamp => stamp.textContent)).toEqual([
			"eDST ×1",
			"eDST ×2",
		])
	})

	it("does not subtract a waived document's eDST from a mixed quote", () => {
		attachmentState.rows = [
			{
				...billingAttachment,
				feePhp: 130,
				edstCount: 1,
				edstAmountPhp: 30,
			},
			{
				...billingAttachment,
				fileObjectId: "file_2",
				documentName: "Waiver",
				feePhp: 0,
				edstCount: 3,
				edstAmountPhp: 80,
			},
			{
				...billingAttachment,
				fileObjectId: "file_3",
				documentName: "Deed of Sale",
				feePhp: 250,
				edstCount: 1,
				edstAmountPhp: null,
			},
		]
		render(
			<BookingQuoteReviewDialog
				open
				onOpenChange={vi.fn()}
				appointment={
					{
						id: "apt_mixed",
						clientId: "client_1",
						quoteTotalPhp: 380,
						quoteVatApplied: false,
						sessionMode: "remote",
						appointmentPurpose: "notarization",
					} as unknown as Appointment
				}
			/>
		)

		const row = (label: string) => screen.getByText(label).parentElement?.textContent ?? ""
		expect(row("ENP notarial act fee")).toContain("₱320")
		expect(row("Electronic Documentary Stamp Tax (eDST)")).toContain("₱60")
		expect(screen.queryByText("₱80")).not.toBeInTheDocument()
		expect(screen.queryByText(/₱-/)).not.toBeInTheDocument()
		expect(screen.getAllByTestId("edst-attach").map(stamp => stamp.textContent)).toEqual([
			"eDST ×1",
			"eDST ×3",
			"eDST ×1",
		])
	})

	it.each([["paymongo", true], ["altpaynet", false]] as const)(
		"with AltPayNet payments off, a %s consultation quote shows payment: %s",
		(quotePaymentChannel, showsPayment) => {
			profileState.paymentsModuleEnabled = false
			render(
				<BookingQuoteReviewDialog
					open
					onOpenChange={vi.fn()}
					appointment={
						{
							id: "apt_1",
							clientId: "client_1",
							status: "quote_sent",
							quotePaymentChannel,
							quoteTotalPhp: 1800,
							sessionMode: "remote",
							appointmentPurpose: "consultation",
						} as unknown as Appointment
					}
				/>
			)

			if (showsPayment) {
				expect(screen.getByTestId("inline-payment")).toBeVisible()
				expect(screen.queryByText(/Online payment is coming soon/)).not.toBeInTheDocument()
			} else {
				expect(screen.queryByTestId("inline-payment")).not.toBeInTheDocument()
				expect(screen.getByText(/Online payment is coming soon/)).toBeVisible()
			}
		}
	)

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
		expect(screen.getByRole("button", { name: "Accept" })).toBeVisible()
		expect(screen.getByText("Affidavit of Loss")).toBeVisible()
	})
})
