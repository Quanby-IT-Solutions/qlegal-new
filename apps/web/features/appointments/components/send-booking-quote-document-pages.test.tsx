import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { SendBookingQuoteDialog } from "@/features/appointments/components/send-booking-quote-dialog"

const quoteMutations = vi.hoisted(() => ({
	booking: vi.fn(),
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
	attachments: [] as Array<{ fileObjectId: string; documentName: string }>,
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
		insufficientQredits: false,
		shortfall: 0,
	},
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: fixtures.profile, isLoading: false }),
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useSendBookingQuoteMutation: () => ({
		mutate: quoteMutations.booking,
		isPending: false,
		error: null,
	}),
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
	}
})

function renderDialog(ui: ReactElement) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function bookingAppointment() {
	return {
		id: "apt_1",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		expectedSessionSignerCount: 2,
		bookingPaymentMethod: "cash",
		clientRecordingRequested: false,
		enpRecordingRequested: false,
	} as unknown as Appointment
}

function openQuote(files: Array<{ fileObjectId: string; documentName: string }>) {
	fixtures.attachments = files
	return renderDialog(
		<SendBookingQuoteDialog appointment={bookingAppointment()} open onOpenChange={vi.fn()} />
	)
}

beforeEach(() => {
	quoteMutations.booking.mockReset()
	fixtures.attachments = []
})

describe("Send booking quote document pages", () => {
	it("keeps a single document on one card without pager controls", async () => {
		openQuote([{ fileObjectId: "file_1", documentName: "Affidavit of Loss.pdf" }])

		const card = await screen.findByRole("button", { name: "View" })
		expect(card).toBeInTheDocument()
		expect(screen.getByPlaceholderText("e.g. 1500")).toHaveValue(500)
		expect(screen.queryByText(/Document 1 of/)).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Show next document" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Show previous document" })).not.toBeInTheDocument()
	})

	it("shows one document at a time and keeps each document's draft", async () => {
		const user = userEvent.setup()
		openQuote([
			{ fileObjectId: "file_1", documentName: "Affidavit of Loss.pdf" },
			{ fileObjectId: "file_2", documentName: "Special Power of Attorney.pdf" },
			{ fileObjectId: "file_3", documentName: "Board Resolution.pdf" },
		])

		expect(await screen.findByRole("heading", { name: /Document 1 of 3/ })).toHaveTextContent(
			"Affidavit of Loss.pdf"
		)
		expect(screen.queryByText("Special Power of Attorney.pdf")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Show previous document" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Show next document" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Next document" })).toBeEnabled()
		expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument()

		const feeInput = screen.getByPlaceholderText("e.g. 1500")
		fireEvent.change(feeInput, { target: { value: "800" } })

		await user.click(screen.getByRole("button", { name: "Next document" }))
		expect(screen.getByRole("heading", { name: /Document 2 of 3/ })).toHaveTextContent(
			"Special Power of Attorney.pdf"
		)
		expect(screen.getByPlaceholderText("e.g. 1500")).toHaveValue(500)
		expect(screen.queryByText("Affidavit of Loss.pdf")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Next document" })).toBeEnabled()

		await user.click(screen.getByRole("button", { name: "Next document" }))
		expect(screen.getByRole("heading", { name: /Document 3 of 3/ })).toHaveTextContent(
			"Board Resolution.pdf"
		)
		expect(screen.getByRole("button", { name: "Show next document" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Send quote" })).toBeEnabled()

		await user.click(screen.getByRole("button", { name: "Show previous document" }))
		expect(screen.getByRole("heading", { name: /Document 2 of 3/ })).toHaveTextContent(
			"Special Power of Attorney.pdf"
		)
		expect(screen.getByRole("button", { name: "Next document" })).toBeEnabled()

		await user.click(screen.getByRole("button", { name: "Show previous document" }))
		expect(screen.getByRole("heading", { name: /Document 1 of 3/ })).toHaveTextContent(
			"Affidavit of Loss.pdf"
		)
		await waitFor(() => {
			expect(screen.getByPlaceholderText("e.g. 1500")).toHaveValue(800)
		})
		expect(screen.getByRole("button", { name: "Show previous document" })).toBeDisabled()
		expect(quoteMutations.booking).not.toHaveBeenCalled()
	})
})
