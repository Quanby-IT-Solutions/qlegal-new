import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { QUOTE_DOCUMENT_TYPE_CONFIRM_MESSAGE } from "../lib/send-quote-document-pages"
import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

const quoteMutations = vi.hoisted(() => ({
	review: vi.fn(),
	remove: vi.fn(),
}))

const fixtures = vi.hoisted(() => ({
	profile: {
		id: "enp_1",
		firstName: "Ada",
		lastName: "Notary",
		name: "Ada Notary",
		paymentsModuleEnabled: false,
		vatRegistrationType: "non_vat",
		notarialActRates: { acknowledgment: 500, jurat: 400 },
		directorySpecializations: ["acknowledgment", "jurat"],
		externalPaymentDetails: null,
	},
	qreditPreview: {
		isLoading: false,
		isError: false,
		preview: {
			totalTokens: 5,
			breakdown: [{ label: "Principal × 1 Qredit", tokens: 1 }],
			isEstimate: false,
			availableTokens: 20,
			tokenDebt: 0,
			postpaidActive: false,
		},
		insufficientQredits: false,
		shortfall: 0,
	},
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: fixtures.profile, isLoading: false }),
}))

vi.mock("@/features/client-billing/api/client-billing.hooks", () => ({
	useAvailableBillingCompaniesQuery: () => ({
		data: { items: [], canInlineGrant: false },
		isLoading: false,
	}),
}))

vi.mock("@/features/profile/api/esnapped-account.hooks", () => ({
	useEsnappedAccountStatusQuery: () => ({
		data: { enabled: false, status: "disconnected" },
		isLoading: false,
	}),
}))

vi.mock("@/features/enp-document-types/api/enp-document-types.hooks", () => ({
	useEnpDocumentTypesForEnpQuery: () => ({ data: [], isLoading: false }),
}))

vi.mock("@/features/appointments/api/ien-attestation.hooks", async () => {
	const actual = await vi.importActual("@/features/appointments/api/ien-attestation.hooks")
	return {
		...(actual as Record<string, unknown>),
		useIenAttestationTemplateReadinessQuery: () => ({ data: undefined, isLoading: false }),
		useIenAttestationTemplatesQuery: () => ({ data: undefined, isLoading: false }),
	}
})

vi.mock("@/features/tokens/components/enp-session-qredit-estimate", async () => {
	const actual = await vi.importActual("@/features/tokens/components/enp-session-qredit-estimate")
	return {
		...(actual as Record<string, unknown>),
		useDocumentReviewQreditPreview: () => fixtures.qreditPreview,
	}
})

vi.mock("../api/document-review.hooks", async () => {
	const actual = await vi.importActual("../api/document-review.hooks")
	return {
		...(actual as Record<string, unknown>),
		useSendDocumentReviewQuoteMutation: () => ({
			mutate: quoteMutations.review,
			isPending: false,
			error: null,
		}),
		useRemoveDocumentReviewFileMutation: () => ({
			mutateAsync: quoteMutations.remove,
			isPending: false,
		}),
	}
})

function renderDialog(ui: ReactElement) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function reviewFile(
	fileObjectId: string,
	displayName: string,
	patch: Record<string, unknown> = {}
) {
	return {
		fileObjectId,
		displayName,
		documentType: displayName,
		notarizationType: "acknowledgment",
		signingMode: "live",
		expectedSessionSignerCount: 2,
		purposeOfNotarization: "company",
		...patch,
	}
}

function reviewRequest(
	files: ReturnType<typeof reviewFile>[],
	patch: Partial<DocumentReviewRequest> = {}
) {
	return {
		id: "rev_pages",
		status: "in_review",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		enpId: "enp_1",
		expectedSessionSignerCount: 2,
		files,
		...patch,
	} as unknown as DocumentReviewRequest
}

function openQuote(
	files: ReturnType<typeof reviewFile>[],
	patch: Partial<DocumentReviewRequest> = {}
) {
	return renderDialog(
		<SendReviewQuoteDialog request={reviewRequest(files, patch)} open onOpenChange={vi.fn()} />
	)
}

function feeInput() {
	return screen.getByPlaceholderText("e.g. 1500")
}

function quotedTotal() {
	return screen.getByText(/Total quoted/).textContent
}

/**
 * Every quoted line needs a rate or reason, waived or charged, and the presets
 * come from a select rather than the free-text box they replaced. Remarks are
 * only typed for "Other".
 */
async function chooseRateOrReason(user: ReturnType<typeof userEvent.setup>, name: string) {
	await user.click(screen.getByRole("combobox", { name: "Remarks" }))
	await user.click(await screen.findByRole("option", { name }))
}

function confirmVisibleDocument() {
	fireEvent.click(screen.getByRole("checkbox", { name: "I confirm the document type." }))
	fireEvent.click(
		screen.getByRole("checkbox", {
			name: "I confirm that I have corrected and updated the Client Signing Status.",
		})
	)
	fireEvent.change(screen.getByLabelText("Amount per stamp (PHP)"), { target: { value: "30" } })
	fireEvent.change(screen.getByLabelText("ATC code"), { target: { value: "DS2114" } })
}

const scrollIntoView = Element.prototype.scrollIntoView

beforeEach(() => {
	quoteMutations.review.mockReset()
	quoteMutations.remove.mockReset()
	quoteMutations.remove.mockResolvedValue({})
	vi.spyOn(toast, "error").mockImplementation(() => 0)
	vi.mocked(toast.error).mockClear()
	// cmdk document-type / remarks lists call scrollIntoView; jsdom does not implement it.
	Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
	Element.prototype.scrollIntoView = scrollIntoView
})

describe("Send review quote document pages", () => {
	it("keeps a single document on one card without pager controls", () => {
		openQuote([reviewFile("file_1", "09_Ivan_Gabriel_D_Torres_COE.pdf")])

		expect(screen.getByText("Document 1")).toBeInTheDocument()
		expect(screen.queryByText(/Document 1 of/)).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Show next document" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Show previous document" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Review" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument()
		expect(feeInput()).toHaveValue(500)
	})

	it("lists the payment options the client can choose, including cash, without locking a method", () => {
		openQuote([reviewFile("file_1", "deed.pdf")], { companyRetainerName: "Acme Holdings" })

		expect(screen.getByText("Payment options the client can choose")).toBeInTheDocument()
		expect(screen.getByText("Cash (pay you at the session)")).toBeInTheDocument()
		expect(screen.getByText(/you are not locking a method on send/)).toBeInTheDocument()
		expect(
			screen.queryByText(/Client noted company retainer: Acme Holdings/)
		).not.toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: "Cash" })).not.toBeInTheDocument()
	})

	it("shows one document at a time and keeps each document's draft", async () => {
		const user = userEvent.setup()
		openQuote([
			reviewFile("file_1", "09_Ivan_Gabriel_D_Torres_COE.pdf"),
			reviewFile("file_2", "Special Power of Attorney.pdf"),
			reviewFile("file_3", "Board Resolution.pdf"),
		])

		expect(screen.getByRole("heading", { name: /Document 1 of 3/ })).toHaveTextContent(
			"09_Ivan_Gabriel_D_Torres_COE.pdf"
		)
		expect(screen.getByText("Purpose: company")).toBeInTheDocument()
		expect(screen.queryByText("Special Power of Attorney.pdf")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Show previous document" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Show next document" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Next document" })).toBeEnabled()
		expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument()

		const initialTotal = quotedTotal()
		fireEvent.change(feeInput(), { target: { value: "800" } })
		fireEvent.click(screen.getByRole("checkbox", { name: "I confirm the document type." }))
		expect(quotedTotal()).not.toBe(initialTotal)

		await user.click(screen.getByRole("button", { name: "Next document" }))
		expect(screen.getByRole("heading", { name: /Document 2 of 3/ })).toHaveFocus()
		expect(screen.getByRole("heading", { name: /Document 2 of 3/ })).toHaveTextContent(
			"Special Power of Attorney.pdf"
		)
		expect(feeInput()).toHaveValue(500)
		expect(screen.queryByText("09_Ivan_Gabriel_D_Torres_COE.pdf")).not.toBeInTheDocument()
		expect(quoteMutations.review).not.toHaveBeenCalled()

		fireEvent.change(feeInput(), { target: { value: "0" } })
		await chooseRateOrReason(user, "Pro bono or legal aid")
		const midTotal = quotedTotal()
		expect(midTotal).not.toBe(initialTotal)

		const next = screen.getByRole("button", { name: "Show next document" })
		next.focus()
		await user.keyboard("{Enter}")
		expect(screen.getByRole("heading", { name: /Document 3 of 3/ })).toHaveFocus()
		expect(screen.getByRole("button", { name: "Show next document" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Send quote" })).toBeEnabled()
		fireEvent.click(screen.getByRole("button", { name: "Show next document" }))
		expect(screen.getByRole("heading", { name: /Document 3 of 3/ })).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Show previous document" }))
		expect(feeInput()).toHaveValue(0)
		expect(screen.getByRole("combobox", { name: "Remarks" })).toHaveTextContent(
			"Pro bono or legal aid"
		)
		expect(quotedTotal()).toBe(midTotal)
		expect(screen.getByRole("button", { name: "Next document" })).toBeEnabled()

		await user.click(screen.getByRole("button", { name: "Show previous document" }))
		expect(feeInput()).toHaveValue(800)
		expect(screen.getByRole("checkbox", { name: "I confirm the document type." })).toBeChecked()
		expect(screen.getByRole("button", { name: "Show previous document" })).toBeDisabled()
	})

	it("does not validate a removed document and keeps the other drafts", async () => {
		const user = userEvent.setup()
		openQuote([reviewFile("file_1", "First.pdf"), reviewFile("file_2", "Second.pdf")])
		confirmVisibleDocument()
		fireEvent.change(feeInput(), { target: { value: "111" } })
		await chooseRateOrReason(user, "Standard Rate")
		await user.click(screen.getByRole("button", { name: "Show next document" }))
		fireEvent.change(feeInput(), { target: { value: "222" } })

		fireEvent.click(screen.getByRole("button", { name: "Remove" }))
		fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Wrong file uploaded" } })
		fireEvent.click(screen.getByRole("button", { name: "Remove" }))

		await waitFor(() => {
			expect(screen.queryByRole("button", { name: "Show next document" })).not.toBeInTheDocument()
		})
		expect(screen.getByText("Document 1")).toBeInTheDocument()
		expect(screen.getByText("Second.pdf")).toHaveClass("line-through")
		expect(feeInput()).toHaveValue(111)
		expect(screen.queryByDisplayValue("222")).not.toBeInTheDocument()
		expect(screen.getByText(/Removed — Wrong file uploaded/)).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))
		await waitFor(() => expect(quoteMutations.review).toHaveBeenCalledTimes(1))
		const payload = quoteMutations.review.mock.calls[0]![0] as {
			lineItems: Array<{ fileObjectId: string }>
		}
		expect(payload.lineItems.map(line => line.fileObjectId)).toEqual(["file_1"])
	})

	it("jumps to the invalid document on Send quote and keeps every value", async () => {
		const user = userEvent.setup()
		openQuote([
			reviewFile("file_1", "First.pdf"),
			reviewFile("file_2", "Second.pdf", { notarizationType: "jurat" }),
		])
		confirmVisibleDocument()
		fireEvent.change(feeInput(), { target: { value: "640" } })
		await user.click(screen.getByRole("button", { name: "Next document" }))
		fireEvent.change(feeInput(), { target: { value: "275" } })
		expect(screen.getByRole("alert")).toHaveTextContent(/must be unsigned/i)

		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))

		await waitFor(() => {
			expect(screen.getByRole("heading", { name: /Document 2 of 2/ })).toBeInTheDocument()
		})
		expect(screen.getByText(QUOTE_DOCUMENT_TYPE_CONFIRM_MESSAGE)).toHaveAttribute("role", "alert")
		expect(document.activeElement).toHaveAttribute("id", "rq-document-type-confirm-file_2")
		expect(feeInput()).toHaveValue(275)
		expect(quoteMutations.review).not.toHaveBeenCalled()

		await user.click(screen.getByRole("button", { name: "Show previous document" }))
		expect(feeInput()).toHaveValue(640)
		expect(screen.getByRole("checkbox", { name: "I confirm the document type." })).toBeChecked()
		expect(screen.getByRole("button", { name: "Next document" })).toBeEnabled()
	})

	it("keeps the draft when sending or removing fails", async () => {
		const user = userEvent.setup()
		quoteMutations.remove.mockRejectedValue(new Error("offline"))
		openQuote([reviewFile("file_1", "First.pdf"), reviewFile("file_2", "Second.pdf")])
		confirmVisibleDocument()
		fireEvent.change(feeInput(), { target: { value: "810" } })
		await chooseRateOrReason(user, "Standard Rate")

		fireEvent.click(screen.getByRole("button", { name: "Remove" }))
		fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Try again later" } })
		fireEvent.click(screen.getByRole("button", { name: "Remove" }))
		await waitFor(() => expect(toast.error).toHaveBeenCalled())
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
		expect(screen.getByRole("heading", { name: /Document 1 of 2/ })).toHaveTextContent("First.pdf")
		expect(feeInput()).toHaveValue(810)

		await user.click(screen.getByRole("button", { name: "Show next document" }))
		confirmVisibleDocument()
		fireEvent.change(feeInput(), { target: { value: "420" } })
		await chooseRateOrReason(user, "Standard Rate")
		quoteMutations.review.mockImplementation(
			(_payload: unknown, options?: { onError?: (error: unknown) => void }) => {
				options?.onError?.(new Error("offline"))
			}
		)
		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))

		await waitFor(() => expect(quoteMutations.review).toHaveBeenCalledTimes(1))
		expect(screen.getByRole("heading", { name: /Document 2 of 2/ })).toHaveTextContent("Second.pdf")
		expect(feeInput()).toHaveValue(420)
		await user.click(screen.getByRole("button", { name: "Show previous document" }))
		expect(feeInput()).toHaveValue(810)
	})

	it("hides Autofill all documents for a single-document quote", () => {
		openQuote([reviewFile("file_1", "Only.pdf")])
		expect(
			screen.queryByRole("checkbox", { name: "Autofill all documents" })
		).not.toBeInTheDocument()
	})

	it("autofills later documents from the first document's quote details", async () => {
		const user = userEvent.setup()
		openQuote([
			reviewFile("file_1", "First.pdf", { documentType: "SPA" }),
			reviewFile("file_2", "Second.pdf", { documentType: "SPA" }),
		])

		expect(screen.getByRole("checkbox", { name: "Autofill all documents" })).not.toBeChecked()

		// Matching quote fields: apply immediately with no overwrite prompt.
		await user.click(screen.getByRole("checkbox", { name: "Autofill all documents" }))
		expect(screen.getByRole("checkbox", { name: "Autofill all documents" })).toBeChecked()
		expect(
			screen.queryByRole("heading", { name: "Overwrite document details?" })
		).not.toBeInTheDocument()

		await user.click(screen.getByRole("checkbox", { name: "Autofill all documents" }))
		confirmVisibleDocument()
		fireEvent.change(feeInput(), { target: { value: "777" } })
		await user.click(screen.getByRole("checkbox", { name: "Autofill all documents" }))

		expect(screen.getByRole("heading", { name: "Overwrite document details?" })).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Autofill and overwrite" }))
		expect(screen.getByRole("checkbox", { name: "Autofill all documents" })).toBeChecked()

		await user.click(screen.getByRole("button", { name: "Show next document" }))
		expect(screen.getByRole("heading", { name: /Document 2 of 2/ })).toHaveTextContent("Second.pdf")
		expect(feeInput()).toHaveValue(777)
		expect(screen.getByRole("checkbox", { name: "I confirm the document type." })).toBeChecked()
		expect(
			screen.getByRole("checkbox", {
				name: "I confirm that I have corrected and updated the Client Signing Status.",
			})
		).toBeChecked()
	})

	it("asks before overwriting differing quote details on other documents", () => {
		openQuote([reviewFile("file_1", "First.pdf"), reviewFile("file_2", "Second.pdf")])

		confirmVisibleDocument()
		fireEvent.change(feeInput(), { target: { value: "640" } })
		fireEvent.click(screen.getByRole("button", { name: "Show next document" }))
		confirmVisibleDocument()
		fireEvent.change(feeInput(), { target: { value: "275" } })
		fireEvent.click(screen.getByRole("button", { name: "Show previous document" }))

		fireEvent.click(screen.getByRole("checkbox", { name: "Autofill all documents" }))
		expect(screen.getByRole("heading", { name: "Overwrite document details?" })).toBeInTheDocument()
		expect(screen.getByText(/Fee:/)).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Autofill and overwrite" }))
		expect(screen.getByRole("checkbox", { name: "Autofill all documents" })).toBeChecked()
		fireEvent.click(screen.getByRole("button", { name: "Show next document" }))
		expect(feeInput()).toHaveValue(640)
	})
})
