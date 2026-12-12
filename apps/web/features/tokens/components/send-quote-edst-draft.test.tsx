import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { SendBookingQuoteDialog } from "@/features/appointments/components/send-booking-quote-dialog"
import { SendReviewQuoteDialog } from "@/features/document-review/components/send-review-quote-dialog"

const fixtures = vi.hoisted(() => ({
	profile: {
		id: "enp_1",
		firstName: "Ada",
		lastName: "Notary",
		name: "Ada Notary",
		paymentsModuleEnabled: false,
		vatRegistrationType: "non_vat",
		notarialActRates: { acknowledgment: 500 },
		directorySpecializations: ["acknowledgment"],
		externalPaymentDetails: null,
	},
	attachments: [{ fileObjectId: "file_1", documentName: "Affidavit of Loss" }],
	bookedTypes: [] as unknown[],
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
	},
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: fixtures.profile, isLoading: false }),
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({
		isLoading: false,
		data: fixtures.attachments,
	}),
	useAppointmentBookedDocumentTypesQuery: () => ({
		isLoading: false,
		data: fixtures.bookedTypes,
	}),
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
		useAppointmentQreditPreview: () => fixtures.qreditPreview,
		useDocumentReviewQreditPreview: () => fixtures.qreditPreview,
	}
})

function renderDialog(ui: ReactElement) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function rowText(label: string): string {
	const row = screen.getByText(label).parentElement
	if (!row) throw new Error(`Missing quotation row: ${label}`)
	return row.textContent ?? ""
}

const booking = {
	id: "apt_1",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	expectedSessionSignerCount: 2,
	bookingPaymentMethod: "cash",
	clientRecordingRequested: false,
	enpRecordingRequested: false,
} as unknown as Appointment

const reviewRequest = {
	id: "rev_1",
	status: "in_review",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	enpId: "enp_1",
	expectedSessionSignerCount: 2,
	files: [
		{
			fileObjectId: "file_1",
			displayName: "Affidavit of Loss",
			documentType: "Affidavit of Loss",
			notarizationType: "acknowledgment",
			signingMode: "live",
			expectedSessionSignerCount: 2,
		},
	],
} as unknown as DocumentReviewRequest

function expectUnsplitServiceFee() {
	expect(screen.queryByText("Electronic Documentary Stamp Tax (eDST)")).not.toBeInTheDocument()
	expect(screen.queryByText("₱30")).not.toBeInTheDocument()
	expect(screen.queryByText("₱470")).not.toBeInTheDocument()
	expect(rowText("ENP notarial act fee")).toContain("₱500")
	expect(rowText("Qredits consumed (5)")).toContain("₱250")
	expect(rowText("Subtotal")).toContain("₱750")
	expect(rowText("TOTAL")).toContain("₱750")
}

describe.each([
	{
		name: "Send booking quote",
		open: () =>
			renderDialog(<SendBookingQuoteDialog appointment={booking} open onOpenChange={vi.fn()} />),
	},
	{
		name: "Send review quote",
		open: () =>
			renderDialog(<SendReviewQuoteDialog request={reviewRequest} open onOpenChange={vi.fn()} />),
	},
])("$name eDST draft", ({ open }) => {
	it("shows the full service fee before an amount is typed", () => {
		open()
		expect(screen.getByLabelText("Amount per stamp (PHP)")).toHaveValue(null)
		expectUnsplitServiceFee()
	})

	it("keeps an explicit zero off the quotation", () => {
		open()
		fireEvent.change(screen.getByLabelText("Amount per stamp (PHP)"), { target: { value: "0" } })
		expect(screen.getByLabelText("Amount per stamp (PHP)")).toHaveValue(0)
		expect(screen.getByPlaceholderText("e.g. 1500")).toHaveValue(500)
		expectUnsplitServiceFee()
	})

	it("splits only the amount typed into the draft", () => {
		open()
		fireEvent.change(screen.getByLabelText("Amount per stamp (PHP)"), { target: { value: "45" } })
		expect(screen.getByLabelText("Amount per stamp (PHP)")).toHaveValue(45)
		expect(screen.getByPlaceholderText("e.g. 1500")).toHaveValue(545)
		expect(rowText("ENP notarial act fee")).toContain("₱500")
		expect(rowText("Electronic Documentary Stamp Tax (eDST)")).toContain("₱45")
		expect(rowText("Qredits consumed (5)")).toContain("₱250")
		expect(rowText("Subtotal")).toContain("₱795")
		expect(rowText("TOTAL")).toContain("₱795")
		expect(screen.queryByText("₱30")).not.toBeInTheDocument()
	})
})
