import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { SignedDocumentCtcRequest } from "@repo/contracts"

import { CtcStatusBadge } from "./signed-document-actions"

vi.mock("@/env", () => ({
	env: { NEXT_PUBLIC_API_BASE_URL: "http://localhost:3000" },
}))

function ctcRequest(overrides: Partial<SignedDocumentCtcRequest> = {}): SignedDocumentCtcRequest {
	return {
		id: "ctc-1",
		outcome: "pending",
		refusalReason: null,
		requestedAt: "2026-09-21T00:00:00.000Z",
		decidedAt: null,
		requesterPaymentMethod: "online",
		quotedFeePhp: null,
		quoteSentAt: null,
		paymentRequired: false,
		paymentPaid: false,
		paymentStatus: null,
		...overrides,
	}
}

describe("CtcStatusBadge", () => {
	it("distinguishes awaiting quote from payment due", () => {
		const { rerender } = render(<CtcStatusBadge ctc={ctcRequest()} />)
		expect(screen.getByText("CTC · awaiting quote")).toBeInTheDocument()

		rerender(
			<CtcStatusBadge
				ctc={ctcRequest({
					quotedFeePhp: 250,
					quoteSentAt: "2026-09-21T01:00:00.000Z",
					paymentRequired: true,
				})}
			/>
		)
		expect(screen.getByText("CTC · payment due")).toBeInTheDocument()
	})

	it("shows paid requests as awaiting the notary grant", () => {
		render(
			<CtcStatusBadge
				ctc={ctcRequest({
					quotedFeePhp: 250,
					quoteSentAt: "2026-09-21T01:00:00.000Z",
					paymentRequired: true,
					paymentPaid: true,
					paymentStatus: "succeeded",
				})}
			/>
		)
		expect(screen.getByText("CTC pending")).toBeInTheDocument()
	})
})
