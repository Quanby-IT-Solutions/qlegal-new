import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({ data: undefined }),
}))

vi.mock("@/features/appointments/components/booking-quote-payment-dialog", () => ({
	BookingQuotePaymentDialog: () => null,
}))

vi.mock("@/features/edst/components/edst-quote-attach", () => ({
	EdstQuoteAttach: ({ count }: { count: number }) =>
		count > 0 ? <div data-testid="edst-attach">eDST ×{count}</div> : null,
}))

vi.mock("../api/document-review.hooks", () => ({
	useAcceptDocumentReviewQuoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useDeclineDocumentReviewQuoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useEnsureDocumentReviewQuoteAppointmentMutation: () => ({
		mutateAsync: vi.fn(),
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
	})

	it("keeps Pay now visible when the quote includes tall eDST content", () => {
		render(
			<DocumentReviewQuoteDialog request={requestFixture} open onOpenChange={vi.fn()} />
		)

		expect(screen.getByRole("heading", { name: "Review notary quote" })).toBeVisible()
		expect(screen.getByText("Total: ₱300")).toBeVisible()
		expect(screen.getByRole("button", { name: "Decline" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Pay now" })).toBeVisible()
	})
})
