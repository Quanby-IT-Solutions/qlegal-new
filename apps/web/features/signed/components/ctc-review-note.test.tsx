import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { CtcReviewNote } from "./ctc-review-note"

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	openCtcLetterPdf: vi.fn(),
}))
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))

const base = {
	reviewRequestId: "review-7",
	referenceNo: "CTC-20261129-ABCDEF",
	requestedAt: "2026-11-29T00:00:00.000Z",
}

describe("CtcReviewNote (RON-154)", () => {
	it("links an open request to its request page", () => {
		render(<CtcReviewNote review={{ ...base, stage: "approved_awaiting_payment" }} />)
		expect(screen.getByText(/CTC-20261129-ABCDEF: Approved \(Awaiting Payment\)/)).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "View CTC request" })).toHaveAttribute(
			"href",
			"/upload-document/review-7"
		)
		expect(screen.queryByRole("button", { name: "Denial letter" })).not.toBeInTheDocument()
	})

	it("shows a denied request's reason and its Denial letter", () => {
		render(
			<CtcReviewNote
				review={{
					...base,
					stage: "denied",
					denialReason: "No matching records",
					denialLetterAvailable: true,
				}}
			/>
		)
		expect(screen.getByText(/Reason: No matching records/)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Denial letter" })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "View CTC request" })).toHaveAttribute(
			"href",
			"/upload-document/review-7"
		)
	})
})
