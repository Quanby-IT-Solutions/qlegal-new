import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	REN_SESSION_DURATION_ADVISORY,
	REN_SESSION_DURATION_ADVISORY_EXTENSION,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { ZERO_CONSULTATION_FEE_HELPER } from "@/features/appointments/components/external-paid-quote-statement"

import { SHARED_SESSION_ADMISSION_LINE } from "../lib/admission-mode-labels"

import { SendReviewQuoteDialog } from "./send-review-quote-dialog"

const viewport = vi.hoisted(() => ({ mobile: true }))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => viewport.mobile,
}))

vi.mock("@/core/components/scrollable-pdf-preview", () => ({
	ScrollablePdfPreview: ({ title }: { title: string; src: string }) => (
		<div data-testid="pdf-preview">{title}</div>
	),
}))

vi.mock("../lib/review-file-actions", async () => {
	const actual = await vi.importActual("../lib/review-file-actions")
	return {
		...(actual as Record<string, unknown>),
		fetchReviewFileBlob: vi.fn(async () => new Blob(["%PDF-1.4"], { type: "application/pdf" })),
	}
})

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


const TIMER_HELPER =
	"You have 30 minutes from approval to send this quote. The client sees the same timer."
const UNSIGNED_DESC = "Principal signs during the session."
const SIGNED_DESC = "Signature already affixed before this session."
const CHOOSE_DURATION_HELPER =
	"Choose how long to book. You can extend during a live REN session for an extra fee."
const EXTENSION_HELPER =
	"During an ongoing REN session you can request an extension of 30 minutes or 1 hour. Additional fees apply."
const ZERO_QUOTE_HELPER =
	"₱0 quote — the client only needs to accept. Remarks above are shown to them."
const ZERO_CONSULTATION_ACCEPT_HELPER = "₱0 consultation — the client only needs to accept."
const SET_CONSULTATION_TIME_HELPER = "Set the consultation time (Philippine time)."
const PLEASE_SCHEDULE_HELPER =
	"Please schedule the appointment in advance of the current time slot."
const EDST_NONE_HELPER = "No documentary stamp attached yet."
const EDST_USE_PLUS_HELPER = "Use + to attach a documentary stamp for this document."
const EDST_ENTER_AMOUNT_HELPER =
	"Enter the amount per stamp and ATC code — total DST is amount × quantity."
const EDST_ATC_FORMAT_HELPER = "Letters and numbers only; no spaces or special characters."
const IEN_SAME_TIME_HELPER =
	"Same time = one session. Different times = separate signing windows. You always sign last — set schedules for clients and witnesses only."
const SIGNS_LAST_HELPER = "Signs last — schedule follows the other signers."
const DEFAULT_NOTARIZATION_HELPERS = [
	TIMER_HELPER,
	UNSIGNED_DESC,
	SIGNED_DESC,
	SHARED_SESSION_ADMISSION_LINE,
	CHOOSE_DURATION_HELPER,
	"Recommended Session Duration",
	REN_SESSION_DURATION_ADVISORY,
	REN_SESSION_DURATION_ADVISORY_EXTENSION,
	EXTENSION_HELPER,
	PLEASE_SCHEDULE_HELPER,
	EDST_ENTER_AMOUNT_HELPER,
	EDST_ATC_FORMAT_HELPER,
]

function expectTexts(texts: string[], present: boolean) {
	for (const text of texts) {
		if (present) {
			expect(screen.getByText(text)).toBeInTheDocument()
		} else {
			expect(screen.queryByText(text)).not.toBeInTheDocument()
		}
	}
}

function consultationRequest() {
	return {
		id: "rev_consultation",
		status: "pending",
		sessionMode: "remote",
		appointmentPurpose: "consultation",
		enpId: "enp_1",
		clientName: "Client Example",
		offersOpenUntil: new Date(Date.now() + 28 * 60_000).toISOString(),
		files: [],
		...({} as object),
	} as unknown as DocumentReviewRequest
}

function inPersonRequest() {
	return {
		...pendingRequest(),
		id: "rev_in_person",
		sessionMode: "in_person",
	} as unknown as DocumentReviewRequest
}

function zeroEdstRequest() {
	const file = {
		...reviewFile("file_copy", "copy.pdf"),
		notarizationType: "copy_certification",
		documentType: "Certified true copy",
	}
	return {
		...pendingRequest(),
		id: "rev_zero_edst",
		files: [file],
	} as unknown as DocumentReviewRequest
}

function expectLaterInDocument(earlier: Element, later: Element) {
	expect(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
		Node.DOCUMENT_POSITION_FOLLOWING
	)
}

describe("SendReviewQuoteDialog mobile page", () => {
	beforeEach(() => {
		// cmdk (desktop searchable Select) scrolls the active option into view; jsdom has no layout.
		Element.prototype.scrollIntoView = vi.fn()
	})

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

		const totalRow = within(page).getByText(/Total quoted/)
		expect(totalRow).toBeVisible()
		expect(totalRow).toHaveClass("flex", "w-full", "justify-between")
		expect(totalRow.className).not.toMatch(/(?:^|\s)truncate(?:\s|$)/)
		const amount = totalRow.querySelector("span")
		expect(amount).toBeTruthy()
		expect(amount).toHaveClass("whitespace-nowrap", "shrink-0")
		expect(amount?.className).not.toMatch(/(?:^|\s)truncate(?:\s|$)/)
		const cancel = within(page).getByRole("button", { name: "Cancel" })
		const send = within(page).getByRole("button", { name: "Send quote" })
		expectLaterInDocument(totalRow, cancel)
		expect(cancel.parentElement).toHaveClass("grid", "grid-cols-2")
		for (const button of [cancel, send]) {
			expect(button).toHaveClass("rounded-xl", "h-12", "text-base")
			expect(button).not.toHaveClass("rounded-full")
		}
		expect(send).toHaveAttribute("type", "submit")
		expect(send).toHaveAttribute("form", "send-review-quote-form")

		fireEvent.click(within(page).getByRole("button", { name: /Back to reviews/ }))
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it("uses an opaque page and overlay so the reviews list cannot show through", () => {
		viewport.mobile = true
		renderDialog(<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />)

		const page = screen.getByTestId("send-quote-mobile-page")
		const overlay = document.querySelector("[data-slot=dialog-overlay]")
		expect(overlay).toBeTruthy()

		const translucentBg = /(?:^|\s)(?:bg-transparent|bg-\S+\/\d+)(?:\s|$)/
		for (const el of [page, overlay as HTMLElement]) {
			expect(el.className).not.toMatch(translucentBg)
		}

		expect(page).toHaveClass("bg-muted", "inset-0", "z-50", "h-dvh")
		expect(page).not.toHaveClass("top-14")
		expect(page).not.toHaveClass("z-[55]")
		expect(page.className).toContain("pt-[env(safe-area-inset-top)]")
		expect(overlay).toHaveClass("bg-background", "inset-0", "z-50", "opacity-100")
		expect(overlay).not.toHaveClass("top-14")
		expect(overlay).not.toHaveClass("z-[55]")

		const docs = within(page).getByRole("region", { name: "Documents" })
		const footer = within(page).getByText(/Total quoted/).parentElement
		expect(docs.className).toMatch(/(?:^|\s)bg-background(?:\s|$)/)
		expect(docs.className).not.toMatch(translucentBg)
		expect(footer?.className).toMatch(/(?:^|\s)bg-background(?:\s|$)/)
		expect(footer?.className).not.toMatch(translucentBg)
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
		const desktopTotal = screen.getByText(/Total quoted/)
		expect(desktopTotal.className).not.toMatch(/(?:^|\s)(?:flex|w-full|justify-between|truncate)(?:\s|$)/)
		expect(desktopTotal.querySelector("span")?.className).not.toMatch(
			/(?:^|\s)(?:truncate|whitespace-nowrap|shrink-0)(?:\s|$)/
		)
		const desktopCancel = screen.getByRole("button", { name: "Cancel" })
		expect(desktopCancel.parentElement).toHaveClass("flex")
		expect(desktopCancel.parentElement).not.toHaveClass("grid", "grid-cols-2")
		expect(desktopTotal.parentElement).toHaveClass("flex-wrap")
		expect(desktopTotal.parentElement).not.toHaveClass("flex-col")

		const dialog = screen.getByRole("dialog")
		expect(dialog).not.toHaveAttribute("data-testid", "send-quote-mobile-page")
		expect(dialog).not.toHaveClass("bg-muted")
		expect(dialog).not.toHaveClass("top-14")
		expect(dialog).not.toHaveClass("z-[55]")
		const overlay = document.querySelector("[data-slot=dialog-overlay]")
		expect(overlay).toHaveClass("bg-black/10")
		expect(overlay).not.toHaveClass("bg-background")
		expect(overlay).not.toHaveClass("top-14")
		expect(overlay).not.toHaveClass("z-[55]")
	})

	it("opens a Select as a bottom sheet and updates the value when an option is picked", async () => {
		viewport.mobile = true
		renderDialog(<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />)

		fireEvent.click(screen.getByRole("combobox", { name: "Notarial act" }))
		const sheet = await screen.findByTestId("mobile-picker-sheet")
		expect(sheet).toHaveAttribute("data-side", "bottom")
		expect(sheet).toHaveClass("z-50")
		expect(sheet).not.toHaveClass("z-[55]")
		expectLaterInDocument(screen.getByTestId("send-quote-mobile-page"), sheet)
		expect(within(sheet).getByText("Notarial act")).toBeVisible()
		expect(
			within(sheet).getByRole("option", { name: /Acknowledgment|Acknowledgement/i })
		).toBeVisible()

		const jurat = within(sheet).queryByRole("option", { name: /^Jurat$/i })
		const oath = within(sheet).queryByRole("option", { name: /Oath/i })
		const option = jurat ?? oath
		expect(option).toBeTruthy()
		const label = option!.textContent ?? ""
		fireEvent.pointerDown(option!, { pointerId: 1, button: 0, clientX: 10, clientY: 10 })
		fireEvent.pointerUp(option!, { pointerId: 1, button: 0, clientX: 10, clientY: 10 })

		await waitFor(() => expect(screen.queryByTestId("mobile-picker-sheet")).not.toBeInTheDocument())
		expect(screen.getByRole("combobox", { name: "Notarial act" })).toHaveTextContent(label)
	})

	it("keeps desktop Select dropdowns as popovers, not sheets", async () => {
		viewport.mobile = false
		renderDialog(<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />)

		expect(screen.queryByTestId("send-quote-mobile-page")).not.toBeInTheDocument()
		const dialog = screen.getByRole("dialog")
		expect(dialog).not.toHaveClass("bg-muted")
		expect(dialog).not.toHaveClass("top-14")
		expect(dialog).not.toHaveClass("z-[55]")
		const overlay = document.querySelector("[data-slot=dialog-overlay]")
		expect(overlay).toHaveClass("bg-black/10")
		expect(overlay).not.toHaveClass("bg-background")
		expect(overlay).not.toHaveClass("top-14")
		expect(overlay).not.toHaveClass("z-[55]")

		fireEvent.click(screen.getByRole("combobox", { name: "Notarial act" }))
		expect(screen.queryByTestId("mobile-picker-sheet")).not.toBeInTheDocument()
		const listbox = await screen.findByRole("listbox")
		expect(
			listbox.closest("[data-slot=dialog-content],[data-testid=mobile-picker-sheet]")
		).toBeNull()
		expect(within(listbox).getByRole("option", { name: /Jurat|Oath/i })).toBeVisible()
	})

	it("hides static helper copy on mobile and keeps every line on desktop", () => {
		viewport.mobile = true
		const { unmount } = renderDialog(
			<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />
		)
		expectTexts([...DEFAULT_NOTARIZATION_HELPERS, ZERO_QUOTE_HELPER], false)
		expect(screen.queryByText(EDST_NONE_HELPER)).not.toBeInTheDocument()
		expect(screen.queryByText(EDST_USE_PLUS_HELPER)).not.toBeInTheDocument()
		expect(screen.getByText("Time left to send quote")).toBeVisible()
		expect(screen.getByText("Unsigned")).toBeVisible()
		expect(screen.getByText("Signed")).toBeVisible()
		expect(screen.getByText("eDST stamps")).toBeVisible()
		expect(screen.getByText("eDST is non-refundable")).toBeVisible()
		expect(screen.getByText("Choose Your Session Duration")).toBeVisible()
		expect(screen.getByRole("radio", { name: /30 Minutes/ })).toBeVisible()
		expect(screen.getByRole("radio", { name: /1 Hour/ })).toBeVisible()
		expect(screen.getByRole("radio", { name: /2 Hours/ })).toBeVisible()
		unmount()

		viewport.mobile = false
		const desktop = renderDialog(
			<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />
		)
		expectTexts(DEFAULT_NOTARIZATION_HELPERS, true)
		desktop.unmount()

		const previousRates = fixtures.profile.notarialActRates
		fixtures.profile.notarialActRates = { acknowledgment: 0, jurat: 0 }
		try {
			viewport.mobile = true
			const zeroMobile = renderDialog(
				<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />
			)
			expectTexts([ZERO_QUOTE_HELPER], false)
			zeroMobile.unmount()

			viewport.mobile = false
			renderDialog(
				<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />
			)
			expectTexts([ZERO_QUOTE_HELPER], true)
		} finally {
			fixtures.profile.notarialActRates = previousRates
		}
	})

	it("hides in-person same-time helpers on mobile and keeps them on desktop", () => {
		viewport.mobile = true
		const { unmount } = renderDialog(
			<SendReviewQuoteDialog request={inPersonRequest()} open onOpenChange={vi.fn()} />
		)
		expectTexts([IEN_SAME_TIME_HELPER, SIGNS_LAST_HELPER, PLEASE_SCHEDULE_HELPER], false)
		unmount()

		viewport.mobile = false
		renderDialog(<SendReviewQuoteDialog request={inPersonRequest()} open onOpenChange={vi.fn()} />)
		expectTexts([IEN_SAME_TIME_HELPER, SIGNS_LAST_HELPER, PLEASE_SCHEDULE_HELPER], true)
	})

	it("hides empty eDST helper copy on mobile and keeps it on desktop", () => {
		const previous = fixtures.profile.directorySpecializations
		fixtures.profile.directorySpecializations = [...previous, "copy_certification"]
		try {
			viewport.mobile = true
			const { unmount } = renderDialog(
				<SendReviewQuoteDialog request={zeroEdstRequest()} open onOpenChange={vi.fn()} />
			)
			expectTexts([EDST_NONE_HELPER, EDST_USE_PLUS_HELPER], false)
			expect(screen.getByText("eDST stamps")).toBeVisible()
			unmount()

			viewport.mobile = false
			renderDialog(
				<SendReviewQuoteDialog request={zeroEdstRequest()} open onOpenChange={vi.fn()} />
			)
			expectTexts([EDST_NONE_HELPER, EDST_USE_PLUS_HELPER], true)
		} finally {
			fixtures.profile.directorySpecializations = previous
		}
	})

	it("hides consultation helper copy on mobile and keeps it on desktop", () => {
		viewport.mobile = true
		const { unmount } = renderDialog(
			<SendReviewQuoteDialog request={consultationRequest()} open onOpenChange={vi.fn()} />
		)
		expectTexts(
			[SET_CONSULTATION_TIME_HELPER, ZERO_CONSULTATION_FEE_HELPER, ZERO_CONSULTATION_ACCEPT_HELPER],
			false
		)
		unmount()

		viewport.mobile = false
		renderDialog(
			<SendReviewQuoteDialog request={consultationRequest()} open onOpenChange={vi.fn()} />
		)
		expectTexts(
			[SET_CONSULTATION_TIME_HELPER, ZERO_CONSULTATION_FEE_HELPER, ZERO_CONSULTATION_ACCEPT_HELPER],
			true
		)
	})

	it("opens the Document type picker sheet above the send-quote page in portal order", async () => {
		viewport.mobile = true
		renderDialog(<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />)

		const page = screen.getByTestId("send-quote-mobile-page")
		fireEvent.click(screen.getByRole("combobox", { name: "Document type" }))
		const sheet = await screen.findByTestId("mobile-picker-sheet")
		expect(sheet).toHaveAttribute("data-side", "bottom")
		expect(within(sheet).getByText("Document type")).toBeVisible()
		expect(sheet).toHaveClass("z-50")
		expect(page).toHaveClass("z-50")
		expect(sheet).not.toHaveClass("z-[55]")
		expectLaterInDocument(page, sheet)
	})

	it("opens the client upload preview for one document on mobile Review and keeps form state on back", async () => {
		viewport.mobile = true
		const request = {
			...pendingRequest(),
			files: [
				{ ...reviewFile("file_1", "deed.pdf"), mimeType: "application/pdf", sizeBytes: 2048 },
				{ ...reviewFile("file_2", "affidavit.pdf"), mimeType: "application/pdf", sizeBytes: 4096 },
			],
		}
		renderDialog(<SendReviewQuoteDialog request={request} open onOpenChange={vi.fn()} />)

		const page = screen.getByTestId("send-quote-mobile-page")
		fireEvent.click(screen.getByRole("radio", { name: /1 Hour/ }))
		expect(screen.getByRole("radio", { name: /1 Hour/ })).toHaveAttribute("aria-checked", "true")

		const docs = within(page).getByRole("region", { name: "Documents" })
		fireEvent.click(within(docs).getByRole("button", { name: /Documents/ }))
		const affidavitRow = within(docs).getByText("affidavit.pdf").closest("div.space-y-3")
		expect(affidavitRow).toBeTruthy()
		fireEvent.click(within(affidavitRow as HTMLElement).getByRole("button", { name: /Review/ }))

		const preview = await screen.findByRole("dialog", { name: /affidavit\.pdf/i })
		expect(preview).toHaveClass("z-50")
		expect(preview).not.toHaveClass("z-[55]")
		expectLaterInDocument(screen.getByTestId("send-quote-mobile-page"), preview)
		expect(within(preview).getByRole("button", { name: "Close preview" })).toBeVisible()
		expect(within(preview).getByText("Document 1 of 1 · 4.0 KB")).toBeVisible()
		expect(within(preview).getByText("Document 1 of 1")).toBeVisible()
		expect(within(preview).queryByText("deed.pdf")).not.toBeInTheDocument()
		expect(await within(preview).findByTestId("pdf-preview")).toHaveTextContent("affidavit.pdf")
		expect(within(preview).getByRole("button", { name: "Previous document" })).toBeDisabled()
		expect(within(preview).getByRole("button", { name: "Next document" })).toBeDisabled()

		expect(screen.getByTestId("send-quote-mobile-page")).toBeInTheDocument()
		fireEvent.click(within(preview).getByRole("button", { name: "Close preview" }))
		await waitFor(() => expect(screen.queryByRole("button", { name: "Close preview" })).not.toBeInTheDocument())
		expect(screen.getByTestId("send-quote-mobile-page")).toBeVisible()
		expect(screen.getByRole("radio", { name: /1 Hour/ })).toHaveAttribute("aria-checked", "true")
		expect(screen.getByRole("combobox", { name: "Notarial act" })).toBeVisible()
	})

	it("keeps desktop Review on the existing document dialog, not the upload preview sheet", async () => {
		viewport.mobile = false
		renderDialog(<SendReviewQuoteDialog request={pendingRequest()} open onOpenChange={vi.fn()} />)

		fireEvent.click(screen.getByRole("button", { name: /Review/ }))
		await waitFor(() => {
			expect(screen.getByText(/Review the uploaded document/)).toBeInTheDocument()
		})
		expect(screen.queryByRole("button", { name: "Close preview" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Previous document" })).not.toBeInTheDocument()
		expect(screen.queryByTestId("send-quote-mobile-page")).not.toBeInTheDocument()
		expect(screen.queryByTestId("pdf-preview")).not.toBeInTheDocument()
		const quoteDialog = screen.getByRole("dialog", { name: /Send quote/i })
		expect(quoteDialog).not.toHaveClass("bg-muted")
		expect(quoteDialog).not.toHaveClass("inset-0")
		expect(quoteDialog).not.toHaveClass("top-14")
		expect(quoteDialog).not.toHaveClass("z-[55]")
	})

})
