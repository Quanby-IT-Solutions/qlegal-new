import * as React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "../api/document-review.hooks"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

const mutate = vi.fn()

vi.mock("../api/document-review.hooks", () => ({
	useSendDocumentReviewQuoteMutation: () => ({ mutate, isPending: false, error: null }),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { directorySpecializations: [], notarialActRates: {} },
	}),
}))

vi.mock("@/features/enp-document-types/api/enp-document-types.hooks", () => ({
	useEnpDocumentTypesForEnpQuery: () => ({
		data: [{ id: "type_1", name: "Affidavit of Loss", pricePhp: 300 }],
	}),
}))

vi.mock("@/features/tokens/components/enp-session-qredit-estimate", () => ({
	consultationQreditCountLabel: () => "Consultation Qredits",
	useDocumentReviewQreditPreview: () => ({
		preview: { breakdown: [], totalTokens: 2, isEstimate: true, availableTokens: 10 },
		isLoading: false,
		isError: false,
		insufficientQredits: false,
		shortfall: 0,
	}),
}))

vi.mock("@/features/appointments/components/quote-einvoice-requirement-notice", () => ({
	QuoteEinvoiceRequirementNotice: () => null,
	useEsnappedQuoteBlocked: () => false,
}))

vi.mock("@/features/edst/components/edst-quote-attach", () => ({
	EdstQuoteAttach: () => null,
}))

vi.mock("./enp-review-document-dialog", () => ({
	EnpReviewDocumentDialog: () => null,
}))

// The real Select is a Base UI popup; its options only exist while open. Plain buttons keep
// the options readable and choosable in jsdom.
vi.mock("@/core/components/ui/select", () => {
	const Ctx = React.createContext<(value: string) => void>(() => {})
	return {
		Select: ({
			onValueChange,
			children,
		}: {
			onValueChange?: (value: string) => void
			children: React.ReactNode
		}) => <Ctx.Provider value={v => onValueChange?.(v)}>{children}</Ctx.Provider>,
		SelectTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
		SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
		SelectValue: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>,
		SelectItem: function SelectItem({
			value,
			children,
		}: {
			value: string
			children: React.ReactNode
		}) {
			const choose = React.useContext(Ctx)
			return (
				<button type="button" role="option" aria-selected={false} onClick={() => choose(value)}>
					{children}
				</button>
			)
		},
	}
})

/** A week out, so the consultation's meeting time seeds itself and stays in the future. */
const clientRequestedAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()

function request(purpose: "consultation" | "notarization"): DocumentReviewRequest {
	return {
		id: "rev_1",
		enpId: "enp_1",
		status: "pending",
		sessionMode: "remote",
		appointmentPurpose: purpose,
		// A consultation quote now carries a meeting time (PAL-88, and `consultationScheduledAt`
		// on the merged contract): the dialog seeds it from what the client asked for and the
		// send is refused without one, so the request this test quotes has to have asked.
		proposedSlots: purpose === "consultation" ? [clientRequestedAt] : [],
		quoteFeePhp: purpose === "consultation" ? 500 : null,
		quoteDurationMinutes: purpose === "consultation" ? 30 : null,
		signerAdmissionMode: "shared_room",
		files: [{ fileObjectId: "file_1", displayName: "Contract.pdf" }],
	} as unknown as DocumentReviewRequest
}

function sentPayload() {
	expect(mutate).toHaveBeenCalledTimes(1)
	return mutate.mock.calls[0]![0] as Record<string, unknown>
}

describe("SendReviewQuoteDialog (PAL-91)", () => {
	beforeEach(() => {
		mutate.mockReset()
	})

	it("PAL91-T01: a consultation has no signer admission and sends none", async () => {
		render(<SendReviewQuoteDialog request={request("consultation")} open onOpenChange={vi.fn()} />)

		expect(screen.queryByText("Signer admission (REN)")).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole("option", { name: "Affidavit of Loss" }))
		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))

		await waitFor(() => expect(mutate).toHaveBeenCalled())
		expect(sentPayload()).not.toHaveProperty("signerAdmissionMode")
	})

	it("PAL91-T02: a consultation lists document types by name only, with no price", () => {
		render(<SendReviewQuoteDialog request={request("consultation")} open onOpenChange={vi.fn()} />)

		expect(screen.getByRole("option", { name: "Affidavit of Loss" })).toBeInTheDocument()
		expect(screen.queryByText(/Affidavit of Loss · ₱/)).not.toBeInTheDocument()
	})

	it("PAL91-T03: a consultation's quotation calls the fee the lawyer's fee", () => {
		render(<SendReviewQuoteDialog request={request("consultation")} open onOpenChange={vi.fn()} />)

		expect(screen.getByText("Lawyer's fee")).toBeInTheDocument()
		expect(screen.queryByText("ENP notarial act fee")).not.toBeInTheDocument()
	})

	it("PAL91-T04: a notarisation is unchanged: admission, priced types, notarial fee label", () => {
		render(<SendReviewQuoteDialog request={request("notarization")} open onOpenChange={vi.fn()} />)

		expect(screen.getByText("Signer admission (REN)")).toBeInTheDocument()
		expect(screen.getByRole("option", { name: "Affidavit of Loss · ₱300" })).toBeInTheDocument()
		expect(screen.getByText("ENP notarial act fee")).toBeInTheDocument()
		expect(screen.queryByText("Lawyer's fee")).not.toBeInTheDocument()
	})
})
