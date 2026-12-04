import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

const mutations = vi.hoisted(() => ({
	booking: vi.fn(),
	ctc: vi.fn(),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { id: "enp_1", externalPaymentDetails: null },
		isLoading: false,
	}),
}))

vi.mock("@/features/appointments/components/enp-external-payment-setup", () => ({
	useEnpExternalPaymentSetup: () => ({
		resolve: () => ({ ok: true, externalPayment: null }),
	}),
	EnpExternalPaymentSetupFields: () => null,
}))

vi.mock("../api/document-review.hooks", async () => {
	const actual = await vi.importActual("../api/document-review.hooks")
	return {
		...(actual as Record<string, unknown>),
		useSendDocumentReviewQuoteMutation: () => ({
			mutate: mutations.booking,
			isPending: false,
			error: null,
		}),
		useSendCtcQuoteMutation: () => ({ mutateAsync: mutations.ctc, isPending: false }),
	}
})

function ctcRequest(patch: Partial<DocumentReviewRequest> = {}) {
	return {
		id: "rev_ctc",
		status: "pending",
		sessionMode: "in_person",
		appointmentPurpose: "notarization",
		enpId: "enp_1",
		notarizationType: "copy_certification",
		expectedSessionSignerCount: 1,
		files: [
			{
				fileObjectId: "file_copy",
				displayName: "Deed of Sale.pdf",
				notarizationType: "copy_certification",
				signingMode: "pre_signed",
			},
		],
		ctc: { stage: "approved_awaiting_payment" },
		...patch,
	} as unknown as DocumentReviewRequest
}

function renderQuote(request: DocumentReviewRequest) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(
		<QueryClientProvider client={client}>
			<SendReviewQuoteDialog request={request} open onOpenChange={vi.fn()} />
		</QueryClientProvider>
	)
}

beforeEach(() => {
	mutations.booking.mockReset()
	mutations.ctc.mockReset()
	mutations.ctc.mockResolvedValue({})
	vi.spyOn(toast, "success").mockImplementation(() => 0)
	vi.spyOn(toast, "error").mockImplementation(() => 0)
})

describe("RON-192: Send quote on a Certified True Copy", () => {
	it("renders the fee-only CTC quote, not the booking session controls", () => {
		renderQuote(ctcRequest())

		expect(
			screen.getByRole("heading", { name: "Send Certified True Copy fee quote" })
		).toBeInTheDocument()
		expect(screen.getByLabelText("Fee (₱)")).toBeInTheDocument()

		expect(screen.queryByText(/Signers & signing/i)).toBeNull()
		expect(screen.queryByText("Client signing status")).toBeNull()
		expect(screen.queryByText("Jurat Documents Must Be Unsigned")).toBeNull()
		expect(screen.queryByText(/Principal signs during the session/i)).toBeNull()
		expect(screen.queryByText("Assign Signer Roles and Select Schedule")).toBeNull()
		expect(screen.queryByText("Signer roles")).toBeNull()
		expect(screen.queryByRole("button", { name: /Add signer/i })).toBeNull()
		expect(screen.queryByText(/Same time = one session/)).toBeNull()
		expect(screen.queryByText(/schedule the appointment in advance/i)).toBeNull()
		expect(screen.queryByText(/Total quoted/)).toBeNull()
		expect(screen.queryByText(/session duration/i)).toBeNull()
	})

	it("sends the CTC quote with the fee and eDST only: no signers, schedule, or duration", async () => {
		renderQuote(ctcRequest())

		fireEvent.change(screen.getByLabelText("Fee (₱)"), { target: { value: "300" } })
		fireEvent.change(screen.getByLabelText("Amount per stamp (PHP)"), { target: { value: "30" } })
		fireEvent.change(screen.getByLabelText("ATC code"), { target: { value: "ds114" } })
		fireEvent.click(screen.getByRole("button", { name: "Add eDST stamp" }))
		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))

		await waitFor(() => expect(mutations.ctc).toHaveBeenCalledTimes(1))
		const input = mutations.ctc.mock.calls[0]![0] as Record<string, unknown>
		expect(input).toEqual({
			id: "rev_ctc",
			feePhp: 300,
			edstCount: 2,
			edstStamps: [{ amountPhp: 30, atcCode: "DS114" }],
		})
		expect(input).not.toHaveProperty("sessionSignerSlots")
		expect(input).not.toHaveProperty("sessionSignerRoles")
		expect(input).not.toHaveProperty("scheduledAt")
		expect(input).not.toHaveProperty("durationMinutes")
		expect(mutations.booking).not.toHaveBeenCalled()
	})
})

describe("RON-223: eDST on the Certified True Copy quote", () => {
	it("shows the eDST input with no default amount and blocks Send until it is entered", () => {
		renderQuote(ctcRequest())

		expect(screen.getByText("eDST stamps")).toBeInTheDocument()
		expect(screen.getByLabelText("Amount per stamp (PHP)")).toHaveValue(null)
		expect(screen.getByRole("button", { name: "Remove eDST stamp" })).toBeDisabled()

		fireEvent.change(screen.getByLabelText("Fee (₱)"), { target: { value: "300" } })
		const send = screen.getByRole("button", { name: "Send quote" })
		expect(send).toBeDisabled()
		expect(screen.getByText(/Still needed: Enter the eDST amount per stamp/)).toBeInTheDocument()

		fireEvent.change(screen.getByLabelText("Amount per stamp (PHP)"), { target: { value: "30" } })
		expect(send).toBeDisabled()
		expect(screen.getByText(/Still needed: Enter the eDST ATC code/)).toBeInTheDocument()

		fireEvent.change(screen.getByLabelText("ATC code"), { target: { value: "DS114" } })
		expect(send).toBeEnabled()
		fireEvent.click(send)
		expect(mutations.ctc).toHaveBeenCalledTimes(1)
	})

	it("shows the notarial fee, the eDST and the total the principal pays", () => {
		renderQuote(ctcRequest())

		fireEvent.change(screen.getByLabelText("Fee (₱)"), { target: { value: "300" } })
		fireEvent.change(screen.getByLabelText("Amount per stamp (PHP)"), { target: { value: "30" } })
		fireEvent.click(screen.getByRole("button", { name: "Add eDST stamp" }))

		const breakdown = screen.getByLabelText("Quote breakdown")
		expect(breakdown).toHaveTextContent("Notarial fee₱300")
		expect(breakdown).toHaveTextContent("eDST₱60")
		expect(breakdown).toHaveTextContent("Total the principal pays₱360")
	})
})
