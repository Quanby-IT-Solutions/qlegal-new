import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { SecretaryDocumentReview } from "@repo/contracts"

import { DocumentReviewsTable } from "./secretary-requests-content"

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useDocumentReviewRequestQuery: () => ({ data: null }),
}))

vi.mock("@/features/document-review/components/send-review-quote-dialog", () => ({
	SendReviewQuoteDialog: () => null,
}))

vi.mock("@/features/document-review/lib/review-file-actions", () => ({
	downloadReviewFile: vi.fn(),
	openReviewFile: vi.fn(),
}))

vi.mock("@/features/secretary/components/secretary-message-client-button", () => ({
	SecretaryMessageClientButton: () => null,
}))

vi.mock("@/features/appointments/components/external-payment-review-card", () => ({
	ExternalPaymentReviewCard: () => <div>External payment review</div>,
}))

vi.mock("@/features/secretary/lib/secretary-kind-context", () => ({
	useIsEnterpriseSecretary: () => false,
}))

const quoteSentRow: SecretaryDocumentReview = {
	id: "rev-1",
	enpUserId: "enp-1",
	enpName: "Alamil org enp",
	clientUserId: "client-1",
	title: "for notary",
	status: "quote_sent",
	notarizationType: "acknowledgment",
	sessionMode: "remote",
	signingMode: "live",
	quoteAppointmentId: "apt_quote",
	files: [{ fileObjectId: "file-1", displayName: "doc.pdf" }],
	createdAt: "2026-11-12T00:57:24.000Z",
	updatedAt: "2026-11-12T00:57:24.000Z",
}

describe("DocumentReviewsTable", () => {
	it("shows retry UI instead of empty copy when the query failed", () => {
		const onRetry = vi.fn()
		render(
			<DocumentReviewsTable
				rows={[]}
				loading={false}
				error
				onRetry={onRetry}
				empty="No quotes waiting on the client."
			/>
		)

		expect(screen.queryByText("No quotes waiting on the client.")).toBeNull()
		expect(screen.getByText("Could not load requests.")).toBeTruthy()
		fireEvent.click(screen.getByRole("button", { name: "Try again" }))
		expect(onRetry).toHaveBeenCalledTimes(1)
	})

	it("shows empty copy for a successful empty quote-sent page", () => {
		render(
			<DocumentReviewsTable
				rows={[]}
				loading={false}
				error={false}
				empty="No quotes waiting on the client."
			/>
		)

		expect(screen.getByText("No quotes waiting on the client.")).toBeTruthy()
		expect(screen.queryByText("Could not load requests.")).toBeNull()
	})

	it("renders loaded quote-sent rows", () => {
		render(
			<DocumentReviewsTable
				rows={[quoteSentRow]}
				loading={false}
				error={false}
				empty="No quotes waiting on the client."
			/>
		)

		expect(screen.getByText("for notary")).toBeTruthy()
		expect(screen.getByText("Alamil org enp")).toBeTruthy()
		expect(screen.queryByText("No quotes waiting on the client.")).toBeNull()
	})

	it("lets a firm secretary open Review payment for a quote-sent row", () => {
		render(
			<DocumentReviewsTable
				rows={[quoteSentRow]}
				loading={false}
				error={false}
				empty="No quotes waiting on the client."
			/>
		)

		fireEvent.click(screen.getByRole("button", { name: "Review payment" }))
		expect(screen.getByText("External payment review")).toBeTruthy()
		expect(screen.getByText(/Confirm or reject the client's proof for for notary/)).toBeTruthy()
	})

	it("hides Review payment when the quote has no appointment shell", () => {
		render(
			<DocumentReviewsTable
				rows={[{ ...quoteSentRow, quoteAppointmentId: null }]}
				loading={false}
				error={false}
				empty="No quotes waiting on the client."
			/>
		)

		expect(screen.queryByRole("button", { name: "Review payment" })).toBeNull()
	})
})
