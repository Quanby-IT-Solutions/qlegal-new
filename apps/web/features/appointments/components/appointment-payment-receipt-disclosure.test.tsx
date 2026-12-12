import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { MeetingPaymentStatus } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

import { AppointmentPaymentReceiptDisclosure } from "./appointment-payment-receipt-disclosure"

const fetchQuotePaymentProof = vi.hoisted(() => vi.fn())
let paymentStatus: MeetingPaymentStatus

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useMeetingPaymentStatusQuery: () => ({ data: paymentStatus, isLoading: false }),
	useAppointmentAttachmentsQuery: () => ({ data: [], isLoading: false }),
}))

vi.mock("@/features/appointments/lib/export-session-charges", async importOriginal => {
	const actual =
		await importOriginal<typeof import("@/features/appointments/lib/export-session-charges")>()
	return {
		...actual,
		fetchQuotePaymentProof: (...args: unknown[]) => fetchQuotePaymentProof(...args),
	}
})

vi.mock("@/features/appointments/components/meeting/session-charges-export-buttons", () => ({
	SessionChargesExportButtons: () => null,
}))

function externalStatus(hasProof: boolean): MeetingPaymentStatus {
	return {
		appointmentId: "appt-1",
		required: true,
		paid: true,
		status: "succeeded",
		totalFeePhp: 1_000,
		selectedPaymentBrand: "GCash (paid directly to notary)",
		breakdown: {
			notarialFeePhp: 1_000,
			qreditsFeePhp: 0,
			processingFeePhp: 0,
			vatPhp: 0,
			totalPhp: 1_000,
		},
		externalPayment: {
			details: { method: "gcash", accountName: "Juan Dela Cruz", accountNumber: "09171234567" },
			proofStatus: "confirmed",
			referenceNo: "REF-123",
			proofSubmittedAt: "2026-10-13T00:00:00.000Z",
			rejectionReason: null,
			hasProof,
		},
	} as unknown as MeetingPaymentStatus
}

async function openReceipt() {
	render(
		<AppointmentPaymentReceiptDisclosure
			appointmentId="appt-1"
			appointmentTitle="Deed of sale"
			status="ended"
		/>
	)
	await userEvent.click(screen.getByRole("button", { name: "Open payment receipt" }))
}

describe("AppointmentPaymentReceiptDisclosure (external payment)", () => {
	beforeEach(() => {
		fetchQuotePaymentProof.mockReset()
		fetchQuotePaymentProof.mockResolvedValue({
			bytes: Uint8Array.from([137, 80, 78, 71]),
			mimeType: "image/png",
		})
	})

	it("shows the method, reference number, and opens the proof inline", async () => {
		paymentStatus = externalStatus(true)
		await openReceipt()

		expect(await screen.findByText("Paid directly to notary via GCash")).toBeInTheDocument()
		expect(screen.getByText("REF-123")).toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: "View proof of payment" }))

		await waitFor(() => expect(fetchQuotePaymentProof).toHaveBeenCalledWith("appt-1", undefined))
		expect(await screen.findByRole("img", { name: "Proof of payment" })).toHaveAttribute(
			"src",
			expect.stringMatching(/^blob:/)
		)
	})

	it("shows a payment receipt after a completed ₱0 notarization", async () => {
		paymentStatus = {
			appointmentId: "appt-1",
			required: false,
			paid: true,
			status: null,
			totalFeePhp: 0,
			bookingPaymentMethod: "billed",
			breakdown: {
				notarialFeePhp: 0,
				qreditsFeePhp: 0,
				processingFeePhp: 0,
				vatPhp: 0,
				totalPhp: 0,
			},
		} as unknown as MeetingPaymentStatus

		render(
			<AppointmentPaymentReceiptDisclosure
				appointmentId="appt-1"
				appointmentTitle="Notary docs secretary certificate"
				status="ended"
				variant="compact"
				presentation="dialog"
				billingArrangementFeePhp={300}
			/>
		)

		expect(screen.getByRole("button", { name: "Open payment receipt" })).toBeInTheDocument()
		expect(screen.getByText("Payment receipt")).toBeInTheDocument()
		expect(screen.getByText("View breakdown (billing arrangement)")).toBeInTheDocument()
		expect(screen.getByText("₱300")).toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: "Open payment receipt" }))
		expect(await screen.findByText(`Nothing due on ${brand.shortName}.`)).toBeInTheDocument()
		expect(screen.getAllByText("₱300").length).toBeGreaterThan(0)
	})

	it("shows consultation-specific summary labels in the completed receipt", async () => {
		paymentStatus = externalStatus(false)
		render(
			<AppointmentPaymentReceiptDisclosure
				appointmentId="appt-1"
				appointmentTitle="Consultation"
				status="ended"
				isConsultation
			/>
		)
		await userEvent.click(screen.getByRole("button", { name: "Open payment receipt" }))
		expect(await screen.findByText("ENP Consultation Fee")).toBeInTheDocument()
		expect(screen.queryByText(/ENP notarial/i)).not.toBeInTheDocument()
	})

	it("hides the proof button when no proof was uploaded", async () => {
		paymentStatus = externalStatus(false)
		await openReceipt()

		expect(await screen.findByText("Paid directly to notary via GCash")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "View proof of payment" })).not.toBeInTheDocument()
	})
})

describe("AppointmentPaymentReceiptDisclosure row variant (IEN mobile)", () => {
	it("is one flat row: Payment receipt, View breakdown, the total; tap opens the receipt", async () => {
		paymentStatus = externalStatus(false)
		render(
			<AppointmentPaymentReceiptDisclosure
				appointmentId="appt-1"
				appointmentTitle="Deed of sale"
				status="ended"
				variant="row"
			/>
		)

		const row = screen.getByTestId("payment-receipt-row")
		expect(row).toHaveTextContent("Payment receipt")
		expect(row).toHaveTextContent("View breakdown")
		expect(row).toHaveTextContent("₱1,000")
		await userEvent.click(screen.getByRole("button", { name: "Open payment receipt" }))
		expect(await screen.findByText("REF-123")).toBeInTheDocument()
	})
})
