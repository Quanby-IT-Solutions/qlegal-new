import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

const viewport = vi.hoisted(() => ({ mobile: true }))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => viewport.mobile,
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
		useDocumentReviewQreditPreview: (
			_id: string | null,
			draft: { durationMinutes?: number } | null
		) => {
			const durationMinutes = draft?.durationMinutes ?? 30
			const totalTokens = durationMinutes === 30 ? 5 : durationMinutes === 60 ? 8 : 11
			return {
				isLoading: false,
				isError: false,
				preview: {
					totalTokens,
					breakdown: [{ label: "Session duration", tokens: totalTokens }],
					isEstimate: false,
					availableTokens: 20,
					tokenDebt: 0,
					postpaidActive: false,
				},
				insufficientQredits: false,
				shortfall: 0,
			}
		},
	}
})

vi.mock("../api/document-review.hooks", async () => {
	const actual = await vi.importActual("../api/document-review.hooks")
	return {
		...(actual as Record<string, unknown>),
		useSendDocumentReviewQuoteMutation: () => ({
			mutate: vi.fn(),
			isPending: false,
			error: null,
		}),
		useRemoveDocumentReviewFileMutation: () => ({
			mutateAsync: vi.fn(),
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

function reviewFile(fileObjectId: string, displayName: string) {
	return {
		fileObjectId,
		displayName,
		documentType: displayName,
		notarizationType: "acknowledgment",
		signingMode: "live",
		expectedSessionSignerCount: 2,
		purposeOfNotarization: "company",
	}
}

function reviewRequest(
	sessionMode: "remote" | "hybrid",
	files = [reviewFile("file_1", "deed.pdf")]
) {
	return {
		id: "rev_session_duration",
		status: "in_review",
		sessionMode,
		appointmentPurpose: "notarization",
		enpId: "enp_1",
		expectedSessionSignerCount: 2,
		files,
		...({} as object),
	} as unknown as DocumentReviewRequest
}

function pendingRequest() {
	return {
		...reviewRequest("remote"),
		status: "pending",
		clientName: "Client Example",
		offersOpenUntil: new Date(Date.now() + 28 * 60_000).toISOString(),
	} as unknown as DocumentReviewRequest
}

describe("SendReviewQuoteDialog mobile page", () => {
	it("renders a full-screen page with back link, intro card, documents sheet and sticky footer", () => {
		viewport.mobile = true
		const onOpenChange = vi.fn()
		renderDialog(
			<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={onOpenChange} />
		)

		const page = screen.getByTestId("send-quote-mobile-page")
		expect(within(page).getByText("Send quote", { selector: "h2" })).toBeVisible()
		expect(
			within(page).getByText(/Review the details and fees before sending to/)
		).toHaveTextContent("Client Example")
		expect(within(page).getByText("eDST is non-refundable")).toBeVisible()
		expect(within(page).getByText("Time left to send quote")).toBeVisible()
		expect(within(page).queryByRole("button", { name: "Close" })).not.toBeInTheDocument()
		expect(within(page).getByText("Document details & fees")).toBeVisible()
		expect(within(page).getByText("Signers & signing")).toBeVisible()
		expect(
			within(page).getByText(/Assign Signer Roles and Select Schedule|Signer roles/)
		).toBeVisible()

		const docs = within(page).getByRole("region", { name: "Documents" })
		expect(within(docs).getByText("1 document")).toBeVisible()
		expect(within(page).queryByRole("button", { name: /Review/ })).not.toBeInTheDocument()
		fireEvent.click(within(docs).getByRole("button", { name: /Documents/ }))
		expect(within(docs).getByText("deed.pdf")).toBeVisible()
		expect(within(docs).getByText("Purpose: company")).toBeVisible()
		expect(within(docs).getByRole("button", { name: /Review/ })).toBeVisible()
		expect(within(docs).getByRole("button", { name: /Save/ })).toBeVisible()
		expect(within(docs).getByRole("button", { name: "Remove" })).toBeVisible()

		expect(within(page).getByText(/Total quoted/)).toBeVisible()
		const cancel = within(page).getByRole("button", { name: "Cancel" })
		const send = within(page).getByRole("button", { name: "Send quote" })
		for (const button of [cancel, send]) {
			expect(button).toHaveClass("rounded-xl", "h-12", "text-base")
			expect(button).not.toHaveClass("rounded-full")
		}
		expect(send).toHaveAttribute("type", "submit")
		expect(send).toHaveAttribute("form", "send-review-quote-form")

		fireEvent.click(within(page).getByRole("button", { name: /Back to reviews/ }))
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it("keeps the desktop modal when not on mobile", () => {
		viewport.mobile = false
		renderDialog(<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />)

		expect(screen.queryByTestId("send-quote-mobile-page")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Back to reviews/ })).not.toBeInTheDocument()
		expect(screen.queryByRole("region", { name: "Documents" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Review/ })).toBeVisible()
		expect(screen.getByText("eDST is non-refundable.")).toBeVisible()
		expect(screen.getByRole("button", { name: "Send quote" })).not.toHaveClass("rounded-xl")
	})
})
