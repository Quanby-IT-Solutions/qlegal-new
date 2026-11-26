import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	FEE_REMARKS_REQUIRED_MESSAGE,
	type Appointment,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { SendBookingQuoteDialog } from "@/features/appointments/components/send-booking-quote-dialog"
import { SendReviewQuoteDialog } from "@/features/document-review/components/send-review-quote-dialog"

const ZERO_HELPER = /A ₱0 fee is not charged/
const CONSULTATION_HELPER = /A ₱0 consultation fee is not charged/
const KEPT = "Kept for the book"

Element.prototype.scrollIntoView ??= vi.fn()

const quoteMutations = vi.hoisted(() => ({
	booking: vi.fn(),
	review: vi.fn(),
}))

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
	attachments: [{ fileObjectId: "file_1", documentName: "Affidavit of Loss" }] as Array<{
		fileObjectId: string
		documentName: string
	}>,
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

vi.mock("@/core/components/field-help", () => ({
	FieldHelp: ({ label, children }: { label: string; children: React.ReactNode }) => (
		<div>
			<button type="button" aria-label={label}>
				{label}
			</button>
			<div role="tooltip">{children}</div>
		</div>
	),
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
	useMyEnpBusyHoldsQuery: () => ({
		data: { date: "2026-11-17", timeZone: "Asia/Manila", holds: [] },
		isPending: false,
		isError: false,
		refetch: () => Promise.resolve(),
	}),
	// TakenSchedulesForDay calls both and picks by invite mode. These quotes are not
	// invite-mode, so the invite query is disabled and its result goes unread.
	useEnpBusyHoldsQuery: () => ({
		data: { date: "2026-11-17", timeZone: "Asia/Manila", holds: [] },
		isPending: false,
		isError: false,
		refetch: () => Promise.resolve(),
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

vi.mock("@/features/document-review/api/document-review.hooks", async () => {
	const actual = await vi.importActual("@/features/document-review/api/document-review.hooks")
	return {
		...(actual as Record<string, unknown>),
		useSendDocumentReviewQuoteMutation: () => ({
			mutate: quoteMutations.review,
			isPending: false,
			error: null,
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
	}
}

function bookingAppointment(purpose: "notarization" | "consultation" = "notarization") {
	return {
		id: "apt_1",
		sessionMode: "remote",
		appointmentPurpose: purpose,
		expectedSessionSignerCount: 2,
		bookingPaymentMethod: "cash",
		clientRecordingRequested: false,
		enpRecordingRequested: false,
	} as unknown as Appointment
}

function reviewRequest(
	files: ReturnType<typeof reviewFile>[],
	purpose: "notarization" | "consultation" = "notarization"
) {
	return {
		id: "rev_1",
		status: "in_review",
		sessionMode: "remote",
		appointmentPurpose: purpose,
		enpId: "enp_1",
		expectedSessionSignerCount: 2,
		files,
	} as unknown as DocumentReviewRequest
}

const dialogs = [
	{
		name: "Send booking quote",
		kind: "booking" as const,
		open: (files = [reviewFile("file_1", "Affidavit of Loss")]) => {
			fixtures.attachments = files.map(file => ({
				fileObjectId: file.fileObjectId,
				documentName: file.displayName,
			}))
			return renderDialog(
				<SendBookingQuoteDialog appointment={bookingAppointment()} open onOpenChange={vi.fn()} />
			)
		},
	},
	{
		name: "Send review quote",
		kind: "review" as const,
		open: (files = [reviewFile("file_1", "Affidavit of Loss")]) =>
			renderDialog(
				<SendReviewQuoteDialog request={reviewRequest(files)} open onOpenChange={vi.fn()} />
			),
	},
]

function feeInputs() {
	return screen.getAllByPlaceholderText("e.g. 1500")
}

function setFee(index: number, value: string) {
	fireEvent.change(feeInputs()[index]!, { target: { value } })
}

/**
 * The review dialog keeps the fee help (DST note, ₱0 helper) behind an "About this fee"
 * tooltip; the booking dialog shows it inline. Open every closed tooltip before reading it.
 */
function revealFeeHelp() {
	for (const button of screen.queryAllByRole("button", { name: "About this fee" })) {
		if (button.getAttribute("aria-expanded") !== "true") fireEvent.click(button)
	}
}

function expectHelperText(matcher: RegExp | string, count = 1) {
	revealFeeHelp()
	const matches = screen.getAllByText(matcher)
	expect(matches).toHaveLength(count)
	return matches[0]!
}

function expectNoHelperText(matcher: RegExp | string) {
	revealFeeHelp()
	expect(screen.queryByText(matcher)).not.toBeInTheDocument()
}

function expectZeroHelper(count: number) {
	expectHelperText(ZERO_HELPER, count)
	expect(screen.queryByText(/Remarks are required for the notarial book/)).not.toBeInTheDocument()
}

function expectReasonSelect(count: number) {
	expect(screen.getAllByRole("combobox", { name: "Remarks" })).toHaveLength(count)
	expect(screen.queryByLabelText("Waiver reason")).not.toBeInTheDocument()
}

function expectNoRemarksTextarea() {
	// The reason select is also named "Remarks"; only the free-text box must be absent.
	expect(screen.queryByLabelText("Required remarks")).not.toBeInTheDocument()
	expect(screen.queryByRole("textbox", { name: "Remarks" })).not.toBeInTheDocument()
}

async function chooseRateOrReason(label: string, index = 0) {
	const user = userEvent.setup()
	await user.click(screen.getAllByRole("combobox", { name: "Remarks" })[index]!)
	await user.click(await screen.findByRole("option", { name: label }))
}

async function setOtherRemarks(value: string, index = 0) {
	await chooseRateOrReason("Other", index)
	fireEvent.change(screen.getAllByLabelText("Required remarks")[index]!, {
		target: { value },
	})
}

function expectNoRemarksControls() {
	expectNoHelperText(ZERO_HELPER)
	expectNoRemarksTextarea()
	expect(screen.queryByRole("combobox", { name: "Remarks" })).not.toBeInTheDocument()
	expect(screen.queryByLabelText("Waiver reason")).not.toBeInTheDocument()
}

function fillEdst(index: number, amount = "30") {
	fireEvent.change(screen.getAllByLabelText("Amount paid (PHP)")[index]!, {
		target: { value: amount },
	})
	fireEvent.change(screen.getAllByLabelText("ATC code")[index]!, { target: { value: "DS2114" } })
}

function confirmReviewLines(count: number) {
	const types = screen.getAllByRole("checkbox", {
		name: "I confirm the document type.",
	})
	const signing = screen.getAllByRole("checkbox", {
		name: "I confirm that I have corrected and updated the Client Signing Status.",
	})
	for (let index = 0; index < count; index++) {
		fireEvent.click(types[index]!)
		fireEvent.click(signing[index]!)
	}
}

beforeEach(() => {
	// jsdom has no scrollIntoView; the dialogs scroll the active field into view.
	Element.prototype.scrollIntoView = vi.fn()
	quoteMutations.booking.mockClear()
	quoteMutations.review.mockClear()
	fixtures.attachments = [{ fileObjectId: "file_1", documentName: "Affidavit of Loss" }]
	vi.spyOn(toast, "error").mockImplementation(() => 0)
})

describe.each(dialogs)("$name zero-fee remarks", ({ open, kind }) => {
	it("shows a required rate or reason on a positive fee without the ₱0 helper", async () => {
		open()
		expect(feeInputs()[0]).toHaveValue(500)
		expectNoHelperText(ZERO_HELPER)
		expectReasonSelect(1)
		expectNoRemarksTextarea()
	})

	it("shows the ₱0 helper, keeps Other remarks when the fee changes, and hides remarks for presets", async () => {
		open()
		setFee(0, "0")
		expectZeroHelper(1)
		expectReasonSelect(1)
		expectNoRemarksTextarea()
		await setOtherRemarks(KEPT)

		setFee(0, "100")
		expectNoHelperText(ZERO_HELPER)
		expectReasonSelect(1)
		expect(feeInputs()[0]).toHaveValue(100)
		expect(screen.getByLabelText("Required remarks")).toHaveValue(KEPT)

		setFee(0, "0")
		expectZeroHelper(1)
		expect(screen.getByLabelText("Required remarks")).toHaveValue(KEPT)
	})

	it("keeps the controls for an empty or invalid fee and the existing remarks error", async () => {
		open()
		setFee(0, "")
		expectZeroHelper(1)
		expectReasonSelect(1)
		setFee(0, "abc")
		expectZeroHelper(1)
		expectReasonSelect(1)
		expect(feeInputs()[0]).toHaveValue(null)

		fireEvent.submit(
			document.getElementById(
				kind === "booking" ? "send-booking-quote-form" : "send-review-quote-form"
			)!
		)
		expect(toast.error).toHaveBeenCalledWith(expect.stringContaining(FEE_REMARKS_REQUIRED_MESSAGE))
		expect(quoteMutations.booking).not.toHaveBeenCalled()
		expect(quoteMutations.review).not.toHaveBeenCalled()
	})

	it("keeps the DST note on a charged line and with the ₱0 helper when the fee is waived", async () => {
		open()
		fillEdst(0, "45")
		const dstNote = expectHelperText(/DST \(₱45\) stays on the document/)
		expect(dstNote.textContent).not.toMatch(ZERO_HELPER)
		expectReasonSelect(1)
		expectNoRemarksTextarea()

		setFee(0, "0")
		expectHelperText(/DST \(₱45\) stays on the document/)
		expectHelperText(ZERO_HELPER)
		expectReasonSelect(1)
	})

	it("shows the rate or reason on both documents in a mixed quote, with the ₱0 helper only on ₱0", async () => {
		open([
			reviewFile("file_1", "Affidavit of Loss"),
			reviewFile("file_2", "Special Power of Attorney"),
		])
		expect(feeInputs()).toHaveLength(1)
		setFee(0, "0")
		expectZeroHelper(1)
		expectReasonSelect(1)
		expectNoRemarksTextarea()
		fireEvent.click(screen.getByRole("button", { name: "Show next document" }))
		expect(feeInputs()).toHaveLength(1)
		expect(feeInputs()[0]).toHaveValue(500)
		expectNoHelperText(ZERO_HELPER)
		expectReasonSelect(1)
		expectNoRemarksTextarea()
	})
})

describe("consultation quotes", () => {
	it("keeps the consultation helper and no notarial remarks on a booking", async () => {
		renderDialog(
			<SendBookingQuoteDialog
				appointment={bookingAppointment("consultation")}
				open
				onOpenChange={vi.fn()}
			/>
		)
		expectHelperText(CONSULTATION_HELPER)
		expectNoRemarksControls()
		setFee(0, "0")
		expectHelperText(CONSULTATION_HELPER)
		expectNoRemarksControls()
	})

	it("keeps the consultation helper and no notarial remarks on a review", async () => {
		renderDialog(
			<SendReviewQuoteDialog
				request={reviewRequest([reviewFile("file_1", "Consultation notes")], "consultation")}
				open
				onOpenChange={vi.fn()}
			/>
		)
		expectHelperText(CONSULTATION_HELPER)
		expectNoRemarksControls()
		fireEvent.change(screen.getByPlaceholderText("e.g. 500"), { target: { value: "0" } })
		expectHelperText(CONSULTATION_HELPER)
		expectNoRemarksControls()
	})
})

describe("send quote payloads", () => {
	it("keeps spaces when typing Other remarks and submits the typed text", async () => {
		const user = userEvent.setup()
		dialogs[0]!.open()
		await chooseRateOrReason("Other")
		const field = screen.getByLabelText("Required remarks")
		await user.type(field, "with tax added")
		expect(field).toHaveValue("with tax added")
		fillEdst(0, "30")
		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))

		expect(quoteMutations.booking).toHaveBeenCalledTimes(1)
		const payload = quoteMutations.booking.mock.calls[0]![0] as {
			lineItems: Array<{ fileObjectId: string; feeRemarks?: string }>
		}
		expect(payload.lineItems).toEqual([
			expect.objectContaining({ fileObjectId: "file_1", feeRemarks: "with tax added" }),
		])
	})

	it("sends a retained remark on a charged booking line and a ₱0 line", async () => {
		dialogs[0]!.open([
			reviewFile("file_1", "Affidavit of Loss"),
			reviewFile("file_2", "Special Power of Attorney"),
		])
		setFee(0, "0")
		await setOtherRemarks(KEPT)
		setFee(0, "100")
		expect(screen.getByLabelText("Required remarks")).toHaveValue(KEPT)
		fillEdst(0, "30")
		fireEvent.click(screen.getByRole("button", { name: "Show next document" }))
		setFee(0, "0")
		await chooseRateOrReason("Pro bono or legal aid")
		fillEdst(0, "30")

		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))

		expect(quoteMutations.booking).toHaveBeenCalledTimes(1)
		const payload = quoteMutations.booking.mock.calls[0]![0] as {
			lineItems: Array<{ fileObjectId: string; feePhp: number; feeRemarks?: string }>
		}
		expect(
			payload.lineItems.map(line => ({
				fileObjectId: line.fileObjectId,
				feeRemarks: line.feeRemarks,
			}))
		).toEqual([
			{ fileObjectId: "file_1", feeRemarks: KEPT },
			{ fileObjectId: "file_2", feeRemarks: "Pro bono or legal aid" },
		])
		expect(payload.lineItems[0]!.feePhp).toBeGreaterThan(0)
		expect(payload.lineItems[1]!.feePhp).toBe(0)
	})

	it("sends a retained remark on a charged review line and a ₱0 line", async () => {
		dialogs[1]!.open([
			reviewFile("file_1", "Affidavit of Loss"),
			reviewFile("file_2", "Special Power of Attorney"),
		])
		setFee(0, "0")
		await setOtherRemarks(KEPT)
		setFee(0, "100")
		expect(screen.getByLabelText("Required remarks")).toHaveValue(KEPT)
		fillEdst(0, "30")
		confirmReviewLines(1)
		fireEvent.click(screen.getByRole("button", { name: "Show next document" }))
		setFee(0, "0")
		await chooseRateOrReason("Pro bono or legal aid")
		fillEdst(0, "30")
		confirmReviewLines(1)
		fireEvent.click(screen.getByRole("radio", { name: "Cash" }))
		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))

		expect(quoteMutations.review).toHaveBeenCalledTimes(1)
		const payload = quoteMutations.review.mock.calls[0]![0] as {
			lineItems: Array<{ fileObjectId: string; feePhp: number; feeRemarks?: string }>
		}
		expect(
			payload.lineItems.map(line => ({
				fileObjectId: line.fileObjectId,
				feeRemarks: line.feeRemarks,
			}))
		).toEqual([
			{ fileObjectId: "file_1", feeRemarks: KEPT },
			{ fileObjectId: "file_2", feeRemarks: "Pro bono or legal aid" },
		])
		expect(payload.lineItems[0]!.feePhp).toBeGreaterThan(0)
		expect(payload.lineItems[1]!.feePhp).toBe(0)
	})
})
