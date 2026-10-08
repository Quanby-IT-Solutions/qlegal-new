import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"

const ensureMutateAsync = vi.fn()

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({ data: undefined }),
}))

vi.mock("@/features/appointments/components/booking-quote-payment-content", () => ({
	BookingQuotePaymentContent: () => <div data-testid="inline-payment">Payment</div>,
}))

vi.mock("@/features/edst/components/edst-quote-attach", () => ({
	EdstQuoteAttach: ({ count }: { count: number }) =>
		count > 0 ? <div data-testid="edst-attach">eDST ×{count}</div> : null,
}))

vi.mock("../api/document-review.hooks", () => ({
	useAcceptDocumentReviewQuoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useDeclineDocumentReviewQuoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useEnsureDocumentReviewQuoteAppointmentMutation: () => ({
		mutateAsync: ensureMutateAsync,
		isPending: false,
	}),
}))

const requestFixture = {
	id: "rev_1",
	status: "quoted",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	quoteTotalPhp: 300,
	quoteNotes: null,
	quoteProposedSlots: [],
	quoteAppointmentId: null,
	expectedSessionSignerCount: 2,
	sessionSignerRoles: ["enp", "principal"],
	signingMode: "live",
	files: [
		{
			fileObjectId: "file_1",
			displayName: "Affidavit of Loss",
			documentType: "Affidavit of Loss",
			notarizationType: "acknowledgment",
			feePhp: 300,
			edstCount: 1,
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
			signingMode: "live",
		},
	],
} as unknown as DocumentReviewRequest

describe("DocumentReviewQuoteDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		ensureMutateAsync.mockResolvedValue({ appointmentId: "apt_1" })
	})

	it("shows quotation and inline payment in the same dialog (no Pay now step)", async () => {
		render(<DocumentReviewQuoteDialog request={requestFixture} open onOpenChange={vi.fn()} />)

		expect(screen.getByRole("heading", { name: "Review notary quote" })).toBeVisible()
		expect(screen.getByText("Quotation for review")).toBeVisible()
		expect(screen.queryByText("Platform fee")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Decline" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Pay now" })).not.toBeInTheDocument()

		await waitFor(() => {
			expect(screen.getByTestId("inline-payment")).toBeVisible()
		})
	})

	it("shows ₱0 line and total with left-aligned free-quote copy", () => {
		const freeQuote = {
			...requestFixture,
			quoteTotalPhp: 0,
			files: [
				{
					...requestFixture.files[0],
					feePhp: 0,
					edstCount: 1,
				},
			],
		} as unknown as DocumentReviewRequest

		render(<DocumentReviewQuoteDialog request={freeQuote} open onOpenChange={vi.fn()} />)

		expect(
			screen.getByText(
				"Your notary reviewed your document at no charge. Accept to start the meeting immediately."
			)
		).toBeVisible()
		expect(
			screen.getByText(
				"Your encrypted meeting is created as soon as you accept — no scheduling step."
			)
		).toBeVisible()
		expect(screen.getAllByText("Affidavit of Loss").length).toBeGreaterThanOrEqual(1)
		expect(screen.getAllByText("₱0").length).toBeGreaterThanOrEqual(1)
		expect(screen.getByText("Total: ₱0")).toBeVisible()
		expect(screen.getByTestId("edst-attach")).toHaveTextContent("eDST ×1")
		expect(screen.getByRole("button", { name: "Accept quote" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Pay now" })).not.toBeInTheDocument()
		expect(screen.queryByTestId("inline-payment")).not.toBeInTheDocument()
	})

	it("PAL-88: a single offered time is shown as booked, with no picker", async () => {
		const at = "2026-10-09T07:00:00.000Z"
		const oneTime = {
			...requestFixture,
			appointmentPurpose: "consultation",
			quoteProposedSlots: [at],
		} as unknown as DocumentReviewRequest

		render(<DocumentReviewQuoteDialog request={oneTime} open onOpenChange={vi.fn()} />)

		expect(screen.getByText("Booked for")).toBeVisible()
		expect(screen.getByText(new Date(at).toLocaleString())).toBeVisible()
		expect(screen.queryByText("Available times")).not.toBeInTheDocument()
		// The booked time is the selection, so payment is prepared without a pick.
		await waitFor(() => {
			expect(ensureMutateAsync).toHaveBeenCalledWith(expect.objectContaining({ selectedSlot: at }))
		})
	})

	it("PAL-88: several offered times still ask the client to pick", () => {
		const twoTimes = {
			...requestFixture,
			quoteProposedSlots: ["2026-10-09T07:00:00.000Z", "2026-10-10T02:00:00.000Z"],
		} as unknown as DocumentReviewRequest

		render(<DocumentReviewQuoteDialog request={twoTimes} open onOpenChange={vi.fn()} />)

		expect(screen.getByText("Available times")).toBeVisible()
		expect(screen.queryByText("Booked for")).not.toBeInTheDocument()
		expect(ensureMutateAsync).not.toHaveBeenCalled()
	})
})
