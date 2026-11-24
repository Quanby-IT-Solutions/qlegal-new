import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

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

function quotedTotal() {
	return screen.getByText(/Total quoted/).textContent
}

describe("SendReviewQuoteDialog session duration", () => {
	it.each(["remote", "hybrid"] as const)(
		"keeps Choose Your Session Duration as the only length control on a %s notarization quote",
		async sessionMode => {
			const user = userEvent.setup()
			renderDialog(
				<SendReviewQuoteDialog request={reviewRequest(sessionMode)} open onOpenChange={vi.fn()} />
			)

			expect(screen.queryByRole("button", { name: "Add 30 min" })).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: "Remove 30 min" })).not.toBeInTheDocument()
			expect(screen.queryByText(/First 30 minutes included/)).not.toBeInTheDocument()
			expect(screen.queryByText("Session length")).not.toBeInTheDocument()

			expect(
				screen.getByRole("heading", { name: "Choose Your Session Duration" })
			).toBeInTheDocument()
			const oneHour = screen.getByRole("radio", { name: /1 Hour/ })
			const twoHours = screen.getByRole("radio", { name: /2 Hours/ })
			expect(oneHour).toBeInTheDocument()
			expect(twoHours).toBeInTheDocument()
			expect(screen.getByRole("radio", { name: /30 Minutes/ })).toHaveAttribute(
				"aria-checked",
				"true"
			)

			const initialTotal = quotedTotal()
			await user.click(oneHour)

			expect(oneHour).toHaveAttribute("aria-checked", "true")
			expect(quotedTotal()).not.toBe(initialTotal)
		}
	)
})
