import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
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

describe("DocumentReviewDetailPageContent", () => {
	beforeEach(() => {
		edstGate.appointment = false
		edstGate.documentReviewRequest = false
		viewport.mobile = false
		requestData = requestFixture
		requestPending = false
		profileData = { role: "user" }
		appointmentData = undefined
		paymentStatusData = undefined
		signedDocs.list = []
		refetchMock.mockReset()
		appointmentRefetchMock.mockReset()
		routerPush.mockReset()
		rejectMutate.mockReset()
		rejectMutate.mockResolvedValue(undefined)
		socketHandlers.clear()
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
		vi.restoreAllMocks()
	})

	it("shows per-party signing status on the client and ENP upload detail", () => {
		const withParties = {
			...requestFixture,
			files: [
				{
					...requestFixture.files[0],
					signingMode: "pre_signed" as const,
					clientSigningDetails: {
						mode: "pre_signed" as const,
						partyStructure: "multiple" as const,
						principalCapacity: "individual" as const,
						parties: [
							{
								partyIndex: 0,
								name: "clients Testing",
								signingStatus: "pre_signed" as const,
								signedAt: "2026-10-01",
								signedLocation: "Manila",
							},
							{
								partyIndex: 1,
								name: "Ana Reyes",
								role: "witness" as const,
								signingStatus: "to_sign" as const,
								signedAt: null,
								signedLocation: null,
							},
						],
					},
				},
			],
		}
		requestData = withParties
		const clientView = render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
		expect(screen.getByText(/clients Testing — Principal — Manila/)).toBeVisible()
		expect(screen.getByText("Pre-signed")).toBeVisible()
		expect(screen.getByText("Unsigned")).toBeVisible()
		clientView.unmount()

		profileData = { id: "enp_123", role: "enp" }
		requestData = { ...withParties, enpId: "enp_123" }
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
		expect(screen.getByText(/clients Testing — Principal — Manila/)).toBeVisible()
		expect(screen.getByText("Pre-signed")).toBeVisible()
		expect(screen.getByText("Unsigned")).toBeVisible()
	})

	it("shows the client's mobile number on the contact details", () => {
		requestData = { ...requestFixture, clientPhone: "+639171234567" }

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Contact details")).toBeVisible()
		expect(screen.queryByText("Upload details")).not.toBeInTheDocument()
		expect(screen.queryByText("Timeline history")).not.toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Status" })).not.toBeInTheDocument()
		expect(screen.getByText("+639171234567")).toBeVisible()
	})

	it("shows the client-noted company retainer to the ENP", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			enpId: "enp_123",
			companyRetainerName: "Acme Holdings",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText(/Client noted company retainer:/)).toBeVisible()
		expect(screen.getByText("Acme Holdings")).toBeVisible()
	})

	it("hides the company retainer hint from the client", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			companyRetainerName: "Acme Holdings",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByText(/Client noted company retainer:/)).not.toBeInTheDocument()
	})

	it("shows the client note on consultation details for the ENP", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			enpId: "enp_123",
			title: "Consultation",
			appointmentPurpose: "consultation",
			note: "talk about intellectual property about the project that i think has been stolen from me.",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("status", { name: "Client note" })).toBeVisible()
		expect(screen.getByText("Client note:")).toBeVisible()
		expect(
			screen.getByText(
				/talk about intellectual property about the project that i think has been stolen from me\./
			)
		).toBeVisible()
	})

	it("labels the same note as Your note for the client", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			note: "Please review the attached SPA.",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("status", { name: "Your note" })).toBeVisible()
		expect(screen.getByText("Your note:")).toBeVisible()
		expect(screen.getByText(/Please review the attached SPA\./)).toBeVisible()
	})

	it("omits the note callout when the request has no note", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			enpId: "enp_123",
			note: null,
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("status", { name: "Client note" })).not.toBeInTheDocument()
		expect(screen.queryByText("Client note:")).not.toBeInTheDocument()
	})

	it("keeps Open IEN session disabled until View Details (eDST) is saved", () => {
		edstGate.documentReviewRequest = true
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			sessionMode: "in_person",
			approvedPath: "quicksign",
			activeQuicksignProjectId: "qs_1",
			enpId: "enp_123",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const openIen = screen.getByRole("button", { name: "Open IEN session" })
		expect(openIen).toBeDisabled()
		expect(openIen).toHaveAttribute("title", "Review details and EDST in View Details first.")
		expect(screen.getByText(/Review details and EDST in View Details first/)).toBeVisible()
	})

	it("shows Cancel for the ENP on a paid IEN (quicksign) before Open IEN session", () => {
		edstGate.documentReviewRequest = false
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			sessionMode: "in_person",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_ien_shell",
			activeQuicksignProjectId: "qs_1",
			enpId: "enp_123",
		}
		appointmentData = {
			id: "apt_ien_shell",
			status: "confirmed",
			sessionMode: "in_person",
			enpId: "enp_123",
			clientId: "client_123",
			clientName: "Maya Cruz",
			title: "Affidavit",
			canRejoin: false,
			canStart: true,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Open IEN session" })).toBeVisible()
		expect(screen.queryByRole("link", { name: "Start meeting" })).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Start REN" })).not.toBeInTheDocument()
	})

	it("keeps Start REN available when no eDST was added", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			sessionMode: "remote",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canStart: true,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
	})

	it("keeps Start REN disabled for the ENP until saved eDST details when stamps were added", () => {
		edstGate.appointment = true
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			sessionMode: "remote",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canStart: true,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(edstGate.lastEdstEnabled).toBe(true)
		expect(screen.getByRole("button", { name: "Start REN" })).toBeDisabled()
		expect(screen.queryByRole("link", { name: "Start REN" })).not.toBeInTheDocument()
	})

	it("asks the ENP for eDST details on the upload after an IEN quote is paid", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			sessionMode: "in_person",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_payment_shell",
			enpId: "enp_123",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const card = screen.getByTestId("edst-details")
		expect(card).toHaveAttribute("data-source", "documentReviewRequest")
		expect(card).toHaveAttribute("data-id", "review_123")
	})

	it("shows the assigned secretary the same IEN eDST card", () => {
		profileData = { id: "sec_1", role: "secretary" }
		requestData = {
			...requestFixture,
			status: "approved",
			sessionMode: "in_person",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_payment_shell",
			enpId: "enp_123",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const card = screen.getByTestId("edst-details")
		expect(card).toHaveAttribute("data-source", "documentReviewRequest")
		expect(card).toHaveAttribute("data-id", "review_123")
	})

	it("asks the ENP for eDST details on the appointment after a REN quote is paid", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			sessionMode: "remote",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_ren",
			enpId: "enp_123",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const card = screen.getByTestId("edst-details")
		expect(card).toHaveAttribute("data-source", "appointment")
		expect(card).toHaveAttribute("data-id", "apt_ren")
	})

	it("shows the upload detail skeleton while the request is loading", () => {
		requestPending = true

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const skeleton = screen.getByTestId("document-review-detail-skeleton")
		expect(skeleton).toBeVisible()
		expect(within(skeleton).queryByText(/status/i)).not.toBeInTheDocument()
		expect(within(skeleton).queryByText(/progress/i)).not.toBeInTheDocument()
		expect(skeleton.querySelectorAll(":scope > .space-y-4 > .rounded-xl")).toHaveLength(2)
	})

	it("hides the status progress card for an ENP on open, pending, and quote_sent reviews", () => {
		profileData = { id: "enp_123", role: "enp" }
		const cases = [
			{ status: "open" as const, action: "Decline" },
			{ status: "pending" as const, action: "Decline" },
			{ status: "quote_sent" as const, action: "Cancel quote" },
		]

		for (const item of cases) {
			requestData = {
				...requestFixture,
				status: item.status,
				enpId: "enp_123",
				clientAcceptedEnpAt: "2026-09-04T00:30:00.000Z",
			}
			const view = render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByRole("heading", { name: "Status" })).not.toBeInTheDocument()
			expect(screen.queryByText("Status")).not.toBeInTheDocument()
			expect(screen.queryByText("Progress")).not.toBeInTheDocument()
			expect(screen.queryByText(/\d+ of \d+ steps/)).not.toBeInTheDocument()
			expect(screen.queryByText("Timeline history")).not.toBeInTheDocument()
			expect(screen.getByText("Documents", { selector: "[data-slot='card-title']" })).toBeVisible()
			expect(screen.getByText("Contact details")).toBeVisible()
			expect(screen.getByRole("button", { name: item.action })).toBeVisible()
			view.unmount()
		}
	})

	it("keeps claim share under Documents for an open client upload", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "open",
			enpId: null,
			enpName: null,
			claimToken: "tok",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const documentsCard = screen
			.getByText("Documents", { selector: "[data-slot='card-title']" })
			.closest("[data-slot='card']")
		expect(documentsCard).not.toBeNull()
		expect(
			within(documentsCard as HTMLElement).getByLabelText("Claim link for notary")
		).toBeVisible()
		expect(screen.queryByText("Status")).not.toBeInTheDocument()
		expect(screen.queryByText(/\d+ of \d+ steps/)).not.toBeInTheDocument()
	})

	describe("client replace and remove before the quote", () => {
		const secondFile = {
			...requestFixture.files[0]!,
			fileObjectId: "file_456",
			displayName: "deed.pdf",
			sortOrder: 1,
		}

		function renderAsClient(overrides: Partial<typeof requestFixture>) {
			profileData = { id: "client_123", role: "user" }
			requestData = { ...requestFixture, ...overrides }
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
		}

		it("offers Replace and Remove on every document while the request is pending", () => {
			renderAsClient({
				status: "pending",
				files: [requestFixture.files[0]!, secondFile],
			})

			expect(screen.getByRole("button", { name: "Replace affidavit.pdf" })).toBeEnabled()
			expect(screen.getByRole("button", { name: "Remove affidavit.pdf" })).toBeEnabled()
			expect(screen.getByRole("button", { name: "Remove deed.pdf" })).toBeEnabled()
		})

		it("keeps Remove off the only document and explains why", () => {
			renderAsClient({ status: "open", enpId: null, enpName: null })

			expect(screen.getByRole("button", { name: "Replace affidavit.pdf" })).toBeEnabled()
			expect(screen.getByRole("button", { name: "Remove affidavit.pdf" })).toBeDisabled()
		})

		it("does not offer Remove once the quote is sent", () => {
			renderAsClient({ status: "quote_sent", files: [requestFixture.files[0]!, secondFile] })

			expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument()
		})

		it("does not offer Remove to the ENP", () => {
			profileData = { id: "enp_123", role: "enp" }
			requestData = {
				...requestFixture,
				enpId: "enp_123",
				status: "pending",
				files: [requestFixture.files[0]!, secondFile],
			}
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument()
		})
	})

	it("shows the hybrid signing setup read-only for the client while the quote is open", () => {
		requestData = {
			...requestFixture,
			sessionMode: "hybrid",
			clientAppearanceMode: "in_person",
			hybridParticipants: [
				{ role: "witness", email: "wit@example.com", appearanceMode: "remote", modeEdited: false },
			],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("region", { name: "Signing setup" })).toBeVisible()
		expect(screen.getByText("wit@example.com")).toBeVisible()
		expect(screen.getAllByText("Hybrid - REN").length).toBeGreaterThan(0)
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
	})

	it("shows a secretary the ENP-side read-only hybrid setup", () => {
		profileData = { id: "sec_1", role: "secretary" }
		requestData = {
			...requestFixture,
			status: "quote_sent",
			sessionMode: "hybrid",
			clientAppearanceMode: "in_person",
			hybridParticipants: [
				{ role: "witness", email: "wit@example.com", appearanceMode: "remote", modeEdited: false },
			],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText(/changes need the client's confirmation/i)).toBeVisible()
		expect(screen.getByText("wit@example.com")).toBeVisible()
		expect(screen.queryByRole("button", { name: /save setup/i })).not.toBeInTheDocument()
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
	})

	it("shows a secretary the Direct payment review card on a sent quote", () => {
		profileData = { id: "sec_1", role: "secretary" }
		requestData = {
			...requestFixture,
			status: "quote_sent",
			quoteAppointmentId: "apt_quote",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("External payment review")).toBeVisible()
		expect(screen.queryByText("Waiting for the ENP's approval")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Review quote" })).not.toBeInTheDocument()
	})

	describe("RON-200: CTC Send payment notice for the originating ENP", () => {
		const ctcRequest = (stage: "approved_awaiting_payment" | "paid_ready" | "certified_released") =>
			({
				...requestFixture,
				status: "quote_sent",
				quoteAppointmentId: "apt_quote",
				quotePaymentChannel: null,
				quoteTotalPhp: 300,
				notarizationType: "copy_certification",
				ctc: {
					stage,
					referenceNo: "CTC-20261203-TEST",
					registryActId: "act-1",
					supportingFiles: {
						validIdFileObjectId: "id-1",
						actingOnBehalf: false,
						authorityFileObjectId: null,
						principalCopyFileObjectId: null,
					},
				},
			}) as typeof requestFixture

		beforeEach(() => {
			profileData = { id: "enp_123", role: "enp" }
		})

		it("offers Send payment notice while awaiting payment with no proof", () => {
			requestData = ctcRequest("approved_awaiting_payment")

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.getByRole("button", { name: "Send payment notice" })).toBeVisible()
		})

		it("removes Send payment notice once a proof is submitted", () => {
			requestData = ctcRequest("approved_awaiting_payment")
			paymentStatusData = { paid: false, externalPayment: { proofStatus: "submitted" } }

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByRole("button", { name: "Send payment notice" })).toBeNull()
		})

		it("removes Send payment notice and the Direct payment card at paid_ready; certify is next", () => {
			requestData = ctcRequest("paid_ready")
			paymentStatusData = { paid: true, externalPayment: { proofStatus: "confirmed" } }

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByRole("button", { name: "Send payment notice" })).toBeNull()
			expect(screen.queryByText("External payment review")).toBeNull()
			expect(screen.getAllByText(/Certify the copy/i).length).toBeGreaterThan(0)
		})

		it("keeps Send payment notice and certify off once certified and released", () => {
			requestData = ctcRequest("certified_released")

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByRole("button", { name: "Send payment notice" })).toBeNull()
			expect(screen.queryByText("External payment review")).toBeNull()
			expect(screen.queryByRole("button", { name: /Certify the copy/i })).toBeNull()
		})
	})

	describe("RON-209: Certify the copy when the paid handoff stalled", () => {
		const stalledCtc = () =>
			({
				...requestFixture,
				enpId: "enp_123",
				status: "quote_sent",
				quoteAppointmentId: "apt_quote",
				quotePaymentChannel: null,
				quoteTotalPhp: 300,
				notarizationType: "copy_certification",
				activeQuicksignProjectId: null,
				ctc: {
					stage: "paid_ready",
					referenceNo: "CTC-20261203-TEST",
					registryActId: "act-1",
					supportingFiles: {
						validIdFileObjectId: "id-1",
						actingOnBehalf: false,
						authorityFileObjectId: null,
						principalCopyFileObjectId: null,
					},
				},
			}) as typeof requestFixture

		beforeEach(() => {
			profileData = { id: "enp_123", role: "enp" }
			paymentStatusData = { paid: true, externalPayment: { proofStatus: "confirmed" } }
			startCtcMutate.mockReset()
			prepareQuicksign.mockClear()
			toastError.mockClear()
			routerPush.mockClear()
		})

		const certifyButtons = () => screen.getAllByRole("button", { name: "Certify the copy" })

		it("shows Certify the copy to the originating ENP while still quote sent", () => {
			requestData = stalledCtc()
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
			expect(certifyButtons().length).toBeGreaterThan(0)
		})

		it("starts the handoff, then opens the IEN session", async () => {
			requestData = stalledCtc()
			const approved = {
				...stalledCtc(),
				status: "approved",
				approvedPath: "quicksign",
				activeQuicksignProjectId: "qs-1",
				notarizationComplete: false,
			}
			startCtcMutate.mockResolvedValue(approved)
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			fireEvent.click(certifyButtons()[0]!)

			await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/ien-session"), {
				timeout: 3000,
			})
			expect(startCtcMutate).toHaveBeenCalledWith({ id: "review_123" })
			expect(prepareQuicksign).toHaveBeenCalledWith(approved)
		})

		it("shows the server's reason when certification cannot start", async () => {
			requestData = stalledCtc()
			startCtcMutate.mockRejectedValue(
				new Error("Set required notarial attestation template text before approving this request.")
			)
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			fireEvent.click(certifyButtons()[0]!)

			await waitFor(() =>
				expect(toastError).toHaveBeenCalledWith(
					expect.stringContaining("Set required notarial attestation template text")
				)
			)
			expect(routerPush).not.toHaveBeenCalled()
		})

		it("never shows it to the principal", () => {
			requestData = stalledCtc()
			profileData = { id: "client_123", role: "user" }
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
			expect(screen.queryByRole("button", { name: "Certify the copy" })).toBeNull()
		})

		it("does not show it before payment", () => {
			requestData = {
				...stalledCtc(),
				ctc: { ...stalledCtc().ctc!, stage: "approved_awaiting_payment" },
			} as typeof requestFixture
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
			expect(screen.queryByRole("button", { name: "Certify the copy" })).toBeNull()
		})
	})

	describe("RON-201: the principal's CTC documents before release", () => {
		const ctcForClient = (
			stage: "approved_awaiting_payment" | "paid_ready" | "certified_released"
		) =>
			({
				...requestFixture,
				status: "quote_sent",
				notarizationType: "copy_certification",
				ctc: {
					stage,
					referenceNo: "CTC-20261203-KB44AU",
					registryActId: "act-1",
					supportingFiles: {
						validIdFileObjectId: "id-1",
						actingOnBehalf: false,
						authorityFileObjectId: null,
						principalCopyFileObjectId: null,
					},
				},
			}) as typeof requestFixture

		beforeEach(() => {
			profileData = { id: requestFixture.clientId, role: "user" }
		})

		it.each(["approved_awaiting_payment", "paid_ready"] as const)(
			"shows no preview and no Download PDF at %s",
			async stage => {
				requestData = ctcForClient(stage)

				render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

				expect(screen.getByTestId("ctc-preview-locked")).toHaveTextContent(
					/available once your notary certifies and releases/
				)
				expect(screen.queryByTitle("Document preview: affidavit.pdf")).toBeNull()
				expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull()
				expect(screen.queryByRole("link", { name: /Download/ })).toBeNull()
			}
		)

		it("brings the preview back once certified and released", async () => {
			requestData = ctcForClient("certified_released")

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByTestId("ctc-preview-locked")).toBeNull()
			fireEvent.click(screen.getByRole("button", { name: /Expand preview/ }))
			await waitFor(() => {
				expect(screen.getByTitle("Document preview: affidavit.pdf")).toBeInTheDocument()
			})
		})

		it("keeps the preview for the originating ENP before release", async () => {
			profileData = { id: "enp_123", role: "enp" }
			requestData = ctcForClient("paid_ready")

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByTestId("ctc-preview-locked")).toBeNull()
			fireEvent.click(screen.getByRole("button", { name: /Expand preview/ }))
			await waitFor(() => {
				expect(screen.getByTitle("Document preview: affidavit.pdf")).toBeInTheDocument()
			})
		})
	})

	it("keeps Send payment notice on a non-CTC sent quote for the ENP", () => {
		profileData = { id: "enp_123", role: "enp" }

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Send payment notice" })).toBeVisible()
	})

	it("lets the assigned ENP edit the hybrid signing setup on a sent quote", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			sessionMode: "hybrid",
			clientAppearanceMode: "in_person",
			hybridParticipants: [
				{ role: "witness", email: "wit@example.com", appearanceMode: "remote", modeEdited: false },
			],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByLabelText(/participant 1 email/i)).toHaveValue("wit@example.com")
		expect(screen.getByRole("button", { name: /save setup/i })).toBeDisabled()
	})

	it("renders a focused upload page with the current quote action", () => {
		profileData = { id: "client_123", role: "user" }
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("heading", { name: "Affidavit" })).toBeVisible()
		expect(screen.getAllByText("Atty. Reyes").length).toBeGreaterThan(0)
		expect(screen.getAllByText("affidavit.pdf").length).toBeGreaterThan(0)
		expect(screen.getByRole("button", { name: "Review quote" })).toBeVisible()
	})

	it("keeps Replace on the latest document version only, with an accessible name", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			files: [
				{
					...requestFixture.files[0],
					fileObjectId: "file_new",
					documentKey: "doc_1",
					displayName: "A-DEED OF ABSOLUTE SALE.pdf",
					versions: [
						{
							fileObjectId: "file_old",
							displayName: "A-DEED OF SALE OF MOTOR VEHICLE_v1.pdf",
						},
						{
							fileObjectId: "file_new",
							displayName: "A-DEED OF ABSOLUTE SALE.pdf",
						},
					],
				},
			],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getAllByText("A-DEED OF ABSOLUTE SALE.pdf").length).toBeGreaterThan(0)
		expect(screen.getByText("A-DEED OF SALE OF MOTOR VEHICLE_v1.pdf")).toBeVisible()
		const replaceLatest = screen.getByRole("button", {
			name: "Replace A-DEED OF ABSOLUTE SALE.pdf",
		})
		expect(replaceLatest).toBeVisible()
		expect(
			screen.queryByRole("button", { name: "Replace A-DEED OF SALE OF MOTOR VEHICLE_v1.pdf" })
		).not.toBeInTheDocument()
		const row = replaceLatest.closest("li")
		expect(row).not.toBeNull()
		expect(row?.className).toMatch(/min-w-0/)
		expect(row?.className).toMatch(/flex-col/)
	})

	it("shows shared progress and timeline history for quote payment and session start", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			respondedAt: "2026-09-04T02:00:00.000Z",
		}
		appointmentData = {
			id: "apt_123",
			status: "in_session",
			scheduledAt: "2026-09-04T03:00:00.000Z",
			confirmedAt: "2026-09-04T02:00:00.000Z",
			bookingPaymentMethod: "cash",
			canRejoin: true,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Contact details")).toBeVisible()
		expect(screen.queryByText("Timeline history")).not.toBeInTheDocument()
		expect(screen.queryByText("Progress")).not.toBeInTheDocument()
		expect(screen.queryByText("Upload details")).not.toBeInTheDocument()
	})

	it("shows waiting for the schedule window after payment instead of an appointment handoff", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canRejoin: false,
			canStart: false,
			clientId: "client_123",
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Start opens at the scheduled meeting time")).toBeVisible()
		expect(screen.getByRole("button", { name: "Cancel appointment" })).toBeVisible()
		expect(screen.queryByRole("link", { name: "View appointment" })).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Open session" })).not.toBeInTheDocument()
	})

	it("shows start meeting for the client when the schedule window is open", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canRejoin: false,
			canStart: true,
			clientId: "client_123",
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
	})

	it("does not disable Start REN for the client when eDST receipts are incomplete", () => {
		edstGate.appointment = true
		edstGate.lastEdstEnabled = undefined
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canRejoin: false,
			canStart: true,
			clientId: "client_123",
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(edstGate.lastEdstEnabled).toBe(false)
		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByRole("button", { name: "Start REN" })).not.toBeInTheDocument()
		expect(screen.queryByText(EDST_SESSION_START_BLOCKED_TITLE)).not.toBeInTheDocument()
	})

	it("hides the ENP meeting action after the appointment is cancelled", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			clientId: "client_123",
			status: "cancelled",
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("link", { name: "Start REN" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument()
		expect(screen.queryByText("Start opens at the scheduled meeting time")).not.toBeInTheDocument()
		expect(screen.queryByText("Waiting for ENP to start")).not.toBeInTheDocument()
	})

	it("does not show the client waiting state after the appointment is cancelled", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "cancelled",
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByText("Start opens at the scheduled meeting time")).not.toBeInTheDocument()
		expect(screen.queryByText("Waiting for ENP to start")).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Join REN" })).not.toBeInTheDocument()
	})

	it("shows the ENP change request on the upload detail for the principal", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			clientId: "client_123",
			status: "cancelled",
			canRejoin: false,
			activeReassignmentProposal: {
				id: "proposal-1",
				appointmentId: "apt_123",
				originalEnpUserId: "enp_123",
				originalEnpName: "Atty. Reyes",
				proposedEnpUserId: "enp_456",
				proposedEnpName: "Atty. Santos",
				status: "pending",
				secretaryNote: null,
				clientDecisionReason: null,
				acceptedReplacementAppointmentId: null,
				decidedAt: null,
				expiresAt: null,
				createdAt: "2026-09-08T08:00:00.000Z",
				updatedAt: "2026-09-08T08:00:00.000Z",
			},
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Lawyer Change Requested")).toBeVisible()
		expect(screen.getByRole("button", { name: "Accept Change" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Deny Change" })).toBeVisible()
	})

	it("shows start meeting for the assigned ENP after payment", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			quoteScheduledAt: "2026-09-10T06:00:00.000Z",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			scheduledAt: "2026-09-10T06:00:00.000Z",
			canStart: true,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.getByText("Schedule")).toBeVisible()
		const cancelButton = screen.getByRole("button", { name: "Cancel" })
		const startMeetingLink = screen.getByRole("link", { name: "Start REN" })
		const actions = startMeetingLink.parentElement
		expect(cancelButton).toBeVisible()
		expect(actions).not.toBeNull()
		expect(Array.from(actions!.children).indexOf(cancelButton)).toBeLessThan(
			Array.from(actions!.children).indexOf(startMeetingLink)
		)
		expect(screen.queryByRole("link", { name: "View appointment" })).not.toBeInTheDocument()
		expect(screen.queryByText("Start opens at the scheduled meeting time")).not.toBeInTheDocument()
		expect(screen.queryByText("Waiting for ENP to start")).not.toBeInTheDocument()
	})

	/**
	 * A consultation inherited the notarization's words: an upload under review, a principal
	 * paying, a notary opening a room. None of those are what a client booked — they booked
	 * a meeting with a lawyer — and the page said so on every line of the timeline.
	 */
	it("describes a consultation in a consultation's words", () => {
		requestData = {
			...requestFixture,
			title: "Consultation",
			appointmentPurpose: "consultation",
			status: "pending",
			clientAcceptedEnpAt: "2026-09-04T00:30:00.000Z",
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Contact details")).toBeVisible()
		expect(screen.queryByText("Timeline history")).not.toBeInTheDocument()
		expect(screen.queryByText(/open the room/)).not.toBeInTheDocument()
	})

	it("shows the assigned notary and the quote step without accept or deny controls", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "pending",
			clientAcceptedEnpAt: null,
			quoteSentAt: null,
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(
			screen.getByText("Atty. Reyes approved this upload and will send a quote next.")
		).toBeVisible()
		expect(screen.queryByRole("button", { name: "Accept notary" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Deny notary" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument()
		expect(screen.getByText("Contact details")).toBeVisible()
	})

	it("lets the ENP send a quote while the client acceptance stamp is still empty", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "pending",
			clientAcceptedEnpAt: null,
			quoteSentAt: null,
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Send quote" })).toBeVisible()
		expect(screen.queryByText(/Waiting for the client to accept you/)).not.toBeInTheDocument()
	})

	it("lets an assigned lawyer send a consultation quote with the ENP role and Lawyer badge", () => {
		profileData = { id: "enp_123", role: "enp", accountRoleBadge: "lawyer" }
		requestData = {
			...requestFixture,
			title: "Consultation",
			appointmentPurpose: "consultation",
			status: "pending",
			clientAcceptedEnpAt: null,
			quoteSentAt: null,
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Send quote" })).toBeVisible()
		expect(
			screen.queryByText(/approved this upload and will send a quote next/)
		).not.toBeInTheDocument()
	})

	it("lets the assigned lawyer send a quote even when bootstrap still says client", () => {
		profileData = { id: "enp_123", role: "client", accountRoleBadge: "lawyer" }
		requestData = {
			...requestFixture,
			title: "Consultation",
			appointmentPurpose: "consultation",
			status: "pending",
			clientAcceptedEnpAt: null,
			quoteSentAt: null,
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Send quote" })).toBeVisible()
		expect(
			screen.queryByText(/approved this upload and will send a quote next/)
		).not.toBeInTheDocument()
	})

	it("still describes a notarization as one", () => {
		// `files: []` keeps the replace-file control (and its hook) out of this render.
		requestData = {
			...requestFixture,
			appointmentPurpose: "notarization",
			status: "pending",
			clientAcceptedEnpAt: "2026-09-04T00:30:00.000Z",
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Contact details")).toBeVisible()
		expect(screen.queryByText("Timeline history")).not.toBeInTheDocument()
		expect(screen.queryByText(/ENP \/ Lawyer/)).not.toBeInTheDocument()
		expect(screen.queryByText(/reviewing this booking/)).not.toBeInTheDocument()
	})

	async function submitDecline(reason: string, submitName: string) {
		fireEvent.change(screen.getByLabelText("Reason"), { target: { value: reason } })
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: submitName }))
		await waitFor(() =>
			expect(rejectMutate).toHaveBeenCalledWith({
				id: "review_123",
				rejectionReason: reason,
			})
		)
		expect(routerPush).toHaveBeenCalledWith("/appointments?tab=reviews")
	}

	it("declines an open review and returns to the review list", async () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = { ...requestFixture, status: "open", enpId: "enp_123", files: [] }

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		fireEvent.click(screen.getByRole("button", { name: "Decline" }))
		await submitDecline("Document is incomplete.", "Decline Request")
	})

	it("declines from the detail page and returns to the review list", async () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "pending",
			clientAcceptedEnpAt: "2026-09-04T00:30:00.000Z",
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		fireEvent.click(screen.getByRole("button", { name: "Decline" }))
		await submitDecline("Document is incomplete.", "Decline Request")
	})

	it("labels a sent quote's decline as Cancel quote", async () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = { ...requestFixture, status: "quote_sent", files: [] }

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Cancel quote" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Decline" })).not.toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Cancel quote" }))
		await submitDecline("Client asked to stop.", "Cancel quote")
	})

	it("shows consultation duration as 30 minutes when quoted", () => {
		requestData = {
			...requestFixture,
			title: "Consultation",
			appointmentPurpose: "consultation",
			status: "quote_sent",
			quoteDurationMinutes: 30,
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Duration")).toBeVisible()
		expect(screen.getByText("30 minutes")).toBeVisible()
	})

	it("shows consultation duration as 1 hour when quoted", () => {
		requestData = {
			...requestFixture,
			title: "Consultation",
			appointmentPurpose: "consultation",
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			quoteDurationMinutes: 60,
			quoteScheduledAt: "2026-09-10T06:00:00.000Z",
			files: [],
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			scheduledAt: "2026-09-10T06:00:00.000Z",
			canStart: true,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Duration")).toBeVisible()
		expect(screen.getByText("1 hour")).toBeVisible()
	})

	it("does not show Duration for notarization reviews", () => {
		requestData = {
			...requestFixture,
			appointmentPurpose: "notarization",
			quoteDurationMinutes: 60,
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByText("Duration")).not.toBeInTheDocument()
	})

	it("shows the meeting address for an in-person quote", () => {
		requestData = {
			...requestFixture,
			sessionMode: "in_person",
			quoteMeetingAddress: "123 Ayala Ave, Makati City",
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Meeting address")).toBeVisible()
		expect(screen.getByText("123 Ayala Ave, Makati City")).toBeVisible()
	})

	it("shows the billing arrangement statement on the details page", () => {
		requestData = {
			...requestFixture,
			quoteTotalPhp: 0,
			quoteExternalPaidFeePhp: 300,
			files: requestFixture.files.map(file => ({ ...file, feePhp: 0 })),
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Billing arrangement · ₱300")).toBeVisible()
		expect(screen.getByLabelText("Billing arrangement receipt")).toBeVisible()
		expect(screen.getByText("₱300")).toBeVisible()
		expect(screen.getByText(`Amount due on ${brand.shortName}`)).toBeVisible()
		expect(
			screen.queryByRole("button", { name: "Download billing arrangement as CSV" })
		).not.toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Download billing arrangement as PDF" })
		).not.toBeInTheDocument()
	})

	it("offers billing arrangement downloads after the notarization ends", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			quoteTotalPhp: 0,
			quoteExternalPaidFeePhp: 300,
			files: requestFixture.files.map(file => ({ ...file, feePhp: 0 })),
		}
		appointmentData = {
			id: "apt_123",
			status: "ended",
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(
			screen.getByRole("button", { name: "Download billing arrangement as CSV" })
		).toBeVisible()
		expect(
			screen.getByRole("button", { name: "Download billing arrangement as PDF" })
		).toBeVisible()
	})

	describe("completed transaction (opened from the client's Transactions list)", () => {
		const approved = {
			...requestFixture,
			status: "approved" as const,
			approvedPath: "meeting" as const,
			approvedAppointmentId: "apt_123",
		}

		it("reads Completed and links the notarized document once the notarization is complete", () => {
			profileData = { id: "client_123", role: "user" }
			requestData = { ...approved, notarizationComplete: true }
			appointmentData = { id: "apt_123", title: "Affidavit", status: "ended" } as Appointment
			signedDocs.list = [{ appointmentId: "apt_123" }]

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.getByText("Completed", { selector: "[data-slot='badge']" })).toBeVisible()
			expect(screen.queryByText("Scheduled")).not.toBeInTheDocument()
			expect(
				screen.getByRole("link", { name: /view notarized document/i }).getAttribute("href")
			).toContain("apt_123")
			// The receipt that the side panel offered stays reachable on the page.
			expect(screen.getByTestId("payment-receipt-apt_123")).toBeVisible()
		})

		it("shows neutral copy instead of a link while the sealed document is not listed yet", () => {
			profileData = { id: "client_123", role: "user" }
			requestData = { ...approved, notarizationComplete: true }
			appointmentData = { id: "apt_123", title: "Affidavit", status: "ended" } as Appointment

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByRole("link", { name: /view notarized document/i })).toBeNull()
			expect(screen.getByText(/notarized document isn't available yet/i)).toBeVisible()
		})

		it("reads Session ended, not Scheduled, while the session is over but not yet notarized", () => {
			profileData = { id: "client_123", role: "user" }
			requestData = approved
			appointmentData = { id: "apt_123", title: "Affidavit", status: "ended" } as Appointment

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.getByText("Session ended", { selector: "[data-slot='badge']" })).toBeVisible()
			expect(screen.queryByRole("link", { name: /view notarized document/i })).toBeNull()
		})

		it("keeps Scheduled before the session has ended", () => {
			profileData = { id: "client_123", role: "user" }
			requestData = approved
			appointmentData = { id: "apt_123", title: "Affidavit", status: "confirmed" } as Appointment

			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.getByText("Scheduled", { selector: "[data-slot='badge']" })).toBeVisible()
		})
	})

	it("shows the payment receipt after the approved meeting ends", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			title: "Affidavit",
			status: "ended",
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByTestId("payment-receipt-apt_123")).toBeVisible()
	})

	it("labels a sent quote without fees instead of calling it unquoted", () => {
		requestData = {
			...requestFixture,
			quoteTotalPhp: null,
			files: requestFixture.files.map(f => ({ ...f, feePhp: 0 })),
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("No notarial fee")).toBeVisible()
	})

	it("hides the quote row while a consultation is still awaiting the lawyer's quote", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			appointmentPurpose: "consultation",
			status: "pending",
			quoteSentAt: null,
			quoteTotalPhp: 50,
			quoteDurationMinutes: 30,
			files: [],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByText("Quote")).not.toBeInTheDocument()
		expect(screen.queryByText(/₱/)).not.toBeInTheDocument()
	})

	it("disables start meeting until the scheduled window opens", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			quoteScheduledAt: "2026-09-10T06:00:00.000Z",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			scheduledAt: "2026-09-10T06:00:00.000Z",
			canStart: false,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Start REN" })).toBeDisabled()
		expect(screen.getByRole("link", { name: "Prepare lobby" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
	})

	it("shows per-signer start actions instead of parent Start when children exist", () => {
		profileData = { id: "enp_123", role: "enp" }
		const clientAt = "2026-09-10T08:00:00.000Z"
		const witnessAt = "2026-09-12T08:00:00.000Z"
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_parent",
			childAppointmentIds: ["apt_child_1", "apt_child_2"],
			quoteScheduledAt: clientAt,
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: clientAt },
				{ role: "principal", scheduledAt: clientAt },
				{ role: "witness", scheduledAt: witnessAt },
			],
		}
		appointmentData = {
			id: "apt_parent",
			status: "confirmed",
			scheduledAt: clientAt,
			canStart: false,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("link", { name: "Start REN" })).not.toBeInTheDocument()
		expect(screen.getByTestId("split-ren-actions")).toBeVisible()
		expect(screen.getByText("Signer schedules")).toBeVisible()
		expect(screen.getByRole("link", { name: "Start Client meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_child_1/lobby"
		)
	})

	it("shows join meeting for the principal once the ENP starts", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "in_session",
			canRejoin: true,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("link", { name: "Join REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByText("Start opens at the scheduled meeting time")).not.toBeInTheDocument()
		expect(screen.queryByText("Waiting for ENP to start")).not.toBeInTheDocument()
	})

	it("refetches the approved appointment when its websocket update arrives", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		socketHandlers.get("appointments:updated")?.({
			appointmentId: "apt_123",
			status: "in_session",
		} as never)

		expect(appointmentRefetchMock).toHaveBeenCalledTimes(1)

		socketHandlers.get("appointments:updated")?.({
			appointmentId: "other_apt",
			status: "in_session",
		} as never)

		expect(appointmentRefetchMock).toHaveBeenCalledTimes(1)
	})

	it("refetches the focused upload when its websocket update arrives", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		socketHandlers.get("document-review:updated")?.({
			reviewRequestId: "review_123",
			status: "quote_sent",
		} as never)

		expect(refetchMock).toHaveBeenCalledTimes(1)

		socketHandlers.get("document-review:updated")?.({
			reviewRequestId: "other_review",
			status: "quote_sent",
		} as never)

		expect(refetchMock).toHaveBeenCalledTimes(1)
	})

	it("shows the Review quote CTA after an update to quote_sent and does not auto-open the dialog", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = { ...requestFixture, status: "pending" }
		const { rerender } = render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("button", { name: "Review quote" })).not.toBeInTheDocument()
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

		socketHandlers.get("document-review:updated")?.({
			reviewRequestId: "review_123",
			status: "quote_sent",
		} as never)

		expect(refetchMock).toHaveBeenCalled()

		requestData = { ...requestFixture, status: "quote_sent" }
		rerender(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Review quote" })).toBeVisible()
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(screen.queryByText("Quote dialog")).not.toBeInTheDocument()
	})

	it("applies a stamped websocket update once and drops stale versions (SE-5)", () => {
		resetRealtimeEventGuard()
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const update = {
			reviewRequestId: "review_123",
			status: "quote_sent",
			eventId: "evt-1",
			emittedAtMs: 2_000,
		}
		socketHandlers.get("document-review:updated")?.(update as never)
		socketHandlers.get("document-review:updated")?.(update as never)

		expect(refetchMock).toHaveBeenCalledTimes(1)

		socketHandlers.get("document-review:updated")?.({
			reviewRequestId: "review_123",
			status: "pending",
			eventId: "evt-0",
			emittedAtMs: 1_000,
		} as never)

		expect(refetchMock).toHaveBeenCalledTimes(1)

		socketHandlers.get("document-review:updated")?.({
			reviewRequestId: "review_123",
			status: "approved",
			eventId: "evt-2",
			emittedAtMs: 3_000,
		} as never)

		expect(refetchMock).toHaveBeenCalledTimes(2)
	})

	it("offers a direct presence verification button once IEN links are sent", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "quicksign",
			activeQuicksignProjectId: "qs_1",
			activeIenSigning: {
				appointmentId: "apt_1",
				documentFileId: "file_123",
				linksSentAt: "2026-11-02T01:00:00.000Z",
			},
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const signLink = screen.getByRole("link", { name: "Sign IEN" })
		expect(signLink).toHaveAttribute(
			"href",
			"/appointments/apt_1/ien-sign?documentFileId=file_123&role=principal"
		)
		expect(
			screen.getByText("We’ll verify your presence before opening the signing ceremony.")
		).toBeVisible()
		expect(screen.queryByText(/Your signing session is ready/)).not.toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Verify presence and sign" })
		).not.toBeInTheDocument()
		expect(routerPush).not.toHaveBeenCalled()
	})

	it("enables Sign IEN when links were sent even if the project file id no longer matches review files", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "quicksign",
			activeQuicksignProjectId: "qs_1",
			notarizationComplete: false,
			activeIenSigning: {
				appointmentId: "apt_1",
				// Meeting-tenant copy rewrites quicksignProjects.documentFileObjectId.
				documentFileId: "copied-meeting-file",
				linksSentAt: "2026-11-02T01:00:00.000Z",
			},
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const signLink = screen.getByRole("link", { name: "Sign IEN" })
		expect(signLink).toHaveAttribute(
			"href",
			"/appointments/apt_1/ien-sign?documentFileId=copied-meeting-file&role=principal"
		)
		expect(screen.queryByText(/Available once your notary sends the signing link/)).toBeNull()
	})

	it("drops the direct signing action once signing completes", () => {
		profileData = { id: "client_123", role: "user" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "quicksign",
			activeQuicksignProjectId: "qs_1",
			activeIenSigning: null,
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByText(/Your signing session is ready/)).not.toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Verify presence and sign" })
		).not.toBeInTheDocument()
	})

	it("shows a Session record on a completed notarization detail page", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			notarizationComplete: true,
			participantsTimeline: [
				{
					userId: "enp_123",
					email: "enp@example.com",
					partyIndex: null,
					name: "Atty. Reyes",
					role: "notary",
					mode: "remote",
					joinedAt: "2026-11-16T05:30:00.000Z",
					geolocationAt: null,
					signedAt: "2026-11-16T05:58:00.000Z",
					documents: [],
				},
				{
					userId: "client_123",
					email: "maya@example.com",
					partyIndex: 0,
					name: "Maya Cruz",
					role: "principal",
					mode: "remote",
					joinedAt: "2026-11-16T05:41:00.000Z",
					geolocationAt: null,
					signedAt: "2026-11-16T05:52:00.000Z",
					documents: [],
				},
			],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Session record")).toBeInTheDocument()
		expect(
			screen.getByText("Joined Nov 16, 2026, 1:41 PM \u00B7 Signed 1:52 PM")
		).toBeInTheDocument()
		expect(screen.getByText("Principal \u00B7 REN")).toBeInTheDocument()
	})

	it("badges the client's QChat button with unread messages from the assigned ENP", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const button = screen.getByRole("button", { name: "QChat" })
		const badge = screen.getByTestId("dm-peer-unread-badge")
		expect(button).toContainElement(badge)
		expect(badge).toHaveAttribute("data-peer", "enp_123")
	})

	it("badges the ENP's QChat button with unread messages from the client", () => {
		profileData = { id: "enp_123", role: "enp" }

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const button = screen.getByRole("button", { name: "QChat" })
		expect(button).toContainElement(screen.getByTestId("dm-peer-unread-badge"))
		expect(screen.getByTestId("dm-peer-unread-badge")).toHaveAttribute("data-peer", "client_123")
	})

	it("shows the document beside the client government ID for a notary", async () => {
		profileData = { id: "enp_123", role: "enp" }

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		fireEvent.click(screen.getByRole("button", { name: /Expand preview/ }))
		await waitFor(() => {
			expect(screen.getByTitle("Document preview: affidavit.pdf")).toBeInTheDocument()
		})
		expect(screen.getByText("Philippine National ID")).toBeVisible()
		expect(screen.getByAltText("Maya Cruz government ID front")).toHaveAttribute(
			"src",
			"https://cdn.example.com/front.jpg"
		)
		expect(screen.queryByRole("button", { name: "View" })).not.toBeInTheDocument()
	})

	it("shows the document without the government ID for a client", async () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		fireEvent.click(screen.getByRole("button", { name: /Expand preview/ }))
		await waitFor(() => {
			expect(screen.getByTitle("Document preview: affidavit.pdf")).toBeInTheDocument()
		})
		expect(screen.queryByText("Philippine National ID")).not.toBeInTheDocument()
		expect(screen.queryByAltText(/government ID/i)).not.toBeInTheDocument()
	})

	it("swaps the preview when another file is selected and keeps the government ID", async () => {
		profileData = { id: "enp_123", role: "enp" }
		const firstFile = requestFixture.files[0]!
		requestData = {
			...requestFixture,
			files: [
				firstFile,
				{
					...firstFile,
					fileObjectId: "file_456",
					displayName: "deed.pdf",
					sortOrder: 1,
					feePhp: null,
				},
			],
		}

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		fireEvent.click(screen.getByRole("button", { name: /Expand preview/ }))
		await waitFor(() => {
			expect(screen.getByTitle("Document preview: affidavit.pdf")).toBeInTheDocument()
		})
		fireEvent.click(screen.getByRole("button", { name: /PDF\s+deed\.pdf/ }))
		// Switching files keeps the user's expanded choice.
		expect(screen.getByRole("button", { name: /Collapse preview/ })).toHaveAttribute(
			"aria-expanded",
			"true"
		)
		await waitFor(() => {
			expect(screen.getByTitle("Document preview: deed.pdf")).toBeInTheDocument()
		})
		expect(screen.getByText("Philippine National ID")).toBeVisible()
		expect(fetch).toHaveBeenCalledWith(
			expect.stringContaining("/v1/files/file_456"),
			expect.objectContaining({ credentials: "include" })
		)
	})
})

describe("DocumentReviewDetailPageContent — client mobile layout", () => {
	const scheduledRequest: DocumentReviewRequest = {
		...requestFixture,
		status: "approved",
		approvedPath: "meeting",
		approvedAppointmentId: "apt_123",
		files: [
			{
				...requestFixture.files[0],
				clientSigningDetails: {
					mode: "live" as const,
					partyStructure: "single" as const,
					principalCapacity: "individual" as const,
					notarizationMode: "remote" as const,
					parties: [{ partyIndex: 0, name: "Luke Client", signingStatus: "to_sign" as const }],
				},
			} as DocumentReviewRequest["files"][number],
		],
	}

	beforeEach(() => {
		viewport.mobile = true
		profileData = { id: "client_123", role: "user" }
		requestData = scheduledRequest
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canRejoin: false,
			canStart: false,
			clientId: "client_123",
		} as Appointment
		routerPush.mockReset()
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

	it("pins Start REN, QChat and Cancel in the bottom action bar while scheduled", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const bar = screen.getByRole("region", { name: "Transaction actions" })
		const start = within(bar).getByRole("button", { name: "Start REN" })
		expect(start).toBeDisabled()
		expect(start).toHaveAttribute("title", "Start opens at the scheduled meeting time")
		expect(within(bar).getByRole("button", { name: /QChat/ })).toBeVisible()
		expect(within(bar).getByTestId("dm-peer-unread-badge")).toHaveAttribute("data-peer", "enp_123")
		expect(within(bar).getByRole("button", { name: "Cancel appointment" })).toBeVisible()
		// Each action renders once — the inline desktop copies are not rendered on phones.
		expect(screen.getAllByRole("button", { name: /QChat/ })).toHaveLength(1)
		expect(screen.getAllByRole("button", { name: "Cancel appointment" })).toHaveLength(1)
	})

	it("shows the summary card and the session progress steps", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const summary = screen.getByRole("region", { name: "Transaction summary" })
		expect(within(summary).getByText("Notarization mode")).toBeVisible()
		expect(within(summary).getByText("REN")).toBeVisible()
		expect(within(summary).getByText("Start opens at the scheduled meeting time")).toBeVisible()

		const steps = within(screen.getByRole("list", { name: "Session progress" })).getAllByRole(
			"listitem"
		)
		expect(steps.map(step => step.getAttribute("data-state"))).toEqual([
			"complete",
			"current",
			"upcoming",
			"upcoming",
		])
		expect(steps[1]).toHaveTextContent("Session link via QChat")
	})

	it("lists signing parties as rows with a status pill", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const parties = screen.getByRole("region", { name: "Signing parties" })
		expect(within(parties).getByText("Luke Client")).toBeVisible()
		expect(within(parties).getByText("Principal")).toBeVisible()
		expect(within(parties).getByText("Unsigned")).toBeVisible()
	})

	it("replaces the inline PDF with a preview card that opens a full-screen viewer", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("region", { name: /Document preview/ })).not.toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Preview document: affidavit.pdf" }))

		const viewer = screen.getByRole("dialog", { name: "Preview of affidavit.pdf" })
		expect(within(viewer).getByRole("button", { name: "Close preview" })).toBeVisible()
		expect(within(viewer).getByRole("button", { name: "Download PDF" })).toBeVisible()
		expect(within(viewer).getByText("Pinch to zoom")).toBeVisible()

		fireEvent.click(within(viewer).getByRole("button", { name: "Close preview" }))
		expect(
			screen.queryByRole("dialog", { name: "Preview of affidavit.pdf" })
		).not.toBeInTheDocument()
	})

	it("opens QChat from the action bar", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
		const bar = screen.getByRole("region", { name: "Transaction actions" })
		expect(screen.queryByTestId("qchat-sheet-open")).not.toBeInTheDocument()
		fireEvent.click(within(bar).getByRole("button", { name: /QChat/ }))
		expect(screen.getByTestId("qchat-sheet-open")).toBeInTheDocument()
	})

	it("uses the Start REN link once the start window opens", () => {
		appointmentData = { ...appointmentData, canStart: true } as Appointment
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const bar = screen.getByRole("region", { name: "Transaction actions" })
		expect(within(bar).getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.getAllByRole("link", { name: "Start REN" })).toHaveLength(1)
	})

	it("switches the primary action to Join REN when the session is live", () => {
		appointmentData = {
			...appointmentData,
			status: "in_session",
			canRejoin: true,
		} as Appointment
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const bar = screen.getByRole("region", { name: "Transaction actions" })
		expect(within(bar).getByRole("link", { name: "Join REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.getAllByRole("link", { name: "Join REN" })).toHaveLength(1)
	})

	it("keeps the desktop layout when the viewport is wide", () => {
		viewport.mobile = false
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("region", { name: "Transaction actions" })).not.toBeInTheDocument()
		expect(screen.queryByRole("region", { name: "Transaction summary" })).not.toBeInTheDocument()
		expect(screen.getByText("Start opens at the scheduled meeting time")).toBeVisible()
	})
})

describe("DocumentReviewDetailPageContent — session progress indicator", () => {
	const approvedMeetingRequest: DocumentReviewRequest = {
		...requestFixture,
		status: "approved",
		approvedPath: "meeting",
		approvedAppointmentId: "apt_123",
	}

	function steps() {
		return within(screen.getByRole("list", { name: "Session progress" }))
			.getAllByRole("listitem")
			.map(step => step.getAttribute("data-state"))
	}

	function asClient() {
		profileData = { id: "client_123", role: "user" }
	}
	function asEnp() {
		profileData = { id: "enp_123", role: "enp" }
	}

	beforeEach(() => {
		viewport.mobile = false
		requestData = approvedMeetingRequest
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canRejoin: false,
			canStart: false,
			clientId: "client_123",
		} as Appointment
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

	for (const [label, mobile] of [
		["desktop", false],
		["mobile", true],
	] as const) {
		for (const [role, setRole] of [
			["client", asClient],
			["ENP", asEnp],
		] as const) {
			it(`shows the session link step as current for the ${role} on ${label}`, () => {
				viewport.mobile = mobile
				setRole()
				render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

				expect(steps()).toEqual(["complete", "current", "upcoming", "upcoming"])
			})
		}
	}

	it("moves to Signing with the session-open copy once the session is live (client)", () => {
		asClient()
		appointmentData = { ...appointmentData, status: "in_session", canRejoin: true } as Appointment
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(steps()).toEqual(["complete", "complete", "current", "upcoming"])
		const banner = screen.getAllByRole("status").find(el => el.getAttribute("data-tone"))
		expect(banner).toHaveAttribute("data-tone", "signing")
		expect(within(banner as HTMLElement).getByText("Signing", { selector: "p" })).toBeVisible()
		expect(
			within(banner as HTMLElement).getByText("The session is open. Join to sign the document.")
		).toBeVisible()
	})

	it("moves the ENP to Signing once the start window opens and keeps Start REN", () => {
		asEnp()
		appointmentData = { ...appointmentData, canStart: true } as Appointment
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(steps()).toEqual(["complete", "complete", "current", "upcoming"])
		expect(
			screen.getByText("The session is open. Start or join it to sign the document.")
		).toBeVisible()
		expect(screen.getByRole("link", { name: "Start REN" })).toBeVisible()
	})

	it("shows every step done and the Completed banner once notarization is complete", () => {
		asEnp()
		requestData = { ...approvedMeetingRequest, notarizationComplete: true }
		appointmentData = { ...appointmentData, status: "ended" } as Appointment
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(steps()).toEqual(["complete", "complete", "complete", "complete"])
		const banner = screen.getAllByRole("status").find(el => el.getAttribute("data-tone"))
		expect(banner).toHaveAttribute("data-tone", "completed")
		expect(within(banner as HTMLElement).getByText("Completed", { selector: "p" })).toBeVisible()
		expect(
			within(banner as HTMLElement).getByText(
				"All parties have signed. This transaction is complete."
			)
		).toBeVisible()
	})

	it("hides the progress before a meeting is approved", () => {
		asClient()
		requestData = { ...requestFixture, status: "pending" }
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("list", { name: "Session progress" })).not.toBeInTheDocument()
	})

	it("does not show the progress for an ENP who is not assigned to the request", () => {
		profileData = { id: "enp_other", role: "enp" }
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("list", { name: "Session progress" })).not.toBeInTheDocument()
	})
})

describe("DocumentReviewDetailPageContent — mobile waiting for a quote", () => {
	const secondFile = {
		...requestFixture.files[0]!,
		fileObjectId: "file_456",
		displayName: "deed.pdf",
		sizeBytes: 2048,
		sortOrder: 1,
	}
	const openRequest: DocumentReviewRequest = {
		...requestFixture,
		status: "open",
		enpId: null,
		enpName: null,
		quoteSentAt: null,
		quoteTotalPhp: null,
		quoteAppointmentId: null,
		claimToken: "tok",
		offersOpenUntil: new Date(Date.now() + 20 * 60_000).toISOString(),
		files: [
			{
				...requestFixture.files[0],
				clientSigningDetails: {
					mode: "live" as const,
					partyStructure: "single" as const,
					principalCapacity: "individual" as const,
					notarizationMode: "remote" as const,
					parties: [{ partyIndex: 0, name: "Luke Client", signingStatus: "to_sign" as const }],
				},
			} as DocumentReviewRequest["files"][number],
			secondFile,
		],
	}

	beforeEach(() => {
		viewport.mobile = true
		profileData = { id: "client_123", role: "user" }
		requestData = openRequest
		appointmentData = undefined
		paymentStatusData = undefined
	})

	afterEach(() => {
		viewport.mobile = false
		vi.restoreAllMocks()
	})

	it("puts the waiting card on top with the chip, one sentence and the quote timer", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("link", { name: /Back to upload list/ })).toBeVisible()
		expect(screen.queryByText("Shared pool — waiting for a notary to approve")).toBeNull()
		expect(screen.queryByText(/Your request is in the shared pool/)).toBeNull()
		expect(screen.queryByText("Waiting", { selector: "p" })).toBeNull()

		const card = screen.getByRole("region", { name: "Waiting for a notary" })
		expect(within(card).getByText("Awaiting notary")).toBeVisible()
		expect(within(card).getByText("Waiting for an ENP to pick it up.")).toBeVisible()
		const timer = within(card).getByRole("timer")
		expect(within(timer).getByText("Notaries can quote for")).toBeVisible()
		expect(within(timer).getByText(/^\d{2}:\d{2}:\d{2}$/)).toBeVisible()
		expect(within(timer).getByText(/Certified notaries can send competing quotes/)).toBeVisible()
		// The timer is folded into the card, not repeated beside it.
		expect(screen.getAllByText("Notaries can quote for")).toHaveLength(1)
		expect(screen.getByText("Notarization mode").nextSibling).toHaveTextContent("REN")
		expect(screen.queryByRole("region", { name: "Transaction summary" })).toBeNull()
	})

	it("hides the inline QR and opens the share dialog from the QR button", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByLabelText("Claim link for notary")).toBeNull()
		fireEvent.click(screen.getByRole("button", { name: "Show QR code to share with a notary" }))

		const dialog = screen.getByRole("dialog", { name: "Share with your notary" })
		expect(
			within(dialog).getByText(
				"Your notary can scan the QR code or open the link to see this upload."
			)
		).toBeVisible()
		expect(within(dialog).getByRole("img", { name: /QR code for notary/ })).toBeInTheDocument()
		expect(within(dialog).getByLabelText("Claim link for notary")).toHaveTextContent(
			/review=review_123/
		)
		expect(within(dialog).getByRole("button", { name: "Copy link" })).toBeVisible()
	})

	it("lists the documents in the bottom sheet with Replace and Remove", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const sheet = screen.getByRole("region", { name: "Documents" })
		expect(within(sheet).getByText("2 documents")).toBeVisible()
		fireEvent.click(within(sheet).getByRole("button", { name: /Documents/, expanded: false }))

		expect(
			within(sheet).getByText("You can replace or remove a document until a notary sends a quote.")
		).toBeVisible()
		expect(within(sheet).getByRole("button", { name: "Preview deed.pdf" })).toBeVisible()
		expect(within(sheet).getByRole("button", { name: "Replace affidavit.pdf" })).toBeEnabled()
		expect(within(sheet).getByRole("button", { name: "Remove affidavit.pdf" })).toBeEnabled()
		expect(within(sheet).getByRole("button", { name: "Remove deed.pdf" })).toBeEnabled()
		expect(within(sheet).queryByText(/A request needs at least one document/)).toBeNull()
		// The documents card is replaced by the sheet.
		expect(screen.queryByText("Documents", { selector: "[data-slot='card-title']" })).toBeNull()
	})

	it("keeps Remove off the only document and says why", () => {
		requestData = { ...openRequest, files: [openRequest.files[0]!] }
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const sheet = screen.getByRole("region", { name: "Documents" })
		fireEvent.click(within(sheet).getByRole("button", { name: /Documents/, expanded: false }))
		expect(within(sheet).getByRole("button", { name: "Remove affidavit.pdf" })).toBeDisabled()
		expect(
			within(sheet).getByText(
				"A request needs at least one document. Replace this one, or cancel the request instead."
			)
		).toBeVisible()
	})

	it("floats one Cancel and keeps signing parties and the request details", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getAllByRole("button", { name: "Cancel" })).toHaveLength(1)
		expect(screen.queryByRole("region", { name: "Transaction actions" })).toBeNull()
		expect(screen.getByRole("region", { name: "Signing parties" })).toBeVisible()
		expect(screen.getByRole("region", { name: "Request details" })).toBeVisible()
	})

	it("slims the open lower card to the requested time and recording, without the opt-in line", () => {
		requestData = {
			...openRequest,
			proposedSlots: ["2026-12-04T01:01:00.000Z"],
			clientRecordingRequested: false,
		} as DocumentReviewRequest
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const card = screen.getByRole("region", { name: "Request details" })
		expect(within(card).getByText("Requested time")).toBeVisible()
		expect(within(card).getByText("Client requested")).toBeVisible()
		expect(within(card).getByText(/^Fri, Dec 4 · 9:01\s*am$/i)).toBeVisible()
		expect(within(card).getByText("Recording")).toBeVisible()
		expect(within(card).getByText("No")).toBeVisible()
		expect(within(card).queryByText(/opted in/)).toBeNull()
		expect(within(card).queryByText("ENP")).toBeNull()
		expect(screen.queryByText("Contact details")).toBeNull()
		expect(screen.queryByText("Client")).toBeNull()
		expect(screen.queryByText("Documents", { selector: "p" })).toBeNull()
	})

	it("drops the repeated notarization mode line inside the signing parties card", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const parties = screen.getByRole("region", { name: "Signing parties" })
		expect(within(parties).getByText("Luke Client")).toBeVisible()
		expect(within(parties).queryByText(/Notarization mode/)).toBeNull()
		expect(screen.getAllByText("Notarization mode")).toHaveLength(1)
	})

	describe("status pending", () => {
		const pendingRequest: DocumentReviewRequest = {
			...openRequest,
			status: "pending",
			enpId: "enp_123",
			enpName: "Atty. Reyes",
			proposedSlots: ["2026-12-04T01:01:00.000Z"],
			offersOpenUntil: new Date(Date.now() + 28 * 60_000).toISOString(),
			files: [openRequest.files[0]!],
		}

		beforeEach(() => {
			requestData = pendingRequest
		})

		it("gives the pending request the redesigned shell with a send-quote timer and no QR", () => {
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.getByRole("link", { name: /Back to upload list/ })).toBeVisible()
			const card = screen.getByRole("region", { name: "Waiting for a notary" })
			expect(within(card).getByText("Awaiting review")).toBeVisible()
			expect(
				within(card).getByText("Waiting for the ENP to review and send your quote.")
			).toBeVisible()
			const timer = within(card).getByRole("timer")
			expect(within(timer).getByText("Waiting for quote")).toBeVisible()
			expect(within(timer).getByText(/^\d{2}:\d{2}:\d{2}$/)).toBeVisible()
			expect(
				within(timer).getByText(
					"Your notary has 30 minutes to send a quote. You will review it here once it arrives. If none arrives, cancel and upload again, or book another notary."
				)
			).toBeVisible()
			expect(
				screen.queryByRole("button", { name: "Show QR code to share with a notary" })
			).toBeNull()
			// The card replaces the separate countdown, summary card and approval line.
			expect(screen.getAllByText("Waiting for quote")).toHaveLength(1)
			expect(screen.queryByRole("region", { name: "Transaction summary" })).toBeNull()
			expect(screen.queryByText(/approved this upload and will send a quote next/)).toBeNull()
			expect(screen.getByText("Notarization mode").nextSibling).toHaveTextContent("REN")
			expect(screen.getAllByRole("button", { name: "Cancel" })).toHaveLength(1)
			expect(screen.getByRole("region", { name: "Documents" })).toBeVisible()
		})

		it("shows the ENP and requested time in the lower card with the recording", () => {
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			const card = screen.getByRole("region", { name: "Request details" })
			expect(within(card).getByText("ENP")).toBeVisible()
			expect(within(card).getByText("Requested time")).toBeVisible()
			expect(within(card).getByText("Atty. Reyes")).toBeVisible()
			expect(within(card).getByText(/^Fri, Dec 4 · 9:01\s*am$/i)).toBeVisible()
			expect(within(card).getByText("Recording")).toBeVisible()
			expect(within(card).queryByText(/opted in/)).toBeNull()
			expect(within(card).queryByText("Client requested")).toBeNull()
			expect(screen.queryByText("Contact details")).toBeNull()
			expect(screen.queryByText("Phone")).toBeNull()
			expect(screen.queryByText("Email")).toBeNull()
			const parties = screen.getByRole("region", { name: "Signing parties" })
			expect(within(parties).queryByText(/Notarization mode/)).toBeNull()
		})

		it("keeps the ENP on the left and leaves the right empty without a requested time", () => {
			requestData = { ...pendingRequest, proposedSlots: [], enpName: null }
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			const card = screen.getByRole("region", { name: "Request details" })
			expect(within(card).getByText("ENP")).toBeVisible()
			expect(within(card).getByText("Not assigned")).toBeVisible()
			expect(within(card).queryByText("Requested time")).toBeNull()
		})

		it("floats QChat above the documents sheet, with the unread badge, and opens it", () => {
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			const sheet = screen.getByRole("region", { name: "Documents" })
			const fab = within(sheet).getByRole("button", { name: "QChat" })
			expect(within(fab).getByTestId("dm-peer-unread-badge")).toHaveAttribute(
				"data-peer",
				"enp_123"
			)
			// One QChat only: not in the top card, not duplicated elsewhere.
			expect(screen.getAllByRole("button", { name: /QChat/ })).toHaveLength(1)
			const card = screen.getByRole("region", { name: "Waiting for a notary" })
			expect(within(card).queryByRole("button", { name: /QChat/ })).toBeNull()
			// Bottom stays the single Cancel; no Review quote while pending.
			expect(screen.getAllByRole("button", { name: "Cancel" })).toHaveLength(1)
			expect(screen.queryByRole("button", { name: "Review quote" })).toBeNull()

			expect(screen.queryByTestId("qchat-sheet-open")).toBeNull()
			fireEvent.click(fab)
			expect(screen.getByTestId("qchat-sheet-open")).toBeInTheDocument()
		})

		it("keeps the QChat button on the sheet's top edge when the sheet opens", () => {
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			const sheet = screen.getByRole("region", { name: "Documents" })
			fireEvent.click(within(sheet).getByRole("button", { name: /Documents/, expanded: false }))
			expect(within(sheet).getByRole("button", { name: "QChat" })).toBeVisible()
		})

		describe("quote sent", () => {
			const quoteSentRequest: DocumentReviewRequest = {
				...pendingRequest,
				status: "quote_sent",
				quoteSentAt: "2026-12-04T01:00:00.000Z",
				quoteExpiresAt: new Date(Date.now() + 40 * 60_000).toISOString(),
				quoteTotalPhp: 1500,
				offersOpenUntil: new Date(Date.now() + 10 * 60_000).toISOString(),
			}

			beforeEach(() => {
				requestData = quoteSentRequest
			})

			it("extends the redesigned shell: chip, client line, no waiting timer", () => {
				render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

				expect(screen.getByRole("link", { name: /Back to upload list/ })).toBeVisible()
				const card = screen.getByRole("region", { name: "Waiting for a notary" })
				expect(within(card).getByText("Quote sent")).toBeVisible()
				expect(
					within(card).getByText("Your quote is ready. Review and pay it to confirm the session.")
				).toBeVisible()
				expect(within(card).queryByRole("timer")).toBeNull()
				expect(screen.queryByText("Waiting for quote")).toBeNull()
				expect(screen.getByText("Notarization mode").nextSibling).toHaveTextContent("REN")
				expect(screen.getByRole("region", { name: "Documents" })).toBeVisible()
				expect(screen.queryByText("Contact details")).toBeNull()
				const lower = screen.getByRole("region", { name: "Request details" })
				expect(within(lower).getByText("ENP")).toBeVisible()
				expect(within(lower).getByText("Atty. Reyes")).toBeVisible()
				expect(within(lower).getByText("Requested time")).toBeVisible()
				expect(within(lower).getByText("Recording")).toBeVisible()
				expect(
					within(screen.getByRole("region", { name: "Signing parties" })).queryByText(
						/Notarization mode/
					)
				).toBeNull()
			})

			it("keeps the quote payment countdown", () => {
				render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

				expect(screen.getByText("Time left to pay")).toBeVisible()
			})

			it("pins Cancel on the left and a filled Review quote on the right", () => {
				render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

				const cancel = screen.getByRole("button", { name: "Cancel" })
				const review = screen.getByRole("button", { name: "Review quote" })
				expect(screen.getAllByRole("button", { name: "Review quote" })).toHaveLength(1)
				expect(cancel.parentElement).toBe(review.parentElement)
				expect(
					cancel.compareDocumentPosition(review) & Node.DOCUMENT_POSITION_FOLLOWING
				).toBeTruthy()
				expect(review.className).toContain("bg-primary")
				expect(cancel.className).toContain("text-destructive")
				expect(cancel.className).not.toContain("bg-primary")
				expect(screen.getByRole("button", { name: "QChat" })).toBeVisible()
			})

			it("leaves Cancel alone while a payment proof is pending", () => {
				paymentStatusData = { paid: false, externalPayment: { proofStatus: "submitted" } }
				render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

				expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible()
				expect(screen.queryByRole("button", { name: "Review quote" })).toBeNull()
			})

			it("opens nothing editable on the documents: no Replace or Remove", () => {
				render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

				expect(screen.queryByRole("button", { name: /^Replace / })).toBeNull()
				expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull()
			})

			it("stays the desktop layout on a wide screen", () => {
				viewport.mobile = false
				render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

				expect(screen.queryByRole("region", { name: "Waiting for a notary" })).toBeNull()
				expect(screen.getByText("Contact details")).toBeVisible()
				expect(screen.getByRole("button", { name: "Review quote" })).toBeVisible()
			})
		})

		it("leaves the desktop pending layout as it was", () => {
			viewport.mobile = false
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

			expect(screen.queryByRole("region", { name: "Waiting for a notary" })).toBeNull()
			expect(screen.getByText("Contact details")).toBeVisible()
			expect(screen.getAllByText("Atty. Reyes").length).toBeGreaterThan(0)
			expect(screen.getByText(/approved this upload and will send a quote next/)).toBeVisible()
		})
	})

	it("keeps QR in the top card and shows no QChat while still waiting for an ENP", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		const card = screen.getByRole("region", { name: "Waiting for a notary" })
		expect(
			within(card).getByRole("button", { name: "Show QR code to share with a notary" })
		).toBeVisible()
		expect(screen.queryByRole("button", { name: /QChat/ })).toBeNull()
		expect(screen.queryByRole("button", { name: "Review quote" })).toBeNull()
	})

	it("leaves the desktop layout as it was", () => {
		viewport.mobile = false
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("region", { name: "Waiting for a notary" })).toBeNull()
		expect(screen.getByText("Shared pool — waiting for a notary to approve")).toBeVisible()
		expect(screen.getByLabelText("Claim link for notary")).toBeVisible()
		expect(screen.getByText("Documents", { selector: "[data-slot='card-title']" })).toBeVisible()
	})
	describe("\"I'm not a signer\" uploader on an approved IEN review", () => {
		const approvedIen = (requesterOnly: boolean): DocumentReviewRequest => ({
			...requestFixture,
			status: "approved",
			sessionMode: "in_person",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_ien_shell",
			activeQuicksignProjectId: "qs_1",
			files: requestFixture.files.map(file => ({
				...file,
				clientSigningDetails: {
					parties: [
						{
							partyIndex: 0,
							name: "Maya Cruz",
							...(requesterOnly ? { requesterOnly: true } : {}),
						},
					],
				},
			})) as DocumentReviewRequest["files"],
		})

		beforeEach(() => {
			profileData = { id: "client_123", role: "user", identityStatus: "verified" }
			appointmentData = {
				id: "apt_ien_shell",
				status: "confirmed",
				sessionMode: "in_person",
				kind: "quicksign",
				enpId: "enp_123",
				clientId: "client_123",
				clientName: "Maya Cruz",
				title: "Affidavit",
				canRejoin: false,
				canStart: true,
			} as Appointment
		})

		it("offers Sign IEN to the client who signs", () => {
			requestData = approvedIen(false)
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
			expect(
				screen.queryAllByRole("link", { name: /Sign IEN|Open signing link/ }).length +
					screen.queryAllByRole("button", { name: /Sign IEN/ }).length
			).toBeGreaterThan(0)
		})

		it("hides Sign IEN and Open signing link when the uploader ticked it on every document", () => {
			requestData = approvedIen(true)
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
			expect(screen.queryByRole("link", { name: /Sign IEN|Open signing link/ })).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: /Sign IEN/ })).not.toBeInTheDocument()
		})

		it("hides Sign IEN on the client mobile approved IEN layout too", () => {
			viewport.mobile = true
			requestData = approvedIen(false)
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
			const mobileShowsSign = screen.queryByTestId("client-ien-approved-sign") !== null
			cleanup()

			requestData = approvedIen(true)
			render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)
			expect(screen.queryByTestId("client-ien-approved-sign")).not.toBeInTheDocument()
			expect(mobileShowsSign).toBe(true)
		})
	})
})
