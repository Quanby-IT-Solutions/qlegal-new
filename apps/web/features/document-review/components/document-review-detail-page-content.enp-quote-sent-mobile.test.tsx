import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { EDST_SESSION_START_BLOCKED_TITLE } from "@/features/edst/lib/edst-session-start-gate"
import { resetRealtimeEventGuard } from "@/features/realtime/lib/realtime-event-guard"

import { DocumentReviewDetailPageContent } from "./document-review-detail-page-content"

const edstGate = vi.hoisted(() => ({
	appointment: false,
	documentReviewRequest: false,
	lastEdstEnabled: undefined as boolean | undefined,
}))

vi.mock("@/features/edst/api/edst.hooks", () => ({
	useSessionStartBlockedByEdst: (
		source: "appointment" | "documentReviewRequest",
		_id: string | null | undefined,
		enabled: boolean
	) => {
		edstGate.lastEdstEnabled = enabled
		return enabled ? edstGate[source] : false
	},
	useSessionStartBlockedByUnreviewedDetails: (
		source: "appointment" | "documentReviewRequest",
		_id: string | null | undefined,
		enabled: boolean
	) => (enabled ? edstGate[source] : false),
}))

const signedDocs = vi.hoisted(() => ({ list: [] as Array<{ appointmentId: string }> }))

vi.mock("@/features/signed/api/signed.hooks", () => ({
	useSignedDocumentsQuery: () => ({ isSuccess: true, data: signedDocs.list }),
}))

const viewport = vi.hoisted(() => ({ mobile: false }))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => viewport.mobile,
}))

vi.mock("./mobile/pdf-first-page-thumbnail", () => ({
	PdfFirstPageThumbnail: () => <div data-testid="pdf-thumbnail" />,
}))

vi.mock("@/features/appointments/api/session-presence.hooks", () => ({
	useEnpAnchorStatusQuery: () => ({
		data: { anchorCaptured: true, anchorFresh: true },
		isPending: false,
	}),
}))

const routerPush = vi.hoisted(() => vi.fn())
const confirmPaymentMutate = vi.hoisted(() => vi.fn())
const rejectPaymentMutate = vi.hoisted(() => vi.fn())
const fetchProof = vi.hoisted(() =>
	vi.fn().mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png" })
)

vi.mock("@/features/appointments/lib/export-session-charges", () => ({
	fetchQuotePaymentProof: fetchProof,
}))
const rejectMutate = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const startCtcMutate = vi.hoisted(() => vi.fn())
const prepareQuicksign = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const toastError = vi.hoisted(() => vi.fn())

vi.mock("../lib/launch-review-quicksign", () => ({
	prepareReviewQuicksignSession: prepareQuicksign,
}))

vi.mock("sonner", async importOriginal => ({
	...(await importOriginal<typeof import("sonner")>()),
	toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn(), info: vi.fn() }),
}))

const requestFixture: DocumentReviewRequest = {
	id: "review_123",
	clientId: "client_123",
	clientName: "Maya Cruz",
	clientEmail: "maya@example.com",
	enpId: "enp_123",
	enpName: "Atty. Reyes",
	title: "Affidavit",
	note: "Need notarization.",
	companyRetainerName: null,
	notarizationType: "acknowledgment",
	sessionMode: "remote",
	signingMode: "live",
	appointmentPurpose: "notarization",
	hybridParticipants: [],
	hybridSetupConfirmedAt: null,
	hybridSetupLockedAt: null,
	status: "quote_sent",
	proposedSlots: [],
	rejectionReason: null,
	declineReason: null,
	quoteSentAt: "2026-09-04T01:00:00.000Z",
	quoteNotes: "Ready for payment.",
	quoteProposedSlots: [],
	requiresQuoteAvailabilitySlots: false,
	quoteScheduledAt: null,
	quoteDurationMinutes: null,
	quoteTotalPhp: 1500,
	quoteAppointmentId: "apt_quote",
	approvedAppointmentId: null,
	approvedPath: null,
	activeQuicksignProjectId: null,
	quicksignQueue: null,
	notarizationComplete: false,
	participantsTimeline: [],
	expectedSessionSignerCount: 2,
	sessionSignerRoles: ["enp", "principal"],
	sessionSignerSlots: [],
	childAppointmentIds: [],
	uploadLimitMb: 15,
	offersOpenUntil: null,
	offers: [],
	alreadyApprovedByViewer: false,
	declinedByViewer: false,
	viewerDeclineReason: null,
	viewerBusyWithExclusiveUpload: false,
	respondedAt: null,
	files: [
		{
			fileObjectId: "file_123",
			displayName: "affidavit.pdf",
			documentType: "Affidavit",
			mimeType: "application/pdf",
			sizeBytes: 1024,
			sortOrder: 0,
			notarizationType: "acknowledgment",
			feePhp: 1500,
			edstCount: 0,
			signingMode: "live",
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
			sessionSignerSlots: [],
			enpDocumentTypeId: null,
			quicksignProjectId: null,
			createdAt: "2026-09-04T00:00:00.000Z",
		},
	],
	createdAt: "2026-09-04T00:00:00.000Z",
	updatedAt: "2026-09-04T01:00:00.000Z",
}

let requestData = requestFixture
let requestPending = false
let profileData: unknown = { role: "user" }
let appointmentData: Appointment | undefined
let paymentStatusData: unknown
const clientKyc = {
	clientName: "Maya Cruz",
	governmentIdType: "Philippine National ID" as string | null,
	front: {
		fileObjectId: "kyc_front",
		contentType: "image/jpeg",
		url: "https://cdn.example.com/front.jpg",
		expiresInSeconds: 900,
	} as { fileObjectId: string; contentType: string; url: string; expiresInSeconds: number } | null,
	back: null as {
		fileObjectId: string
		contentType: string
		url: string
		expiresInSeconds: number
	} | null,
}
const appointmentRefetchMock = vi.fn()
const refetchMock = vi.fn()
const socketHandlers = new Map<string, (payload: never) => void>()

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useCancelDocumentReviewRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useClaimDocumentReviewRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useRejectDocumentReviewRequestMutation: () => ({
		mutateAsync: rejectMutate,
		isPending: false,
	}),
	useSaveHybridParticipantsMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useStartCtcCertificationMutation: () => ({ mutateAsync: startCtcMutate, isPending: false }),
	useRemoveDocumentReviewFileMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useReplaceDocumentReviewFileMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useDocumentReviewRequestQuery: () => ({
		data: requestData,
		isPending: requestPending,
		isError: false,
		refetch: refetchMock,
	}),
	useDocumentReviewClientKycIdQuery: () => ({
		data: clientKyc,
		isLoading: false,
		isError: false,
	}),
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn((event: string, handler: (payload: never) => void) => {
		socketHandlers.set(event, handler)
		return () => socketHandlers.delete(event)
	}),
	subscribeQlegalSocketConnected: () => () => {},
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: profileData }),
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		data: appointmentData,
		refetch: appointmentRefetchMock,
	}),
	useBookingQuotePaymentStatusQuery: () => ({
		data: paymentStatusData,
		isPending: false,
		refetch: vi.fn(),
	}),
	useCancelAppointmentMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
	useSetQuotePaymentDeadlineMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useConfirmExternalQuotePaymentMutation: () => ({
		mutate: confirmPaymentMutate,
		isPending: false,
	}),
	useRejectExternalQuotePaymentMutation: () => ({
		mutate: rejectPaymentMutate,
		isPending: false,
	}),
}))

vi.mock("@/features/appointments/components/client-cancel-appointment-button", () => ({
	ClientCancelAppointmentButton: () => <button type="button">Cancel appointment</button>,
}))

vi.mock("@/features/appointments/components/external-payment-review-card", () => ({
	ExternalPaymentReviewCard: () => <div>External payment review</div>,
}))

vi.mock("@/features/appointments/components/meeting/meeting-payment-qr", () => ({
	MeetingPaymentQrCanvas: ({ label }: { label?: string }) => (
		<div role="img" aria-label={label ?? "QR code"} />
	),
}))

vi.mock("@/features/appointments/components/appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: ({ appointmentId }: { appointmentId: string }) => (
		<div data-testid={`payment-receipt-${appointmentId}`}>Payment receipt</div>
	),
}))

vi.mock("@/features/appointments/components/appointment-enp-change-request-panel", () => ({
	AppointmentEnpChangeRequestPanel: () => (
		<div>
			<div>Lawyer Change Requested</div>
			<button type="button">Accept Change</button>
			<button type="button">Deny Change</button>
		</div>
	),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: routerPush, replace: vi.fn() }),
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock("./document-review-quote-dialog", () => ({
	DocumentReviewQuoteDialog: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">Quote dialog</div> : null,
}))

vi.mock("./document-review-offers-dialog", () => ({
	DocumentReviewOffersDialog: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">Offers dialog</div> : null,
}))

vi.mock("./enp-review-document-dialog", () => ({ EnpReviewDocumentDialog: () => null }))
vi.mock("./upload-review-file-version-button", () => ({
	canUploadReviewFileVersion: () => false,
	CTC_SOURCE_COPY_LOCKED_NOTE: "The source copy is locked.",
	UploadReviewFileVersionButton: () => null,
}))
vi.mock("./ctc-decision-panel", () => ({ CtcDecisionPanel: () => null }))
vi.mock("./ctc-certified-copy", async () => ({
	...(await vi.importActual<Record<string, unknown>>("./ctc-certified-copy")),
	CtcCertifiedCopyButton: () => <button type="button">Download certified copy</button>,
}))
vi.mock("./ctc-payment-section", () => ({
	CtcPaymentSection: () => null,
	scrollToCtcPaymentSection: () => undefined,
}))
vi.mock("./replace-review-file-version-button", () => ({
	DOCUMENT_REVIEW_REPLACE_ADVISORY:
		"Please review the uploaded document to ensure it is correct. If changes are needed, click Replace to upload a new version.",
	ReplaceReviewFileVersionButton: ({ displayName }: { displayName?: string | null }) => (
		<button type="button" aria-label={`Replace ${displayName ?? "document"}`}>
			Replace
		</button>
	),
}))
vi.mock("@/features/messages/components/dm-peer-chat-sheet", () => ({
	DmPeerChatSheet: ({ open }: { open: boolean }) =>
		open ? <div data-testid="qchat-sheet-open" /> : null,
}))
vi.mock("@/features/messages/components/dm-peer-unread-badge", () => ({
	DmPeerUnreadBadge: ({ peerUserId }: { peerUserId: string | null }) => (
		<span data-testid="dm-peer-unread-badge" data-peer={peerUserId ?? ""} />
	),
}))

vi.mock("./send-review-quote-dialog", () => ({
	SendReviewQuoteDialog: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">Send quote dialog</div> : null,
}))

vi.mock("@/features/edst/components/edst-details-card", () => ({
	EdstDetailsCard: ({ source, id }: { source: string; id: string }) => (
		<div data-testid="edst-details" data-source={source} data-id={id} />
	),
}))

vi.mock("./split-ren-child-meeting-actions", () => ({
	SplitRenChildMeetingActions: ({ childAppointmentIds }: { childAppointmentIds: string[] }) => (
		<div data-testid="split-ren-actions">
			{childAppointmentIds.map((id, index) => (
				<a key={id} href={`/appointments/${id}/lobby`}>
					{index === 0 ? "Start Client meeting" : `Start Witness ${index} meeting`}
				</a>
			))}
		</div>
	),
}))

const enpProfile = {
	id: "enp_123",
	role: "enp",
	email: "enptestaccount@yopmail.com",
	phone: "+639150032340",
}

const quoteSentRequest: DocumentReviewRequest = {
	...requestFixture,
	title: "QS-W4P5K-K30XC",
	clientName: "clients Testing",
	clientEmail: "clienttestaccount@yopmail.com",
	clientPhone: "+639967867867",
	quotePaymentChannel: "external",
	quoteExpiresAt: null,
	files: [
		{
			...requestFixture.files[0],
			displayName: "QS-W4P5K-K30XC.pdf",
			clientSigningDetails: {
				mode: "live" as const,
				partyStructure: "single" as const,
				principalCapacity: "individual" as const,
				notarizationMode: "remote" as const,
				parties: [{ partyIndex: 0, name: "clients Testing", signingStatus: "to_sign" as const }],
			},
		} as DocumentReviewRequest["files"][number],
	],
} as DocumentReviewRequest

function paymentStatus(proofStatus: "submitted" | "rejected" | null) {
	return {
		paid: false,
		amountDuePhp: 160,
		totalFeePhp: 160,
		externalPayment: {
			details: {
				method: "gcash",
				accountName: "kaskadd",
				accountNumber: "09623218142",
				bankName: null,
			},
			proofStatus,
			referenceNo: proofStatus === "submitted" ? "12313" : null,
			proofSubmittedAt: proofStatus === "submitted" ? "2026-12-05T08:23:00.000Z" : null,
			rejectionReason: proofStatus === "rejected" ? "Not received" : null,
		},
	}
}

function renderPage() {
	return render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
}

function footer() {
	return screen.getByTestId("enp-quote-footer")
}

const FOOTER_SHAPE = ["h-12", "rounded-xl", "text-base"]

describe("DocumentReviewDetailPageContent — mobile ENP quote sent", () => {
	beforeEach(() => {
		viewport.mobile = true
		profileData = enpProfile
		requestData = quoteSentRequest
		requestPending = false
		appointmentData = undefined
		paymentStatusData = paymentStatus(null)
		confirmPaymentMutate.mockReset()
		rejectPaymentMutate.mockReset()
		fetchProof.mockClear()
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: true,
				blob: async () => new Blob(["%PDF"], { type: "application/pdf" }),
			})
		)
		vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview")
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
	})

	afterEach(() => {
		viewport.mobile = false
		vi.restoreAllMocks()
	})

	it("state A: status card, Direct payment card and the Cancel quote / Send payment notice footer", () => {
		renderPage()
		const status = screen.getByRole("region", { name: "Request status" })
		expect(within(status).getByText("QS-W4P5K-K30XC")).toBeVisible()
		expect(within(status).getByText("clients Testing")).toBeVisible()
		expect(
			within(status).getByText("Waiting for the client to review and pay your quote.")
		).toBeVisible()
		expect(within(status).getByRole("status")).toHaveAttribute("data-tone", "waiting")

		const payment = screen.getByRole("region", { name: "Direct payment" })
		expect(within(payment).getByText("Waiting for payment")).toBeVisible()
		expect(within(payment).getByText("₱160")).toBeVisible()
		expect(within(payment).getByText("GCash")).toBeVisible()
		expect(within(payment).getByText("kaskadd")).toBeVisible()
		expect(within(payment).getByText("09623218142")).toBeVisible()
		expect(within(payment).getByRole("button", { name: "Copy mobile number" })).toBeVisible()
		expect(
			within(payment).getByText("The client hasn't uploaded proof of payment yet.")
		).toBeVisible()
		expect(within(payment).queryByRole("button", { name: /confirm|reject|view proof/i })).toBeNull()
		// The desktop review card and inline button row are not rendered on phones.
		expect(screen.queryByText("External payment review")).toBeNull()
		expect(screen.queryByRole("button", { name: "QChat" })).toBeNull()

		const bar = footer()
		const buttons = within(bar).getAllByRole("button")
		expect(buttons.map(button => button.textContent)).toEqual([
			"Cancel quote",
			"Send payment notice",
		])
		for (const button of buttons) {
			for (const token of FOOTER_SHAPE) expect(button.className.split(/\s+/)).toContain(token)
			expect(button.className).not.toContain("rounded-full")
		}
		expect(bar.className).toContain("grid-cols-2")
		expect(screen.getAllByRole("button", { name: "Cancel quote" })).toHaveLength(1)
		expect(screen.getAllByRole("button", { name: "Send payment notice" })).toHaveLength(1)
	})

	it("state A: Send payment notice opens the payment window as a bottom sheet", async () => {
		renderPage()
		fireEvent.click(within(footer()).getByRole("button", { name: "Send payment notice" }))
		const sheet = await screen.findByTestId("payment-window-sheet")
		expect(sheet).toHaveAttribute("data-side", "bottom")
		expect(within(sheet).getByText("Payment window")).toBeVisible()
		expect(within(sheet).getByRole("button", { name: /Send notice/ })).toBeVisible()
	})

	it("state A: Cancel quote opens the existing cancel-quote dialog", async () => {
		renderPage()
		fireEvent.click(within(footer()).getByRole("button", { name: "Cancel quote" }))
		expect(await screen.findByRole("dialog", { name: "Cancel quote" })).toBeVisible()
	})

	it("drops the Documents row from session details and keeps contact details collapsed", () => {
		renderPage()
		const details = screen.getByRole("region", { name: "Session details" })
		expect(within(details).getByText("Quote")).toBeVisible()
		expect(within(details).getByText("Recording")).toBeVisible()
		expect(
			within(details).getByText(
				"Only parties who opted in can access the session recordings after the meeting."
			)
		).toBeVisible()
		expect(within(details).queryByText("Documents")).toBeNull()
		expect(screen.queryByText("1 document", { selector: "p" })).toBeNull()

		const parties = screen.getByRole("region", { name: "Signing parties" })
		expect(within(parties).getByText("REN")).toBeVisible()
		expect(within(parties).getByText("Unsigned")).toBeVisible()

		const contact = screen.getByRole("region", { name: "Contact details" })
		const toggle = within(contact).getByRole("button", { name: /Contact details/ })
		expect(toggle).toHaveAttribute("aria-expanded", "false")
		expect(within(contact).getByText("Client, ENP and Secretary")).toBeVisible()
		expect(within(contact).queryByText("clienttestaccount@yopmail.com")).not.toBeVisible()
		fireEvent.click(toggle)
		expect(toggle).toHaveAttribute("aria-expanded", "true")
		expect(within(contact).getByText("clienttestaccount@yopmail.com")).toBeVisible()
		expect(within(contact).getByText("enptestaccount@yopmail.com")).toBeVisible()
		expect(within(contact).getByText("You")).toBeVisible()
		expect(within(contact).getByText("Not assigned")).toBeVisible()
	})

	it("shows the client ID card with Download PDF disabled when no ID is on file", () => {
		const front = clientKyc.front
		clientKyc.front = null
		try {
			renderPage()
			const card = screen.getByRole("region", { name: "Client ID" })
			expect(
				within(card).getByText("No KYC ID image is on file for this client yet.")
			).toBeVisible()
			expect(within(card).queryByText("Government ID on file")).toBeNull()
			expect(within(card).getByRole("button", { name: "Download PDF" })).toBeDisabled()
		} finally {
			clientKyc.front = front
		}
	})

	it("QChat is a round 56px FAB with the unread badge, hidden while Documents is open", () => {
		renderPage()
		const fab = screen.getByTestId("enp-qchat-fab")
		expect(fab).toHaveAccessibleName("Open QChat")
		expect(fab.className).toContain("rounded-full")
		expect(fab.className).toContain("size-14")
		expect(within(fab).getByTestId("dm-peer-unread-badge")).toHaveAttribute(
			"data-peer",
			"client_123"
		)
		fireEvent.click(fab)
		expect(screen.getByTestId("qchat-sheet-open")).toBeInTheDocument()

		const sheet = screen.getByRole("region", { name: "Documents" })
		fireEvent.click(within(sheet).getByRole("button", { expanded: false }))
		expect(screen.queryByTestId("enp-qchat-fab")).toBeNull()
	})

	it("Documents sheet: hint, Used for signing, View opens the single-document preview, Replace", async () => {
		renderPage()
		const sheet = screen.getByRole("region", { name: "Documents" })
		expect(within(sheet).getByText("1 document")).toBeVisible()
		fireEvent.click(within(sheet).getByRole("button", { expanded: false }))
		expect(
			within(sheet).getByText(
				"Check it against the client's government ID. If anything is wrong, Replace uploads a new version."
			)
		).toBeVisible()
		expect(within(sheet).getByText("Used for signing")).toBeVisible()
		expect(within(sheet).getByText(/· Latest version/)).toBeVisible()
		expect(within(sheet).queryByRole("button", { name: /^Preview / })).toBeNull()
		expect(within(sheet).getByRole("button", { name: "Replace QS-W4P5K-K30XC.pdf" })).toBeVisible()

		fireEvent.click(within(sheet).getByRole("button", { name: "View QS-W4P5K-K30XC.pdf" }))
		const preview = await screen.findByRole("dialog")
		expect(within(preview).getByText("QS-W4P5K-K30XC.pdf")).toBeVisible()
		expect(within(preview).getByText("Document 1 of 1 · 1.0 KB")).toBeVisible()
		fireEvent.click(within(preview).getByRole("button", { name: "Close preview" }))
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
	})

	it("hides the inline PDF preview, the boxed review note and the disabled Upload button", () => {
		renderPage()
		expect(screen.queryByText("Review the document beside the client’s government ID.")).toBeNull()
		expect(
			screen.queryByText(
				"Please review the uploaded document to ensure it is correct. If changes are needed, click Replace to upload a new version."
			)
		).toBeNull()
		expect(screen.queryByTitle(/Document preview/)).toBeNull()
	})

	it("state B: green status, reference and time, and a single View proof footer button", () => {
		paymentStatusData = paymentStatus("submitted")
		renderPage()
		const status = screen.getByRole("region", { name: "Request status" })
		expect(within(status).getByText("Client submitted proof of payment.")).toBeVisible()
		expect(within(status).getByRole("status")).toHaveAttribute("data-tone", "success")

		const payment = screen.getByRole("region", { name: "Direct payment" })
		expect(within(payment).getByText("Proof submitted")).toBeVisible()
		expect(within(payment).getByText("Reference no.")).toBeVisible()
		expect(within(payment).getByText("12313")).toBeVisible()
		expect(within(payment).getByText("Submitted")).toBeVisible()
		expect(
			within(payment).queryByText("The client hasn't uploaded proof of payment yet.")
		).toBeNull()

		const bar = footer()
		const buttons = within(bar).getAllByRole("button")
		expect(buttons).toHaveLength(1)
		expect(buttons[0]).toHaveTextContent("View proof")
		for (const token of FOOTER_SHAPE) expect(buttons[0]!.className.split(/\s+/)).toContain(token)
		expect(bar.className).toContain("grid-cols-1")
		expect(screen.queryByRole("button", { name: "Send payment notice" })).toBeNull()
		expect(screen.queryByRole("button", { name: "Cancel quote" })).toBeNull()
	})

	it("proof sheet: shows the proof and details, Confirm payment calls the existing mutation", async () => {
		paymentStatusData = paymentStatus("submitted")
		renderPage()
		fireEvent.click(within(footer()).getByRole("button", { name: "View proof" }))
		const sheet = await screen.findByTestId("enp-proof-sheet")
		expect(within(sheet).getByText("Proof of payment")).toBeVisible()
		expect(await within(sheet).findByRole("img", { name: "Proof of payment" })).toBeVisible()
		expect(fetchProof).toHaveBeenCalledWith("apt_quote")
		expect(within(sheet).getByText("12313")).toBeVisible()
		expect(within(sheet).getByText("₱160")).toBeVisible()
		expect(
			within(sheet).getByText("Check that the amount arrived in your account before confirming.")
		).toBeVisible()
		const reject = within(sheet).getByRole("button", { name: "Reject payment" })
		const confirm = within(sheet).getByRole("button", { name: "Confirm payment" })
		for (const button of [reject, confirm]) {
			for (const token of FOOTER_SHAPE) expect(button.className.split(/\s+/)).toContain(token)
		}
		fireEvent.click(confirm)
		expect(confirmPaymentMutate).toHaveBeenCalledWith({ id: "apt_quote" }, expect.any(Object))
		expect(rejectPaymentMutate).not.toHaveBeenCalled()
	})

	it("proof sheet: Reject asks for a reason first, then calls the existing reject mutation", async () => {
		paymentStatusData = paymentStatus("submitted")
		renderPage()
		fireEvent.click(within(footer()).getByRole("button", { name: "View proof" }))
		const sheet = await screen.findByTestId("enp-proof-sheet")
		fireEvent.click(within(sheet).getByRole("button", { name: "Reject payment" }))
		expect(await within(sheet).findByText("Reject proof of payment")).toBeVisible()
		const submit = within(sheet).getByRole("button", { name: "Reject proof" })
		expect(submit).toBeDisabled()
		expect(within(sheet).getByText("0 / 500")).toBeVisible()
		const reason = within(sheet).getByLabelText("Reason")
		fireEvent.change(reason, { target: { value: "   " } })
		expect(submit).toBeDisabled()
		fireEvent.click(within(sheet).getByRole("button", { name: "Back" }))
		expect(await within(sheet).findByRole("button", { name: "Confirm payment" })).toBeVisible()
		fireEvent.click(within(sheet).getByRole("button", { name: "Reject payment" }))
		fireEvent.change(within(sheet).getByLabelText("Reason"), {
			target: { value: "The amount hasn't arrived yet." },
		})
		const enabled = within(sheet).getByRole("button", { name: "Reject proof" })
		expect(enabled).toBeEnabled()
		fireEvent.click(enabled)
		expect(rejectPaymentMutate).toHaveBeenCalledWith(
			{ id: "apt_quote", reason: "The amount hasn't arrived yet." },
			expect.any(Object)
		)
		expect(confirmPaymentMutate).not.toHaveBeenCalled()
	})

	it("a rejected proof goes back to state A", () => {
		paymentStatusData = paymentStatus("rejected")
		renderPage()
		expect(screen.getByText("Waiting for the client to review and pay your quote.")).toBeVisible()
		expect(screen.getByText("Waiting for new proof")).toBeVisible()
		expect(within(footer()).getByRole("button", { name: "Cancel quote" })).toBeVisible()
		expect(within(footer()).getByRole("button", { name: "Send payment notice" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "View proof" })).toBeNull()
	})

	it("desktop is unchanged: no mobile cards, dock or footer", () => {
		viewport.mobile = false
		paymentStatusData = paymentStatus("submitted")
		renderPage()
		expect(screen.queryByRole("region", { name: "Request status" })).toBeNull()
		expect(screen.queryByTestId("enp-quote-footer")).toBeNull()
		expect(screen.queryByTestId("enp-qchat-fab")).toBeNull()
		expect(screen.queryByRole("region", { name: "Documents" })).toBeNull()
		expect(screen.getByText("External payment review")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Cancel quote" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Send payment notice" })).toBeVisible()
		expect(screen.getByRole("button", { name: "QChat" })).toBeVisible()
		expect(screen.getByRole("heading", { level: 1, name: "QS-W4P5K-K30XC" })).toBeVisible()
		expect(screen.getByText("Contact details")).toBeVisible()
	})
})
