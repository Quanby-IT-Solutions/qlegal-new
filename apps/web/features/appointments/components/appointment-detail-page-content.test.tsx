import * as React from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { format } from "date-fns"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { EDST_SESSION_START_BLOCKED_TITLE } from "@/features/edst/lib/edst-session-start-gate"

import { AppointmentDetailPageContent } from "./appointment-detail-page-content"

const edstGate = vi.hoisted(() => ({
	appointment: false,
	documentReviewRequest: false,
	lastEdstEnabled: undefined as boolean | undefined,
	lastDetailsEnabled: undefined as boolean | undefined,
}))
const routerPush = vi.hoisted(() => vi.fn())
const routerReplace = vi.hoisted(() => vi.fn())
const detailSearch = vi.hoisted(() => ({ from: "" }))
const lobbyLocation = vi.hoisted(() => ({
	verified: false,
	isSuccess: false,
	isError: false,
	isPending: false,
}))
const viewport = vi.hoisted(() => ({ mobile: false }))
const edstDocs = vi.hoisted(() => ({ current: [] as Array<Record<string, unknown>> }))
const signersReadiness = vi.hoisted(() => ({ current: null as null | "ready" | "needs_setup" }))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => viewport.mobile,
}))

vi.mock("@/features/messages/components/dm-peer-unread-badge", () => ({
	DmPeerUnreadBadge: () => null,
}))
const prepareReviewQuicksignSession = vi.hoisted(() => vi.fn())
const ienSigningTurn = vi.hoisted(() => ({
	attachments: [] as Array<Record<string, unknown>>,
	signerStatuses: [] as Array<Record<string, unknown>>,
}))

vi.mock("@tanstack/react-query", () => ({
	// Like TanStack Query: results go through `combine` when the caller passes one.
	useQueries: ({
		queries,
		combine,
	}: {
		queries: unknown[]
		combine?: (results: Array<{ data: unknown; dataUpdatedAt: number }>) => unknown
	}) => {
		const results = queries.map((_query, index) => ({
			data: ienSigningTurn.signerStatuses[index],
			dataUpdatedAt: index,
		}))
		return combine ? combine(results) : results
	},
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		session: {
			listMeetingDocumentSigners: {
				queryOptions: ({ input }: { input: { documentId: string } }) => ({
					queryKey: ["meeting-signers", input.documentId],
				}),
			},
		},
	},
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: routerPush, replace: routerReplace, prefetch: vi.fn() }),
	useSearchParams: () => new URLSearchParams(detailSearch.from ? { from: detailSearch.from } : {}),
}))

vi.mock("@/features/sessions/api/location-verification.hooks", () => ({
	useLobbyLocationStatusQuery: () => ({
		data: lobbyLocation.isSuccess ? { verified: lobbyLocation.verified } : undefined,
		isSuccess: lobbyLocation.isSuccess,
		isError: lobbyLocation.isError,
		isPending: lobbyLocation.isPending,
		isFetchedAfterMount: lobbyLocation.isSuccess || lobbyLocation.isError,
	}),
}))

vi.mock("@/features/document-review/lib/launch-review-quicksign", () => ({
	prepareReviewQuicksignSession,
}))

vi.mock("@/features/document-review/components/ien-session-launch-dialog", () => ({
	IenSessionLaunchDialog: ({ open }: { open: boolean }) =>
		open ? <div data-testid="ien-session-launch">Opening IEN session</div> : null,
}))

vi.mock("@/features/edst/api/edst.hooks", () => ({
	useEdstDocumentsQuery: (_source: string, _id: string, options?: { enabled?: boolean }) => ({
		data: options?.enabled === false ? undefined : { documents: edstDocs.current, editable: true },
	}),
	useUpdateEdstDocumentMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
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
	) => {
		edstGate.lastDetailsEnabled = enabled
		return enabled ? edstGate[source] : false
	},
}))

const appointmentFixture: Appointment = {
	id: "apt_123",
	clientId: "client_123",
	clientName: "Maya Cruz",
	enpId: "enp_123",
	enpName: "Atty. Reyes",
	title: "Document notarization",
	description: null,
	status: "quote_sent",
	scheduledAt: "2026-08-11T10:00:00.000Z",
	durationMinutes: 30,
	location: null,
	isVirtual: true,
	meetingUrl: null,
	notes: null,
	notarizationType: "acknowledgment",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	kind: "standard",
	declineReason: null,
	cancelledBy: null,
	cancelReasonCode: null,
	quoteSentAt: "2026-08-10T10:00:00.000Z",
	quoteNotes: "Please review the quote.",
	quoteTotalPhp: 1500,
	bookingPaymentMethod: null,
	confirmedAt: null,
	documentsCount: 2,
	canStart: false,
	canRejoin: false,
	enbSigningStatus: "not_started",
	enbSigningStartedAt: null,
	enbSigningCompletedAt: null,
	refundRequestStatus: null,
	releasedPaymentCredit: null,
	appliedSavedPaymentCredit: null,
	activeReassignmentProposal: null,
	expectedSessionSignerCount: 2,
	sessionSignerRoles: ["enp", "principal"],
	sessionSignerSlots: [],
	parentAppointmentId: null,
	childAppointmentIds: [],
	createdAt: new Date("2026-08-10T09:00:00.000Z"),
	updatedAt: new Date("2026-08-10T09:00:00.000Z"),
}

let appointmentData = appointmentFixture
let profileData = {
	id: "client_123",
	identityStatus: "verified",
}

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		data: appointmentData,
		isPending: false,
		isError: false,
		refetch: vi.fn(),
	}),
	useCancelAppointmentMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
	useRescheduleRenSignerSlotsMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
	useRescheduleIenSignerSlotsMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
	useRescheduleConsultationMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
	useClientRescheduleMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
	useBookingQuotePaymentStatusQuery: () => ({
		data: quotePaymentStatus.current,
		refetch: vi.fn(),
	}),
	useSetQuotePaymentDeadlineMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useAcceptBookingQuoteMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useConfirmExternalQuotePaymentMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useRejectExternalQuotePaymentMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: profileData,
	}),
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({ data: ienSigningTurn.attachments }),
	useMeetingPaymentStatusQuery: () => ({ data: undefined, isSuccess: false, isError: false }),
}))

// The document preview card has its own tests; here only the page's signing-turn copy matters.
vi.mock("./appointment-ien-document-preview-card", () => ({
	AppointmentIenDocumentPreviewCard: () => null,
	useAppointmentIenDocumentState: () => ({
		signersQ: { isPending: false },
		signersResult: undefined,
		signingComplete: false,
		notarizedPdfLocked: false,
		notarizedPdfLoading: false,
		notarizedPdfError: false,
		notarizedPdfUrl: null,
		notarizedPdfName: null,
		showNotarizedDocument: false,
		documentName: "Affidavit.pdf",
		password: null,
		statusNote: null,
	}),
}))

const quotePaymentStatus = vi.hoisted(() => ({ current: undefined as unknown }))

const linkedReview = vi.hoisted(() => ({
	current: null as null | Record<string, unknown>,
}))

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useDocumentReviewRequestsQuery: () => ({
		data: linkedReview.current ? [linkedReview.current] : [],
		isPending: false,
	}),
	useDocumentReviewRequestQuery: (id: string | undefined) => ({
		data: id && linkedReview.current?.id === id ? linkedReview.current : undefined,
		isPending: false,
	}),
	useDocumentReviewClientKycIdQuery: () => ({ data: undefined, isLoading: false, isError: false }),
}))

vi.mock("@/features/document-review/components/mobile/pdf-first-page-thumbnail", () => ({
	PdfFirstPageThumbnail: () => null,
}))

vi.mock("@/features/document-review/components/upload-review-file-version-button", () => ({
	canUploadReviewFileVersion: (
		request: { status: string },
		viewer: "client" | "assigned-enp" | "other"
	) => viewer !== "other" && request.status === "approved",
	UploadReviewFileVersionButton: ({ disabledReason }: { disabledReason?: string }) => (
		<button type="button" disabled={Boolean(disabledReason)}>
			Upload
		</button>
	),
}))

vi.mock("@/features/document-review/components/replace-review-file-version-button", () => ({
	DOCUMENT_REVIEW_REPLACE_ADVISORY:
		"Please review the uploaded document to ensure it is correct. If changes are needed, click Replace to upload a new version.",
	ReplaceReviewFileVersionButton: ({
		displayName,
		disabled,
		disabledReason,
	}: {
		displayName?: string | null
		disabled?: boolean
		disabledReason?: string
	}) => (
		<button
			type="button"
			disabled={Boolean(disabled) || Boolean(disabledReason)}
			aria-label={`Replace ${displayName ?? "document"}`}
		>
			Replace
		</button>
	),
}))

vi.mock("@/features/document-review/components/enp-review-document-dialog", () => ({
	EnpReviewDocumentDialog: () => null,
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: () => () => undefined,
}))

vi.mock("./appointment-quote-payment-hold-notice", () => ({
	AppointmentQuotePaymentHoldNotice: () => null,
}))

vi.mock("./client-cancel-appointment-button", () => ({
	ClientCancelAppointmentButton: () => <button type="button">Cancel appointment</button>,
}))

vi.mock("./appointment-enp-change-request-panel", () => ({
	AppointmentEnpChangeRequestPanel: () => (
		<div>
			<div>Lawyer Change Requested</div>
			<button type="button">Accept Change</button>
			<button type="button">Deny Change</button>
		</div>
	),
}))

vi.mock("./booking-quote-review-dialog", () => ({
	BookingQuoteReviewDialog: ({ open }: { open: boolean }) =>
		open ? <div aria-label="Review notary quote" role="dialog" /> : null,
}))

vi.mock("@/features/document-review/components/split-ren-child-meeting-actions", () => ({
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

vi.mock("./appointment-guest-invite-actions", () => ({
	AppointmentGuestInviteActions: ({
		childAppointmentIds = [],
	}: {
		childAppointmentIds?: string[]
	}) => (
		<div data-testid="guest-invite-actions">
			{childAppointmentIds.length > 0 ? (
				childAppointmentIds.map(id => (
					<button key={id} type="button">
						Invite for {id}
					</button>
				))
			) : (
				<button type="button">Invite Witness / Principal</button>
			)}
		</div>
	),
}))

vi.mock("./hybrid-signer-setup-card", () => ({
	HybridSignerSetupCard: () => <div data-testid="hybrid-signer-setup" />,
}))

vi.mock("./appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: () => null,
}))

vi.mock("@/features/edst/components/edst-details-card", () => ({
	EdstDetailsCard: ({
		variant = "default",
		alwaysExpanded = false,
	}: {
		variant?: string
		alwaysExpanded?: boolean
	}) => (
		<div
			data-testid="edst-details-card"
			data-variant={variant}
			data-always-expanded={alwaysExpanded ? "true" : "false"}
		/>
	),
	EdstStatusChip: ({ saved }: { saved: boolean }) => (
		<span>{saved ? "Saved" : "Needs details"}</span>
	),
}))

vi.mock("@/features/messages/components/dm-peer-chat-sheet", () => ({
	DmPeerChatSheet: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">QChat sheet</div> : null,
}))

// The pre-session signers card (#1005/#1006) runs its own queries and needs a QueryClient;
// these tests cover the details page around it, so stub it like the other panels.
vi.mock("@/features/qsign-signing/components/qsign-pre-session-fields-card", () => ({
	QsignPreSessionFieldsCard: ({
		layout = "default",
		onReadinessChange,
	}: {
		layout?: string
		onReadinessChange?: (readiness: "ready" | "needs_setup" | null) => void
	}) => {
		React.useEffect(() => {
			onReadinessChange?.(signersReadiness.current)
		}, [onReadinessChange])
		return <div data-testid="qsign-pre-session-fields" data-layout={layout} />
	},
}))

vi.mock("@/features/tokens/components/session-qredits-consumed-card", () => ({
	SessionQreditsConsumedCard: () => <div data-testid="session-qredits-consumed" />,
}))

describe("AppointmentDetailPageContent", () => {
	beforeEach(() => {
		edstGate.appointment = false
		edstGate.documentReviewRequest = false
		routerPush.mockReset()
		routerReplace.mockReset()
		detailSearch.from = ""
		lobbyLocation.verified = false
		lobbyLocation.isSuccess = false
		lobbyLocation.isError = false
		lobbyLocation.isPending = false
		appointmentData = appointmentFixture
		profileData = {
			id: "client_123",
			identityStatus: "verified",
		}
		linkedReview.current = null
		ienSigningTurn.attachments = []
		ienSigningTurn.signerStatuses = []
		prepareReviewQuicksignSession.mockReset()
		prepareReviewQuicksignSession.mockResolvedValue({ fromReview: true })
		viewport.mobile = false
		edstDocs.current = []
		signersReadiness.current = null
		quotePaymentStatus.current = undefined
	})

	describe("ENP mobile quote-sent layout", () => {
		const quoteSentReview = {
			id: "review_123",
			title: "Affidavit of Loss",
			status: "quote_sent",
			clientName: "Maya Cruz",
			quoteAppointmentId: "apt_123",
			quoteSentAt: "2026-08-10T10:00:00.000Z",
			quoteTotalPhp: 1500,
			approvedPath: null,
			approvedAppointmentId: null,
			activeQuicksignProjectId: null,
			notarizationComplete: false,
			sessionMode: "in_person",
			proposedSlots: [],
			files: [
				{
					fileObjectId: "file_1",
					documentKey: "doc_1",
					displayName: "Affidavit.pdf",
					sizeBytes: 1024,
					mimeType: "application/pdf",
				},
			],
		}
		const quoteSentIen: Appointment = {
			...appointmentFixture,
			status: "quote_sent",
			kind: "standard",
			sessionMode: "in_person",
			isVirtual: false,
			quotePaymentChannel: "external",
			quoteExpiresAt: null,
		}

		beforeEach(() => {
			profileData = { id: "enp_123", identityStatus: "verified" }
			appointmentData = quoteSentIen
			linkedReview.current = quoteSentReview
		})

		it("renders the redesigned page with the pinned Cancel quote and Send payment notice footer on phones", () => {
			viewport.mobile = true
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const page = screen.getByTestId("enp-quote-sent-appointment-mobile")
			const status = within(page).getByRole("region", { name: "Request status" })
			expect(within(status).getByText("Document notarization")).toBeVisible()
			expect(within(status).getByText("Quote sent")).toBeVisible()
			expect(
				within(status).getByText("Waiting for the client to review and pay your quote.")
			).toBeVisible()
			expect(within(page).getByRole("region", { name: "Session details" })).toBeVisible()
			expect(within(page).getByRole("region", { name: "Client ID" })).toBeVisible()
			expect(within(page).getByRole("button", { name: "Open QChat" })).toBeVisible()

			const footer = screen.getByTestId("enp-quote-footer")
			expect(within(footer).getByRole("button", { name: "Cancel quote" })).toBeVisible()
			expect(within(footer).getByRole("button", { name: "Send payment notice" })).toBeVisible()
			// The old layout's pieces are gone: the Schedule grid summary and the QChat + Cancel bar.
			expect(screen.queryByRole("region", { name: "Appointment summary" })).toBeNull()
			expect(screen.queryByRole("region", { name: "Transaction actions" })).toBeNull()
		})

		it("keeps the deadline countdown and Change deadline once a payment window is set", () => {
			viewport.mobile = true
			appointmentData = { ...quoteSentIen, quoteExpiresAt: "2099-01-01T00:00:00.000Z" }
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const footer = screen.getByTestId("enp-quote-footer")
			expect(within(footer).getByRole("button", { name: "Change deadline" })).toBeVisible()
			expect(within(footer).getByRole("button", { name: "Cancel quote" })).toBeVisible()
			expect(screen.getByText(/Pay by/)).toBeVisible()
		})

		it("opens QChat from the round button", () => {
			viewport.mobile = true
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			fireEvent.click(screen.getByRole("button", { name: "Open QChat" }))

			expect(screen.getByRole("dialog")).toHaveTextContent("QChat sheet")
		})

		it("keeps the old layout on desktop", () => {
			viewport.mobile = false
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByTestId("enp-quote-sent-appointment-mobile")).toBeNull()
			expect(screen.queryByTestId("enp-quote-footer")).toBeNull()
			expect(screen.getByRole("heading", { name: "Document notarization" })).toBeVisible()
			expect(screen.getByRole("button", { name: "Review quote" })).toBeVisible()
			expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible()
			expect(screen.queryByRole("button", { name: "Cancel quote" })).toBeNull()
		})

		it("keeps the existing phone layout when no review is linked to the appointment", () => {
			viewport.mobile = true
			linkedReview.current = null
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByTestId("enp-quote-sent-appointment-mobile")).toBeNull()
			expect(screen.getByRole("region", { name: "Appointment summary" })).toBeVisible()
			expect(screen.getByRole("region", { name: "Transaction actions" })).toBeVisible()
		})

		it("does not change the client's view on phones", () => {
			viewport.mobile = true
			profileData = { id: "client_123", identityStatus: "verified" }
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByTestId("enp-quote-sent-appointment-mobile")).toBeNull()
		})
	})

	describe("ENP mobile layout", () => {
		const confirmedRen: Appointment = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canStart: false,
			canRejoin: false,
			clientPhone: "+639171234567",
		}
		const savedEdst = {
			fileObjectId: "file_1",
			displayName: "Deed.pdf",
			documentType: "Deed of Sale",
			edstCount: 1,
			amountPhp: 20,
			atcCode: "DS114",
			transactionNo: "2456445",
			paidAt: "2026-08-10T08:00:00+08:00",
			stamps: [],
		}

		beforeEach(() => {
			viewport.mobile = true
			profileData = { id: "enp_123", identityStatus: "verified" }
			appointmentData = confirmedRen
		})

		it("shows the summary card, waiting status, real next step and the pinned bar while waiting", () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const summary = screen.getByRole("region", { name: "Appointment summary" })
			expect(within(summary).getByText("Notarization mode")).toBeVisible()
			expect(within(summary).getByText("REN")).toBeVisible()
			expect(within(summary).getByText("Maya Cruz")).toBeVisible()
			expect(within(summary).getByText("Client · +639171234567")).toBeVisible()
			expect(within(summary).getByRole("button", { name: /Reschedule/ })).toBeVisible()

			const status = screen.getByRole("status", { name: "Session status" })
			expect(status).toHaveAttribute("data-progress", "waiting")
			expect(within(status).getByRole("list", { name: "Session progress" })).toBeVisible()
			expect(within(status).getByTestId("enp-next-step")).toHaveTextContent(
				"Start session — Available once the scheduled window opens."
			)

			const bar = screen.getByRole("region", { name: "Transaction actions" })
			expect(within(bar).getByRole("button", { name: "Start REN" })).toBeDisabled()
			expect(within(bar).getByRole("button", { name: "QChat" })).toBeVisible()
			expect(within(bar).getByRole("button", { name: "Cancel" })).toBeVisible()
			// The inline copies move into the bar and the summary card.
			expect(screen.getAllByRole("button", { name: "Cancel" })).toHaveLength(1)
			expect(screen.getAllByRole("button", { name: "Start REN" })).toHaveLength(1)
			expect(screen.getByRole("link", { name: "Prepare lobby" })).toBeVisible()
			expect(screen.queryByText("Appointment confirmed")).not.toBeInTheDocument()
		})

		it("opens QChat with the client from the bar", async () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			await userEvent.click(
				within(screen.getByRole("region", { name: "Transaction actions" })).getByRole("button", {
					name: "QChat",
				})
			)

			expect(screen.getByRole("dialog")).toHaveTextContent("QChat sheet")
		})

		it("shows Signing and the real Join label once the session is open", () => {
			appointmentData = { ...confirmedRen, status: "in_session", canRejoin: true }

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByRole("status", { name: "Session status" })).toHaveAttribute(
				"data-progress",
				"signing"
			)
			expect(
				screen.getByText("The session is open. Start or join it to sign the document.")
			).toBeVisible()
			const bar = screen.getByRole("region", { name: "Transaction actions" })
			expect(within(bar).getByRole("link", { name: "Join REN" })).toHaveAttribute(
				"href",
				"/appointments/apt_123/lobby"
			)
		})

		describe("ended sessions", () => {
			const linkReview = (notarizationComplete: boolean) => {
				linkedReview.current = {
					id: "review_123",
					clientName: "Maya Cruz",
					status: "approved",
					approvedAppointmentId: "apt_123",
					quoteAppointmentId: "apt_123",
					childAppointmentIds: [],
					notarizationComplete,
					uploadLimitMb: 15,
					enpId: "enp_123",
					clientId: "client_123",
					files: [],
				}
			}

			it("reads Ended with the publishes-shortly banner until the document is published", () => {
				appointmentData = { ...confirmedRen, status: "ended" }
				linkReview(false)

				render(<AppointmentDetailPageContent appointmentId="apt_123" />)

				expect(screen.getByText("Ended", { selector: "[data-slot='badge']" })).toBeVisible()
				expect(screen.queryByText("Completed")).not.toBeInTheDocument()
				expect(
					screen.getByText("The session has ended. The notarized document publishes shortly.")
				).toBeVisible()
			})

			it("reads Completed once the notarization is complete and the document is published", () => {
				appointmentData = { ...confirmedRen, status: "ended" }
				linkReview(true)

				render(<AppointmentDetailPageContent appointmentId="apt_123" />)

				expect(screen.getByText("Completed", { selector: "[data-slot='badge']" })).toBeVisible()
				expect(screen.queryByText("Ended")).not.toBeInTheDocument()
				expect(
					screen.getByText(
						"This notarization is complete. The notarized document has been published."
					)
				).toBeVisible()
				expect(screen.queryByText(/publishes shortly/)).not.toBeInTheDocument()
			})
		})

		it("marks eDST Saved in the checklist when every receipt is saved", () => {
			edstDocs.current = [savedEdst]

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const row = screen.getByRole("button", { name: /BIR eDST receipt details/ })
			expect(row).toHaveTextContent("Saved")
			expect(screen.getByTestId("edst-details-card")).toHaveAttribute("data-variant", "mobile")
			expect(screen.getByTestId("edst-details-card")).toHaveAttribute(
				"data-always-expanded",
				"false"
			)
		})

		it("marks eDST Needs details while a receipt is unsaved", () => {
			edstDocs.current = [{ ...savedEdst, transactionNo: null, paidAt: null }]

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByRole("button", { name: /BIR eDST receipt details/ })).toHaveTextContent(
				"Needs details"
			)
		})

		it("keeps the eDST checklist, Upload and the Preview document card on phones", () => {
			edstDocs.current = [{ ...savedEdst, transactionNo: null, paidAt: null }]
			linkedReview.current = {
				id: "review_123",
				clientName: "Maya Cruz",
				status: "approved",
				approvedAppointmentId: "apt_123",
				quoteAppointmentId: "apt_123",
				childAppointmentIds: [],
				notarizationComplete: false,
				uploadLimitMb: 15,
				enpId: "enp_123",
				clientId: "client_123",
				files: [
					{
						fileObjectId: "file_new",
						documentKey: "doc_1",
						displayName: "Affidavit-of-Loss.pdf",
						sizeBytes: 2200,
						feePhp: 60,
						signingLocked: false,
						versions: [
							{
								fileObjectId: "file_new",
								displayName: "Affidavit-of-Loss.pdf",
							},
						],
					},
				],
			}

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByRole("button", { name: /BIR eDST receipt details/ })).toHaveTextContent(
				"Needs details"
			)
			expect(screen.getByTestId("edst-details-card")).toHaveAttribute(
				"data-always-expanded",
				"false"
			)
			expect(screen.getByRole("button", { name: "Upload" })).toBeEnabled()
			expect(screen.getByRole("button", { name: "Replace Affidavit-of-Loss.pdf" })).toBeEnabled()
			expect(screen.getByRole("button", { name: "View" })).toBeVisible()
			expect(screen.getByText("Preview document")).toBeVisible()
		})

		it("shows Signers and fields as Optional (not a blocker) from the signers card", () => {
			signersReadiness.current = "needs_setup"

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const row = screen.getByRole("button", { name: /Signers and fields/ })
			expect(row).toHaveTextContent("Optional")
			expect(row).toHaveTextContent("Set up now or during the session")
			expect(row).not.toHaveTextContent("Needs setup")
			expect(screen.getByTestId("qsign-pre-session-fields")).toHaveAttribute(
				"data-layout",
				"mobile"
			)
		})

		it("keeps the pinned bar off desktop", () => {
			viewport.mobile = false

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByRole("region", { name: "Transaction actions" })).not.toBeInTheDocument()
		})
	})

	describe("ENP desktop layout", () => {
		const confirmedRen: Appointment = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canStart: false,
			canRejoin: false,
			clientPhone: "+639171234567",
		}
		const savedEdst = {
			fileObjectId: "file_1",
			displayName: "Deed.pdf",
			documentType: "Deed of Sale",
			edstCount: 1,
			amountPhp: 20,
			atcCode: "DS114",
			transactionNo: "2456445",
			paidAt: "2026-08-10T08:00:00+08:00",
			stamps: [],
		}

		beforeEach(() => {
			viewport.mobile = false
			profileData = { id: "enp_123", identityStatus: "verified" }
			appointmentData = confirmedRen
		})

		it("lays out the summary, waiting status and side cards in two columns with header actions", () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const layout = screen.getByTestId("enp-desktop-layout")
			const [main, side] = Array.from(layout.children) as HTMLElement[]
			const summary = within(main!).getByRole("region", { name: "Appointment summary" })
			expect(within(summary).getByText("REN")).toBeVisible()
			expect(within(summary).getByText("Client · +639171234567")).toBeVisible()

			const status = within(main!).getByRole("status", { name: "Session status" })
			expect(status).toHaveAttribute("data-progress", "waiting")
			expect(within(status).getByTestId("enp-next-step")).toHaveTextContent(
				"Start session — Available once the scheduled window opens."
			)
			expect(within(side!).getByTestId("edst-details-card")).toHaveAttribute(
				"data-variant",
				"mobile"
			)
			expect(within(side!).getByTestId("qsign-pre-session-fields")).toBeInTheDocument()

			// Actions stay in the header row: no pinned bar on desktop.
			expect(screen.queryByRole("region", { name: "Transaction actions" })).not.toBeInTheDocument()
			const start = screen.getByRole("button", { name: "Start REN" })
			expect(start).toBeDisabled()
			const row = start.closest("div.flex.flex-wrap.items-center.gap-2") as HTMLElement
			expect(within(row).getByRole("button", { name: "QChat" })).toBeVisible()
			expect(within(row).getByRole("button", { name: "Cancel" })).toBeVisible()
			expect(within(row).getByRole("link", { name: "Prepare lobby" })).toBeVisible()
			expect(screen.getAllByRole("button", { name: "Cancel" })).toHaveLength(1)
			expect(screen.queryByText("Appointment confirmed")).not.toBeInTheDocument()
		})

		it("shows Signing and the real Join label in the header once the session is open", () => {
			appointmentData = { ...confirmedRen, status: "in_session", canRejoin: true }

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByRole("status", { name: "Session status" })).toHaveAttribute(
				"data-progress",
				"signing"
			)
			expect(screen.getByRole("link", { name: "Join REN" })).toHaveAttribute(
				"href",
				"/appointments/apt_123/lobby"
			)
		})

		it("opens QChat with the client from the header", async () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			await userEvent.click(screen.getByRole("button", { name: "QChat" }))

			expect(screen.getByRole("dialog")).toHaveTextContent("QChat sheet")
		})

		it("shows the eDST checklist row like mobile and keeps the side card always expanded", () => {
			edstDocs.current = [{ ...savedEdst, transactionNo: null, paidAt: null }]

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const checklist = screen.getByRole("list", { name: "Before the session" })
			expect(
				within(checklist).getByRole("button", { name: /BIR eDST receipt details/ })
			).toHaveTextContent("Needs details")
			const card = screen.getByTestId("edst-details-card")
			expect(card).toHaveAttribute("data-variant", "mobile")
			expect(card).toHaveAttribute("data-always-expanded", "true")
		})

		it("keeps the saved eDST row on desktop once the receipt is saved", () => {
			edstDocs.current = [savedEdst]

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const checklist = screen.getByRole("list", { name: "Before the session" })
			expect(
				within(checklist).getByRole("button", { name: /BIR eDST receipt details/ })
			).toHaveTextContent("Saved")
		})

		it("shows Signers and fields as Optional and never blocks Start REN", () => {
			signersReadiness.current = "needs_setup"

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByRole("button", { name: /Signers and fields/ })).toHaveTextContent(
				"Optional"
			)
			expect(screen.queryByText("Needs setup")).not.toBeInTheDocument()
		})

		it("hides Upload and the Preview document card, and keeps Replace and View", () => {
			linkedReview.current = {
				id: "review_123",
				clientName: "Maya Cruz",
				status: "approved",
				approvedAppointmentId: "apt_123",
				quoteAppointmentId: "apt_123",
				childAppointmentIds: [],
				notarizationComplete: false,
				uploadLimitMb: 15,
				enpId: "enp_123",
				clientId: "client_123",
				files: [
					{
						fileObjectId: "file_new",
						documentKey: "doc_1",
						displayName: "Affidavit-of-Loss.pdf",
						sizeBytes: 2200,
						feePhp: 60,
						signingLocked: false,
						versions: [
							{
								fileObjectId: "file_new",
								displayName: "Affidavit-of-Loss.pdf",
							},
						],
					},
				],
			}

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByText("Affidavit-of-Loss.pdf")).toBeVisible()
			expect(screen.queryByRole("button", { name: "Upload" })).not.toBeInTheDocument()
			expect(screen.getByRole("button", { name: "Replace Affidavit-of-Loss.pdf" })).toBeEnabled()
			expect(screen.getByRole("button", { name: "View" })).toBeVisible()
			expect(screen.queryByText("Preview document")).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: /Preview document/ })).not.toBeInTheDocument()
		})

		it("opens the schedule editor inline from the summary card", async () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const summary = screen.getByRole("region", { name: "Appointment summary" })
			const reschedule = within(summary).getByRole("button", { name: /Reschedule/ })
			expect(reschedule).toHaveAttribute("aria-expanded", "false")
			await userEvent.click(reschedule)
			expect(reschedule).toHaveAttribute("aria-expanded", "true")
			expect(within(summary).getByTestId("enp-mobile-reschedule")).toBeInTheDocument()
			expect(screen.getAllByRole("button", { name: /Reschedule/ })).toHaveLength(1)
		})
	})

	describe("ENP confirmed IEN mobile layout", () => {
		const confirmedIen: Appointment = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			sessionMode: "in_person",
			isVirtual: false,
			kind: "standard",
			canStart: false,
			canRejoin: false,
			clientPhone: "+639967867867",
			title: "1 Affidavit of Loss",
			documentsCount: 1,
		}
		const unsavedEdst = {
			fileObjectId: "file_1",
			displayName: "Affidavit-of-Loss.pdf",
			documentType: "Affidavit of Loss",
			edstCount: 1,
			amountPhp: 30,
			atcCode: "DS114",
			transactionNo: null,
			paidAt: null,
			entryNumber: "70-058-12-2026",
			entryNumberLocked: true,
			stamps: [],
		}
		const savedEdst = {
			...unsavedEdst,
			transactionNo: "25-0000184-0000417",
			paidAt: "2026-12-05T08:23:00.000Z",
		}
		const linkedIenReview = {
			id: "review_123",
			clientName: "Maya Cruz",
			status: "approved",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_123",
			quoteAppointmentId: "apt_123",
			activeQuicksignProjectId: "qs_123",
			childAppointmentIds: [],
			notarizationComplete: false,
			uploadLimitMb: 15,
			enpId: "enp_123",
			clientId: "client_123",
			ctc: false,
			files: [
				{
					fileObjectId: "file_new",
					documentKey: "doc_1",
					displayName: "Affidavit-of-Loss.pdf",
					sizeBytes: 2200,
					feePhp: 60,
					mimeType: "application/pdf",
					signingLocked: false,
					versions: [
						{
							fileObjectId: "file_new",
							displayName: "Affidavit-of-Loss.pdf",
						},
					],
				},
			],
		}

		beforeEach(() => {
			viewport.mobile = true
			profileData = { id: "enp_123", identityStatus: "verified" }
			appointmentData = confirmedIen
			edstDocs.current = [unsavedEdst]
			linkedReview.current = linkedIenReview
		})

		it("renders the confirmed mobile layout without the title, info table, Upload, or Preview document", () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const page = screen.getByTestId("enp-confirmed-appointment-mobile")
			expect(within(page).getByRole("heading", { name: "1 Affidavit of Loss" })).toHaveClass(
				"sr-only"
			)
			expect(screen.queryByText("Notarization mode")).not.toBeInTheDocument()
			const summary = within(page).getByRole("region", { name: "Appointment summary" })
			expect(within(summary).queryByText(/^Documents$/)).not.toBeInTheDocument()
			expect(within(summary).getByText("Confirmed")).toBeVisible()
			expect(within(summary).getByText("IEN · Acknowledgment")).toBeVisible()
			expect(within(summary).getByText("In-Person")).toBeVisible()
			expect(within(summary).getByText("Maya Cruz")).toBeVisible()
			expect(within(summary).getByText("Client · +639967867867")).toBeVisible()
			expect(
				screen.getByRole("button", { name: /BIR eDST receipt details, needs details/ })
			).toBeVisible()
			expect(screen.getByRole("status")).toHaveTextContent(
				"Save eDST details — the IEN session unlocks after that."
			)
			expect(screen.queryByTestId("edst-details-card")).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: "Upload" })).not.toBeInTheDocument()
			expect(screen.queryByText("Preview document")).not.toBeInTheDocument()
			expect(screen.getByRole("region", { name: "Documents" })).toBeInTheDocument()
			expect(screen.getByTestId("enp-qchat-fab")).toBeVisible()
			const footer = screen.getByTestId("enp-confirmed-footer")
			expect(within(footer).getByRole("button", { name: "Cancel" })).toBeVisible()
			expect(within(footer).getByRole("button", { name: /Open IEN session/ })).toBeDisabled()
			expect(
				screen.queryByText(/Save the eDST details below to enable the session/)
			).not.toBeInTheDocument()
		})

		it("opens the eDST sheet from the checklist row", async () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			await userEvent.click(
				screen.getByRole("button", { name: /BIR eDST receipt details, needs details/ })
			)

			expect(screen.getByTestId("enp-confirmed-edst-sheet")).toBeVisible()
			expect(screen.getByLabelText("BIR payment date & time (PHT)")).toHaveAttribute(
				"type",
				"datetime-local"
			)
		})

		it("hides the QChat FAB while the Documents sheet is expanded, and keeps Replace and View", async () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByTestId("enp-qchat-fab")).toBeVisible()
			await userEvent.click(screen.getByRole("button", { name: /Documents/ }))
			expect(screen.queryByTestId("enp-qchat-fab")).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: "Upload" })).not.toBeInTheDocument()
			expect(screen.queryByText("Preview document")).not.toBeInTheDocument()
			expect(screen.getByRole("button", { name: "Replace Affidavit-of-Loss.pdf" })).toBeEnabled()
			expect(screen.getByRole("button", { name: "View Affidavit-of-Loss.pdf" })).toBeVisible()
		})

		it("enables Open IEN session once eDST details are saved", () => {
			edstDocs.current = [savedEdst]

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(
				within(screen.getByTestId("enp-confirmed-footer")).getByRole("button", {
					name: "Open IEN session",
				})
			).toBeEnabled()
		})

		it("hides Reschedule when the IEN session would hide it", () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const summary = within(screen.getByTestId("enp-confirmed-appointment-mobile")).getByRole(
				"region",
				{ name: "Appointment summary" }
			)
			expect(within(summary).queryByRole("button", { name: "Reschedule" })).not.toBeInTheDocument()
		})

		it("shows Reschedule when the IEN session would show it, and opens the same dialog", async () => {
			appointmentData = {
				...confirmedIen,
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: confirmedIen.scheduledAt },
					{ role: "principal", scheduledAt: confirmedIen.scheduledAt },
				],
				sessionSignerSlotSigned: [false, false],
			}

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const summary = within(screen.getByTestId("enp-confirmed-appointment-mobile")).getByRole(
				"region",
				{ name: "Appointment summary" }
			)
			const reschedule = within(summary).getByRole("button", { name: "Reschedule" })
			expect(reschedule).toBeVisible()
			expect(reschedule).toHaveClass("px-0")
			expect(
				screen.queryByRole("heading", { name: "Reschedule IEN signers" })
			).not.toBeInTheDocument()

			await userEvent.click(reschedule)
			expect(screen.getByRole("heading", { name: "Reschedule IEN signers" })).toBeVisible()
		})

		it("hides Reschedule when every IEN signer slot is already signed", () => {
			appointmentData = {
				...confirmedIen,
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: confirmedIen.scheduledAt },
					{ role: "principal", scheduledAt: confirmedIen.scheduledAt },
				],
				sessionSignerSlotSigned: [true, true],
			}

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const summary = within(screen.getByTestId("enp-confirmed-appointment-mobile")).getByRole(
				"region",
				{ name: "Appointment summary" }
			)
			expect(within(summary).queryByRole("button", { name: "Reschedule" })).not.toBeInTheDocument()
		})

		it("keeps the desktop confirmed IEN page on the previous layout", () => {
			viewport.mobile = false

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByTestId("enp-confirmed-appointment-mobile")).not.toBeInTheDocument()
			expect(screen.queryByTestId("enp-confirmed-footer")).not.toBeInTheDocument()
			expect(screen.getByRole("heading", { name: "1 Affidavit of Loss" })).not.toHaveClass(
				"sr-only"
			)
			expect(screen.getByTestId("enp-desktop-layout")).toBeInTheDocument()
			expect(screen.getByTestId("edst-details-card")).toHaveAttribute(
				"data-always-expanded",
				"true"
			)
			expect(
				screen.queryByRole("button", { name: /BIR eDST receipt details, needs details/ })
			).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: "Reschedule" })).not.toBeInTheDocument()
		})
	})

	describe("client confirmed IEN mobile layout", () => {
		const scheduledAt = new Date(Date.now() + 2 * 60 * 60_000)
		scheduledAt.setSeconds(0, 0)
		const confirmedIen: Appointment = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			sessionMode: "in_person",
			isVirtual: false,
			kind: "standard",
			scheduledAt: scheduledAt.toISOString(),
			canStart: false,
			canRejoin: false,
			clientPhone: "+639967867867",
			title: "1 Affidavit of Loss",
			documentsCount: 1,
		}
		const linkedClientReview = {
			id: "review_123",
			clientName: "Maya Cruz",
			status: "approved",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_123",
			quoteAppointmentId: "apt_123",
			childAppointmentIds: [],
			notarizationComplete: false,
			uploadLimitMb: 15,
			enpId: "enp_123",
			clientId: "client_123",
			ctc: false,
			files: [
				{
					fileObjectId: "file_new",
					documentKey: "doc_1",
					displayName: "Affidavit-of-Loss.pdf",
					sizeBytes: 2200,
					feePhp: 60,
					mimeType: "application/pdf",
					signingLocked: false,
					versions: [{ fileObjectId: "file_new", displayName: "Affidavit-of-Loss.pdf" }],
				},
			],
		}
		const unlockLabel = `Unlocks at ${format(new Date(scheduledAt.getTime() - 15 * 60_000), "h:mm a")}`

		beforeEach(() => {
			viewport.mobile = true
			profileData = { id: "client_123", identityStatus: "verified" }
			appointmentData = confirmedIen
			linkedReview.current = linkedClientReview
		})

		it("renders the client layout with the notary, no eDST, and a locked Join session", () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const page = screen.getByTestId("client-confirmed-appointment-mobile")
			expect(within(page).getByRole("heading", { name: "1 Affidavit of Loss" })).not.toHaveClass(
				"sr-only"
			)
			const summary = within(page).getByRole("region", { name: "Appointment summary" })
			expect(within(summary).getByText("Confirmed")).toBeVisible()
			expect(within(summary).getByText("IEN · Acknowledgment")).toBeVisible()
			expect(within(summary).getByText("In-Person")).toBeVisible()
			expect(within(summary).getByText("Atty. Reyes")).toBeVisible()
			expect(within(summary).getByText("Notary")).toBeVisible()
			expect(within(summary).queryByText("Maya Cruz")).not.toBeInTheDocument()
			expect(within(summary).getByText(/^Confirmed on /)).toBeVisible()
			expect(screen.getByRole("status")).toHaveTextContent(
				"Join session — You're booked. Join the session here when the scheduled window opens."
			)
			expect(screen.queryByText(/eDST/)).not.toBeInTheDocument()
			expect(screen.queryByText("Notarization mode")).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: "Upload" })).not.toBeInTheDocument()
			expect(screen.getByRole("region", { name: "Documents" })).toBeInTheDocument()
			expect(screen.getByTestId("client-qchat-fab")).toBeVisible()

			const footer = screen.getByTestId("client-confirmed-footer")
			expect(within(footer).getByRole("button", { name: "Cancel" })).toBeVisible()
			const join = within(footer).getByRole("button", { name: "Join session" })
			expect(join).toBeDisabled()
			expect(join).toHaveAttribute("title", unlockLabel)
			expect(within(footer).getByText(unlockLabel)).toBeVisible()
		})

		it("unlocks Join session once the session window opens", () => {
			appointmentData = { ...confirmedIen, canStart: true }

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const footer = screen.getByTestId("client-confirmed-footer")
			expect(within(footer).getByRole("link", { name: "Join session" })).toHaveAttribute(
				"href",
				"/appointments/apt_123/ien-sign?role=principal"
			)
			expect(within(footer).queryByText(/^Unlocks at/)).not.toBeInTheDocument()
			expect(screen.getByRole("status")).toHaveTextContent("Your session window is open.")
		})

		it("keeps Join session locked until the client verifies identity", () => {
			appointmentData = { ...confirmedIen, canStart: true }
			profileData = { id: "client_123", identityStatus: "pending" }

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const footer = screen.getByTestId("client-confirmed-footer")
			expect(within(footer).getByRole("button", { name: "Join session" })).toBeDisabled()
			expect(within(footer).getByText("Verify identity on Profile to join")).toBeVisible()
		})

		it("shows Reschedule under the schedule and opens the client reschedule dialog", async () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const summary = within(screen.getByTestId("client-confirmed-appointment-mobile")).getByRole(
				"region",
				{ name: "Appointment summary" }
			)
			const reschedule = within(summary).getByRole("button", { name: "Reschedule" })
			expect(reschedule).toHaveClass("px-0")
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

			await userEvent.click(reschedule)
			expect(screen.getByRole("heading", { name: "Reschedule" })).toBeVisible()
		})

		it("keeps Replace and View in the Documents sheet and hides the FAB while it is open", async () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			await userEvent.click(screen.getByRole("button", { name: /Documents/ }))
			expect(screen.queryByTestId("client-qchat-fab")).not.toBeInTheDocument()
			expect(screen.getByRole("button", { name: "Replace Affidavit-of-Loss.pdf" })).toBeEnabled()
			expect(screen.getByRole("button", { name: "View Affidavit-of-Loss.pdf" })).toBeVisible()
			expect(screen.queryByRole("button", { name: "Upload" })).not.toBeInTheDocument()
		})

		it("opens QChat with the notary from the FAB", async () => {
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			await userEvent.click(screen.getByTestId("client-qchat-fab"))
			expect(screen.getByRole("dialog")).toHaveTextContent("QChat sheet")
		})

		it("keeps the desktop client page unchanged", () => {
			viewport.mobile = false

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByTestId("client-confirmed-appointment-mobile")).not.toBeInTheDocument()
			expect(screen.queryByTestId("client-confirmed-footer")).not.toBeInTheDocument()
			expect(screen.getByRole("status")).toHaveTextContent(
				"You're booked. Join the session from this page when the scheduled window opens."
			)
			expect(screen.getByRole("button", { name: "Reschedule" })).toBeVisible()
			expect(screen.getByRole("button", { name: "Cancel appointment" })).toBeVisible()
		})

		it.each([
			["the assigned ENP", { profile: { id: "enp_123", identityStatus: "verified" } }],
			["a remote booking", { appointment: { sessionMode: "remote" as const, isVirtual: true } }],
			["a consultation", { appointment: { appointmentPurpose: "consultation" as const } }],
			["a pending booking", { appointment: { status: "pending" as const } }],
		])("keeps the previous layout for %s", (_label, overrides) => {
			if ("profile" in overrides && overrides.profile) profileData = overrides.profile
			if ("appointment" in overrides && overrides.appointment) {
				appointmentData = { ...confirmedIen, ...overrides.appointment }
			}

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByTestId("client-confirmed-appointment-mobile")).not.toBeInTheDocument()
			expect(screen.queryByTestId("client-confirmed-footer")).not.toBeInTheDocument()
		})

		it("hides Join session when the uploader ticked \"I'm not a signer\" on every document", () => {
			appointmentData = { ...confirmedIen, canStart: true }
			linkedReview.current = {
				...linkedClientReview,
				files: linkedClientReview.files.map(file => ({
					...file,
					clientSigningDetails: {
						parties: [{ partyIndex: 0, name: "Maya Cruz", requesterOnly: true }],
					},
				})),
			}

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByTestId("client-confirmed-appointment-mobile")).toBeInTheDocument()
			expect(screen.queryByRole("link", { name: "Join session" })).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: "Join session" })).not.toBeInTheDocument()
			expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible()
		})
	})

	it("shows the client's mobile number under their name", () => {
		appointmentData = { ...appointmentFixture, clientPhone: "+639171234567" }

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText("Maya Cruz")).toBeVisible()
		expect(screen.getByText("+639171234567")).toBeVisible()
	})

	it("renders a focused appointment page with the current quote action", async () => {
		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("heading", { name: "Document notarization" })).toBeVisible()
		expect(screen.getByText("Quote sent")).toBeVisible()
		expect(screen.getByText("Atty. Reyes")).toBeVisible()
		expect(screen.getByText("2 documents")).toBeVisible()

		await userEvent.click(screen.getByRole("button", { name: "Review quote" }))

		expect(screen.getByRole("dialog", { name: "Review notary quote" })).toBeVisible()
	})

	it("keeps Send payment notice in the ENP action row when no deadline is set", () => {
		appointmentData = { ...appointmentFixture, quoteExpiresAt: null }
		profileData = { id: "enp_123", identityStatus: "verified" }

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		const sendNotice = screen.getByRole("button", { name: "Send payment notice" })
		const cancel = screen.getByRole("button", { name: "Cancel" })
		expect(sendNotice).toBeVisible()
		expect(cancel).toBeVisible()
		expect(sendNotice.closest("div.flex.flex-wrap.items-center.gap-2")).toContainElement(cancel)
		expect(
			screen.queryByText("No payment deadline yet. The quote stays open.")
		).not.toBeInTheDocument()
		expect(screen.queryByText("Time left to pay")).not.toBeInTheDocument()
	})

	it("shows hybrid signer setup instead of guest invites once a hybrid quote is paid", () => {
		appointmentData = {
			...appointmentFixture,
			sessionMode: "hybrid",
			clientAppearanceMode: "remote",
			status: "confirmed",
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
		}
		profileData = { id: "enp_123", identityStatus: "verified" }

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByTestId("hybrid-signer-setup")).toBeInTheDocument()
		expect(screen.queryByTestId("guest-invite-actions")).not.toBeInTheDocument()
	})

	it("shows a waiting state until the schedule window opens for the client", () => {
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: false,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText("Start opens at the scheduled meeting time")).toBeVisible()
		expect(screen.queryByRole("link", { name: "Open lobby" })).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Join REN" })).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Start REN" })).not.toBeInTheDocument()
	})

	it("shows start meeting for the client when the schedule window is open", () => {
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: true,
			scheduledAt: new Date().toISOString(),
			durationMinutes: 60,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
	})

	it("labels the start action Start consultation for consultations", () => {
		appointmentData = {
			...appointmentFixture,
			appointmentPurpose: "consultation",
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: true,
			scheduledAt: new Date().toISOString(),
			durationMinutes: 30,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("link", { name: "Start consultation" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByRole("link", { name: "Start REN" })).not.toBeInTheDocument()
	})

	it("labels the join action Join consultation for consultations in session", () => {
		appointmentData = {
			...appointmentFixture,
			appointmentPurpose: "consultation",
			status: "in_session",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: true,
			canStart: true,
			scheduledAt: new Date().toISOString(),
			durationMinutes: 30,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("link", { name: "Join consultation" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByRole("link", { name: "Join REN" })).not.toBeInTheDocument()
	})

	it("shows start meeting for the ENP on a paid confirmed appointment", () => {
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: true,
			scheduledAt: new Date().toISOString(),
			durationMinutes: 60,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.getByTestId("guest-invite-actions")).toBeVisible()
		expect(screen.getByRole("button", { name: "Invite Witness / Principal" })).toBeVisible()
		expect(screen.getByRole("link", { name: "Back to appointments" })).toBeVisible()
		const cancelButton = screen.getByRole("button", { name: "Cancel" })
		const startMeetingLink = screen.getByRole("link", { name: "Start REN" })
		const actions = startMeetingLink.parentElement
		expect(cancelButton).toBeVisible()
		expect(actions).not.toBeNull()
		expect(Array.from(actions!.children).indexOf(cancelButton)).toBeLessThan(
			Array.from(actions!.children).indexOf(startMeetingLink)
		)
		expect(screen.queryByText("Start opens at the scheduled meeting time")).not.toBeInTheDocument()
		expect(screen.queryByText("Waiting for ENP to start")).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Back to appointment list" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Cancel appointment" })).not.toBeInTheDocument()
	})

	it("does not disable Start REN for the client when eDST receipts are incomplete", () => {
		edstGate.appointment = true
		edstGate.lastEdstEnabled = undefined
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: true,
			scheduledAt: new Date().toISOString(),
			durationMinutes: 60,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(edstGate.lastEdstEnabled).toBe(false)
		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByRole("button", { name: "Start REN" })).not.toBeInTheDocument()
		expect(screen.queryByText(EDST_SESSION_START_BLOCKED_TITLE)).not.toBeInTheDocument()
	})

	it("keeps Start REN disabled until saved eDST details when stamps were added", () => {
		edstGate.appointment = true
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: true,
			scheduledAt: new Date().toISOString(),
			durationMinutes: 60,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("button", { name: "Start REN" })).toBeDisabled()
		expect(screen.queryByRole("link", { name: "Start REN" })).not.toBeInTheDocument()
	})

	it("disables start meeting before the schedule window", () => {
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: false,
			scheduledAt: "2099-01-01T10:00:00.000Z",
			durationMinutes: 60,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("button", { name: "Start REN" })).toBeDisabled()
		expect(screen.getByRole("link", { name: "Prepare lobby" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
	})

	it("shows split signer schedules and start actions on the details page", () => {
		const clientAt = "2026-09-10T08:00:00.000Z"
		const witnessAt = "2026-09-12T08:00:00.000Z"
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-09-08T08:00:00.000Z",
			bookingPaymentMethod: "online",
			canStart: false,
			canRejoin: false,
			scheduledAt: clientAt,
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: clientAt },
				{ role: "principal", scheduledAt: clientAt },
				{ role: "witness", scheduledAt: witnessAt },
			],
			childAppointmentIds: ["apt_child_1", "apt_child_2"],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.queryByRole("link", { name: "Start REN" })).not.toBeInTheDocument()
		expect(screen.getByTestId("ren-signer-schedule-editor")).toBeVisible()
		expect(screen.getByText("Signer schedules")).toBeVisible()
		expect(screen.getByText(/Separate signer meetings/i)).toBeVisible()
		expect(screen.getByRole("button", { name: "Update schedules" })).toBeDisabled()
		expect(screen.getByTestId("split-ren-actions")).toBeVisible()
		expect(screen.getByTestId("guest-invite-actions")).toBeVisible()
		expect(screen.getByRole("button", { name: "Invite for apt_child_1" })).toBeVisible()
		expect(screen.getByRole("link", { name: "Start Client meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_child_1/lobby"
		)
	})

	it("shows one Start meeting when split children share the same schedule, keeps schedule editors", () => {
		const sharedAt = "2026-09-10T08:00:00.000Z"
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-09-08T08:00:00.000Z",
			bookingPaymentMethod: "online",
			canStart: true,
			canRejoin: false,
			scheduledAt: sharedAt,
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: sharedAt },
				{ role: "principal", scheduledAt: sharedAt },
				{ role: "witness", scheduledAt: sharedAt },
			],
			childAppointmentIds: ["apt_child_1", "apt_child_2"],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.queryByText(/Separate signer meetings/i)).not.toBeInTheDocument()
		expect(screen.queryByTestId("split-ren-actions")).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.getByTestId("ren-signer-schedule-editor")).toBeVisible()
		expect(screen.getAllByLabelText("Schedule")).toHaveLength(2)
	})

	it("hides schedule editing for the client on split REN appointments", () => {
		const clientAt = "2026-09-10T08:00:00.000Z"
		const witnessAt = "2026-09-12T08:00:00.000Z"
		profileData = {
			id: "client_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-09-08T08:00:00.000Z",
			bookingPaymentMethod: "online",
			canStart: false,
			canRejoin: false,
			scheduledAt: clientAt,
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: clientAt },
				{ role: "principal", scheduledAt: clientAt },
				{ role: "witness", scheduledAt: witnessAt },
			],
			childAppointmentIds: ["apt_child_1", "apt_child_2"],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.queryByTestId("ren-signer-schedule-editor")).not.toBeInTheDocument()
		expect(screen.getByText("Signer schedules")).toBeVisible()
		expect(screen.queryByRole("button", { name: "Update schedules" })).not.toBeInTheDocument()
	})

	it("shows join meeting only after the session starts", () => {
		appointmentData = {
			...appointmentFixture,
			status: "in_session",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: true,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("link", { name: "Join REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByRole("link", { name: "Open lobby" })).not.toBeInTheDocument()
	})

	it("shows the ENP signing and sealing wait only after every live IEN document is client-complete", () => {
		appointmentData = {
			...appointmentFixture,
			status: "in_session",
			sessionMode: "in_person",
			kind: "quicksign",
			canRejoin: true,
		}
		ienSigningTurn.attachments = [
			{
				id: "attachment-1",
				fileObjectId: "document-1",
				mimeType: "application/pdf",
				linkedAt: "2026-11-20T00:00:00.000Z",
				quicksignProjectId: "project-1",
				signingProvider: "qsign",
				signingMode: "live",
			},
			{
				id: "attachment-2",
				fileObjectId: "document-2",
				mimeType: "application/pdf",
				linkedAt: "2026-11-20T00:00:00.000Z",
				quicksignProjectId: "project-2",
				signingProvider: "qsign",
				signingMode: "live",
			},
		]
		ienSigningTurn.signerStatuses = [
			{
				signers: [
					{ userId: "client_123", role: "principal", status: "signed" },
					{ userId: "enp_123", role: "notary", status: "current" },
				],
			},
			{
				signers: [
					{ userId: "client_123", role: "principal", status: "signed" },
					{ userId: "enp_123", role: "notary", status: "waiting" },
				],
			},
		]

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(
			screen.getAllByText("You have signed. Your ENP is next to sign and seal the document.")
		).toHaveLength(2)
		expect(screen.getByText("Waiting")).toBeVisible()
		expect(screen.queryByRole("button", { name: "Join session" })).not.toBeInTheDocument()
	})

	it("warns that rescheduling a single live meeting ends it and banks leftover time", async () => {
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "in_session",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: true,
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: "2026-08-11T10:00:00.000Z" },
				{ role: "principal", scheduledAt: "2026-08-11T10:00:00.000Z" },
			],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)
		// The ENP schedule editor opens inline from the summary card's Reschedule.
		await userEvent.click(
			within(screen.getByRole("region", { name: "Appointment summary" })).getByRole("button", {
				name: /Reschedule/,
			})
		)

		expect(screen.getByTestId("ren-signer-schedule-editor")).toBeVisible()
		expect(screen.getByTestId("ren-schedule-live-fee-notice")).toBeVisible()
		expect(screen.getByText(/transfers remaining meeting time/i)).toBeVisible()
	})

	it("does not show reassignment decisions to the assigned ENP", () => {
		profileData = {
			id: "enp_456",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "cancelled",
			cancelledBy: "enp",
			declineReason: "Personal emergency",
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
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.queryByText("Lawyer Change Requested")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Accept Change" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Deny Change" })).not.toBeInTheDocument()
	})

	it("does not load eDST session-start gates for a cancelled REN appointment", () => {
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "cancelled",
			cancelledBy: "client",
			declineReason: "Conflict of Time / Schedule",
			sessionMode: "remote",
			quoteSentAt: null,
			confirmedAt: "2026-11-09T04:00:00.000Z",
			bookingPaymentMethod: "online",
		}
		edstGate.lastEdstEnabled = undefined

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getAllByText("Appointment cancelled").length).toBeGreaterThan(0)
		expect(edstGate.lastEdstEnabled).toBe(false)
	})

	it("shows reassignment decisions to the principal", () => {
		appointmentData = {
			...appointmentFixture,
			status: "cancelled",
			cancelledBy: "enp",
			declineReason: "Personal emergency",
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
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText("Lawyer Change Requested")).toBeVisible()
		expect(screen.getByRole("button", { name: "Accept Change" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Deny Change" })).toBeVisible()
	})

	it("keeps shared document versions on a confirmed REN receipt before the session starts", () => {
		profileData = { id: "enp_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			confirmedAt: "2026-08-10T11:00:00.000Z",
			documentsCount: 1,
			canStart: true,
		}
		linkedReview.current = {
			id: "review_123",
			clientName: "Maya Cruz",
			status: "approved",
			approvedAppointmentId: "apt_123",
			quoteAppointmentId: "apt_123",
			childAppointmentIds: [],
			notarizationComplete: false,
			uploadLimitMb: 15,
			enpId: "enp_123",
			clientId: "client_123",
			files: [
				{
					fileObjectId: "file_new",
					documentKey: "doc_1",
					displayName: "A-DEED OF ABSOLUTE SALE.pdf",
					sizeBytes: 1200,
					feePhp: 500,
					signingLocked: false,
					versions: [
						{
							fileObjectId: "file_old",
							displayName: "A-DEED OF ABSOLUTE SALE v1.pdf",
						},
						{
							fileObjectId: "file_new",
							displayName: "A-DEED OF ABSOLUTE SALE.pdf",
						},
					],
				},
			],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText("A-DEED OF ABSOLUTE SALE.pdf")).toBeVisible()
		expect(screen.getByText("A-DEED OF ABSOLUTE SALE v1.pdf")).toBeVisible()
		expect(screen.getByText(/upload new versions/i)).toBeVisible()
		expect(screen.getByText(/Latest version/)).toBeVisible()
		expect(screen.queryByRole("button", { name: "Upload" })).not.toBeInTheDocument()
		expect(
			screen.getByRole("button", { name: "Replace A-DEED OF ABSOLUTE SALE.pdf" })
		).toBeEnabled()
		expect(
			screen.queryByRole("button", { name: "Replace A-DEED OF ABSOLUTE SALE v1.pdf" })
		).not.toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "View" }).length).toBeGreaterThan(0)
		expect(screen.queryByText("Preview document")).not.toBeInTheDocument()
	})

	it("closes shared document versions once REN has started", () => {
		profileData = { id: "enp_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			status: "in_session",
			confirmedAt: "2026-08-10T11:00:00.000Z",
			documentsCount: 1,
			canRejoin: true,
		}
		linkedReview.current = {
			id: "review_123",
			status: "approved",
			approvedAppointmentId: "apt_123",
			notarizationComplete: false,
			files: [
				{
					fileObjectId: "file_new",
					documentKey: "doc_1",
					displayName: "A-DEED OF ABSOLUTE SALE.pdf",
					sizeBytes: 1200,
					signingLocked: false,
					versions: [
						{
							fileObjectId: "file_old",
							displayName: "A-DEED OF ABSOLUTE SALE v1.pdf",
						},
						{
							fileObjectId: "file_new",
							displayName: "A-DEED OF ABSOLUTE SALE.pdf",
						},
					],
				},
			],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.queryByText("A-DEED OF ABSOLUTE SALE.pdf")).not.toBeInTheDocument()
		expect(screen.queryByText("A-DEED OF ABSOLUTE SALE v1.pdf")).not.toBeInTheDocument()
		expect(screen.queryByText(/upload new versions/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Upload" })).not.toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Replace A-DEED OF ABSOLUTE SALE.pdf" })
		).not.toBeInTheDocument()
		expect(screen.getByText("1 document")).toBeVisible()
		expect(screen.queryByText(/attached to this appointment/i)).not.toBeInTheDocument()
	})

	it("shows consultation duration on appointment details", () => {
		appointmentData = {
			...appointmentFixture,
			title: "Consultation",
			appointmentPurpose: "consultation",
			status: "confirmed",
			durationMinutes: 60,
			documentsCount: 0,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText("Duration")).toBeVisible()
		expect(screen.getByText("1 hour")).toBeVisible()
	})

	it("shows Qredits consumed to the ENP once the notarization has ended", () => {
		profileData = { id: "enp_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			status: "ended",
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByTestId("session-qredits-consumed")).toBeInTheDocument()
	})

	it("hides Qredits consumed from the client and before the session ends", () => {
		appointmentData = {
			...appointmentFixture,
			status: "ended",
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
		}
		const { unmount } = render(<AppointmentDetailPageContent appointmentId="apt_123" />)
		expect(screen.queryByTestId("session-qredits-consumed")).not.toBeInTheDocument()
		unmount()

		profileData = { id: "enp_123", identityStatus: "verified" }
		appointmentData = { ...appointmentFixture, status: "confirmed" }
		render(<AppointmentDetailPageContent appointmentId="apt_123" />)
		expect(screen.queryByTestId("session-qredits-consumed")).not.toBeInTheDocument()
	})

	it("shows 30 minutes for shorter consultation appointments", () => {
		appointmentData = {
			...appointmentFixture,
			title: "Consultation",
			appointmentPurpose: "consultation",
			status: "confirmed",
			durationMinutes: 30,
			documentsCount: 0,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText("Duration")).toBeVisible()
		expect(screen.getByText("30 minutes")).toBeVisible()
	})

	it("tells a hybrid client their session link is in QChat and opens the chat (SE-6)", () => {
		profileData = { id: "client_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			sessionMode: "hybrid",
			hybridClientLinkSentAt: "2026-11-02T01:00:00.000Z",
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText(/Your session link is in QChat/)).toBeVisible()
		fireEvent.click(screen.getByRole("button", { name: "Open QChat" }))
		expect(screen.getByRole("dialog", { name: "" })).toHaveTextContent("QChat sheet")
	})

	it("keeps the plain join guidance while no hybrid link was sent (SE-6)", () => {
		profileData = { id: "client_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			sessionMode: "hybrid",
			hybridClientLinkSentAt: null,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.queryByText(/Your session link is in QChat/)).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Open QChat" })).not.toBeInTheDocument()
	})

	it("switches from Quote sent to eDST + Open IEN when the linked review is approved, even if the appointment query is still quote_sent", () => {
		profileData = { id: "enp_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			status: "quote_sent",
			kind: "standard",
			sessionMode: "in_person",
			isVirtual: false,
			documentsCount: 0,
		}
		linkedReview.current = {
			id: "review_123",
			status: "quote_sent",
			quoteAppointmentId: "apt_123",
			approvedPath: null,
			approvedAppointmentId: null,
			activeQuicksignProjectId: null,
			notarizationComplete: false,
			files: [{ fileObjectId: "file_1", displayName: "Affidavit.pdf" }],
		}

		const { rerender } = render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText("Quote sent")).toBeVisible()
		expect(screen.getByText(/Waiting for the client to review and pay your quote/i)).toBeVisible()
		expect(screen.getByRole("button", { name: "Review quote" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Send payment notice" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Open IEN session" })).not.toBeInTheDocument()
		expect(screen.queryByTestId("edst-details-card")).not.toBeInTheDocument()

		// Payment updates the review first (that query already polls). Appointment cache lags.
		linkedReview.current = {
			id: "review_123",
			status: "approved",
			quoteAppointmentId: "apt_123",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_123",
			activeQuicksignProjectId: "project-1",
			notarizationComplete: false,
			files: [{ fileObjectId: "file_1", displayName: "Affidavit.pdf" }],
		}
		rerender(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(
			screen.queryByText(/Waiting for the client to review and pay your quote/i)
		).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Review quote" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Send payment notice" })).not.toBeInTheDocument()
		expect(screen.getByTestId("edst-details-card")).toBeVisible()
		expect(
			screen.getAllByRole("button", { name: "Open IEN session" }).length
		).toBeGreaterThanOrEqual(1)
		expect(screen.getByText("Confirmed")).toBeVisible()
	})

	it("shows Open IEN session on a confirmed in-person IEN appointment after eDST is saved", async () => {
		profileData = { id: "enp_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			title: "Affidavit of Loss Jaela",
			status: "confirmed",
			// Real document-review IEN quote shells stay kind "standard".
			kind: "standard",
			sessionMode: "in_person",
			isVirtual: false,
			confirmedAt: "2026-12-01T05:11:00.000Z",
			scheduledAt: "2026-12-01T05:11:00.000Z",
			documentsCount: 0,
			canStart: false,
			detailsReviewedAt: "2026-12-01T05:20:00.000Z",
		}
		linkedReview.current = {
			id: "review_123",
			status: "approved",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_123",
			quoteAppointmentId: "apt_123",
			activeQuicksignProjectId: "project-1",
			notarizationComplete: false,
			files: [
				{
					fileObjectId: "file_loss",
					documentKey: "doc_1",
					displayName: "Affidavit of Loss.pdf",
					sizeBytes: 1200,
					signingLocked: false,
					versions: [],
				},
			],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(edstGate.lastDetailsEnabled).toBe(true)
		expect(screen.getAllByText(/Open IEN session/).length).toBeGreaterThanOrEqual(2)
		expect(screen.getByText(/Details are reviewed/i)).toBeVisible()
		expect(screen.queryByText(/Available once the scheduled window opens/i)).not.toBeInTheDocument()
		const openIenButtons = screen.getAllByRole("button", { name: "Open IEN session" })
		expect(openIenButtons.every(button => !button.hasAttribute("disabled"))).toBe(true)
		expect(screen.getByText("1 document")).toBeVisible()

		await userEvent.click(openIenButtons[0]!)
		await vi.waitFor(
			() => {
				expect(prepareReviewQuicksignSession).toHaveBeenCalledWith(
					expect.objectContaining({ id: "review_123", activeQuicksignProjectId: "project-1" })
				)
				expect(routerPush).toHaveBeenCalledWith("/ien-session")
			},
			{ timeout: 3000 }
		)
	})

	it("offers Open IEN session on a paid in-person shell even when the schedule is still minutes away", async () => {
		profileData = { id: "enp_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			title: "Affidavit of Loss Sample",
			status: "confirmed",
			kind: "standard",
			sessionMode: "in_person",
			isVirtual: false,
			confirmedAt: "2026-12-01T13:45:00.000Z",
			// Schedule is 5 minutes out and canStart is still false — IEN must not wait on the REN window.
			scheduledAt: "2026-12-01T13:50:00.000Z",
			documentsCount: 0,
			canStart: false,
			detailsReviewedAt: "2026-12-01T13:46:00.000Z",
		}
		linkedReview.current = {
			id: "review_shell",
			status: "approved",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_123",
			quoteAppointmentId: "apt_123",
			activeQuicksignProjectId: "project-shell",
			notarizationComplete: false,
			files: [
				{
					fileObjectId: "file_sample",
					documentKey: "doc_1",
					displayName: "affidavit_of_loss_sample.pdf",
					sizeBytes: 1200,
					signingLocked: false,
					versions: [],
				},
			],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getAllByText(/Open IEN session/).length).toBeGreaterThanOrEqual(2)
		expect(screen.queryByText(/Available once the scheduled window opens/i)).not.toBeInTheDocument()
		const openIenButtons = screen.getAllByRole("button", { name: "Open IEN session" })
		expect(openIenButtons.length).toBeGreaterThanOrEqual(1)
		expect(openIenButtons.every(button => !button.hasAttribute("disabled"))).toBe(true)
	})

	it("keeps Open IEN session disabled on a confirmed in-person IEN appointment until eDST is saved", () => {
		profileData = { id: "enp_123", identityStatus: "verified" }
		edstGate.appointment = true
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			kind: "standard",
			sessionMode: "in_person",
			isVirtual: false,
			confirmedAt: "2026-12-01T05:11:00.000Z",
			documentsCount: 0,
			canStart: false,
		}
		linkedReview.current = {
			id: "review_123",
			status: "approved",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_123",
			activeQuicksignProjectId: "project-1",
			notarizationComplete: false,
			files: [{ fileObjectId: "file_loss", displayName: "Affidavit of Loss.pdf" }],
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(edstGate.lastDetailsEnabled).toBe(true)
		expect(
			screen
				.getAllByRole("button", { name: "Open IEN session" })
				.every(button => button.hasAttribute("disabled"))
		).toBe(true)
		expect(screen.getByText(/Save eDST details/)).toBeVisible()
		expect(screen.queryByText(/Available once the scheduled window opens/i)).not.toBeInTheDocument()
	})

	it("does not offer Open IEN session on a confirmed remote REN appointment", () => {
		profileData = { id: "enp_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			confirmedAt: "2026-08-10T11:00:00.000Z",
			canStart: false,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.queryByRole("button", { name: "Open IEN session" })).not.toBeInTheDocument()
		expect(screen.getByText(/Start session/)).toBeVisible()
		expect(screen.getByText(/Available once the scheduled window opens/i)).toBeVisible()
	})

	it("shows Confirm notarial book when ENB signing is still pending for the client", async () => {
		profileData = { id: "client_123", identityStatus: "verified" }
		appointmentData = {
			...appointmentFixture,
			status: "ended",
			enbSigningStatus: "active",
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("link", { name: "Confirm notarial book" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/enb-sign"
		)
		expect(screen.getByText(/Confirm the electronic notarial book entry/i)).toBeVisible()
		await userEvent.click(screen.getByRole("button", { name: "Confirm notarial book" }))
		expect(routerPush).toHaveBeenCalledWith("/appointments/apt_123/enb-sign")
	})

	describe("in-session join actions", () => {
		const inPersonIen = {
			...appointmentFixture,
			status: "in_session" as const,
			sessionMode: "in_person" as const,
			kind: "quicksign" as const,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			quoteSentAt: null,
			bookingPaymentMethod: "online" as const,
			canStart: false,
			canRejoin: true,
		}
		const signHref = "/appointments/apt_123/ien-sign?role=principal"

		it.each([
			["desktop", false],
			["mobile", true],
		])("gives the in-person IEN client a Join session link on %s", (_label, mobile) => {
			viewport.mobile = mobile
			appointmentData = inPersonIen

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByRole("link", { name: "Join session" })).toHaveAttribute("href", signHref)
		})

		it("uses the approved client in-session mobile page on phones only", () => {
			viewport.mobile = true
			appointmentData = inPersonIen

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByTestId("client-ien-session-appointment-mobile")).toBeInTheDocument()
			expect(screen.getByTestId("client-ien-status-chip")).toHaveTextContent("In Session")
			expect(screen.getByTestId("client-ien-reschedule")).toBeInTheDocument()
			expect(screen.queryByText("Session in progress")).not.toBeInTheDocument()
		})

		it("desktop keeps the existing in-session page", () => {
			viewport.mobile = false
			appointmentData = inPersonIen

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByTestId("client-ien-session-appointment-mobile")).not.toBeInTheDocument()
		})

		it("an ended in-person IEN booking uses the mobile page without Reschedule", () => {
			viewport.mobile = true
			appointmentData = { ...inPersonIen, status: "ended" as const, canRejoin: false }

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByTestId("client-ien-session-appointment-mobile")).toBeInTheDocument()
			expect(screen.queryByTestId("client-ien-reschedule")).not.toBeInTheDocument()
		})

		it("keeps the identity lock: no join link and a hint until the client is verified", () => {
			profileData = { id: "client_123", identityStatus: "pending" }
			appointmentData = inPersonIen

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByRole("link", { name: "Join session" })).not.toBeInTheDocument()
			expect(screen.getByText("Verify identity on Profile to join")).toBeVisible()
		})

		it("unlocks a confirmed in-person IEN booking on desktop with canStart", () => {
			appointmentData = { ...inPersonIen, status: "confirmed", canRejoin: false, canStart: true }

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getByRole("link", { name: "Join session" })).toHaveAttribute("href", signHref)
		})

		it("offers no join on a confirmed in-person IEN booking before its window opens", () => {
			appointmentData = { ...inPersonIen, status: "confirmed", canRejoin: false, canStart: false }

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByRole("link", { name: "Join session" })).not.toBeInTheDocument()
		})

		it("reopens a live IEN session for the ENP without a linked review", async () => {
			profileData = { id: "enp_123", identityStatus: "verified" }
			appointmentData = inPersonIen
			linkedReview.current = null

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const buttons = screen.getAllByRole("button", { name: "Open IEN session" })
			expect(buttons.length).toBeGreaterThan(0)
			for (const button of buttons) expect(button).toBeEnabled()
			await userEvent.click(buttons[0]!)
			expect(routerPush).toHaveBeenCalledWith("/ien-session")
			expect(prepareReviewQuicksignSession).not.toHaveBeenCalled()
		})

		it("shows the ENP an Open IEN session next step on mobile too", () => {
			viewport.mobile = true
			profileData = { id: "enp_123", identityStatus: "verified" }
			appointmentData = inPersonIen

			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.getAllByRole("button", { name: "Open IEN session" }).length).toBeGreaterThan(0)
		})

		describe("\"I'm not a signer\" uploader", () => {
		const requesterOnlyReview = (requesterOnly: boolean) => ({
			id: "review_123",
			clientName: "Maya Cruz",
			status: "approved",
			approvedPath: "quicksign",
			approvedAppointmentId: "apt_123",
			quoteAppointmentId: "apt_123",
			childAppointmentIds: [],
			notarizationComplete: false,
			enpId: "enp_123",
			clientId: "client_123",
			ctc: false,
			files: [
				{
					fileObjectId: "file_new",
					displayName: "Affidavit-of-Loss.pdf",
					clientSigningDetails: {
						parties: [{ partyIndex: 0, name: "Maya Cruz", ...(requesterOnly ? { requesterOnly: true } : {}) }],
					},
				},
			],
		})

		it.each([
			["desktop", false],
			["mobile", true],
		])("hides Join session from the requester-only uploader on %s", (_label, mobile) => {
			viewport.mobile = mobile
			profileData = { id: "client_123", identityStatus: "verified" }
			appointmentData = inPersonIen
			linkedReview.current = requesterOnlyReview(false)
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)
			expect(screen.getByRole("link", { name: "Join session" })).toHaveAttribute("href", signHref)

			cleanup()
			linkedReview.current = requesterOnlyReview(true)
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)
			expect(screen.queryByRole("link", { name: "Join session" })).not.toBeInTheDocument()
		})
		})
	})

	describe("live remote lobby redirect", () => {
		const liveRemote: Appointment = {
			...appointmentFixture,
			status: "in_session",
			sessionMode: "remote",
			kind: "standard",
			appointmentPurpose: "notarization",
			canStart: false,
			canRejoin: true,
		}

		beforeEach(() => {
			appointmentData = liveRemote
			lobbyLocation.isSuccess = true
			lobbyLocation.verified = false
		})

		it("replaces a live remote client to the lobby when location is not verified", () => {
			profileData = { id: "client_123", identityStatus: "verified" }
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)
			expect(routerReplace).toHaveBeenCalledWith("/appointments/apt_123/lobby?from=details")
		})

		it("does not redirect when the location check is already done", () => {
			lobbyLocation.verified = true
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)
			expect(routerReplace).not.toHaveBeenCalled()
		})

		it("does not redirect when the page was opened from the lobby", () => {
			detailSearch.from = "lobby"
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)
			expect(routerReplace).not.toHaveBeenCalled()
		})

		it("does not redirect a confirmed appointment or an in-person IEN session", () => {
			appointmentData = { ...liveRemote, status: "confirmed", canRejoin: false }
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)
			expect(routerReplace).not.toHaveBeenCalled()

			routerReplace.mockReset()
			appointmentData = {
				...liveRemote,
				sessionMode: "in_person",
				kind: "quicksign",
			}
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)
			expect(routerReplace).not.toHaveBeenCalled()
		})

		it("does not redirect an admin who is not a participant", () => {
			profileData = { id: "admin_99", identityStatus: "verified", role: "super_admin" }
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)
			expect(routerReplace).not.toHaveBeenCalled()
		})
	})
	describe("direct payment proof placement", () => {
		const quoteSentExternal: Appointment = {
			...appointmentFixture,
			status: "quote_sent",
			quotePaymentChannel: "external",
			quoteExpiresAt: null,
		}
		function paymentStatus(proofStatus: "awaiting_proof" | "submitted") {
			return {
				appointmentId: "apt_123",
				required: true,
				totalFeePhp: 130,
				paid: false,
				paymentIntentId: null,
				status: null,
				qrCode: null,
				checkoutUrl: null,
				externalPayment: {
					details: { method: "gcash", accountName: "chano", accountNumber: "09462704475" },
					proofStatus,
					referenceNo: proofStatus === "submitted" ? "asdasd" : null,
					proofSubmittedAt: proofStatus === "submitted" ? "2026-12-19T00:17:00.000Z" : null,
					rejectionReason: null,
					hasProof: proofStatus === "submitted",
				},
			}
		}
		function isBefore(a: Element, b: Element) {
			return Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
		}

		beforeEach(() => {
			profileData = { id: "enp_123", identityStatus: "verified" }
			appointmentData = quoteSentExternal
			linkedReview.current = null
		})

		it("moves Payment and changes above the documents on desktop once the client submits proof", () => {
			viewport.mobile = false
			quotePaymentStatus.current = paymentStatus("submitted")
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const payment = screen.getByText("Payment and changes")
			const layout = screen.getByTestId("enp-desktop-layout")
			expect(isBefore(payment, layout)).toBe(true)
			// Rendered once: the review controls are not duplicated.
			expect(screen.getAllByText("Payment and changes")).toHaveLength(1)
			expect(screen.getAllByRole("button", { name: "View proof" })).toHaveLength(1)
			expect(screen.getByRole("button", { name: "Confirm payment" })).toBeVisible()
			expect(screen.getByRole("button", { name: "Reject" })).toBeVisible()

			// The Quote ready card is alone in the bottom grid, so it takes the full width.
			const quoteReady = screen.getByText("Quote ready")
			const grid = quoteReady.closest("div.grid.min-w-0.gap-4")
			expect(grid).not.toBeNull()
			expect(grid?.className ?? "").not.toContain("lg:grid-cols-")
		})

		it("keeps Payment and changes in the bottom grid while waiting for proof", () => {
			viewport.mobile = false
			quotePaymentStatus.current = paymentStatus("awaiting_proof")
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			const payment = screen.getByText("Payment and changes")
			const layout = screen.getByTestId("enp-desktop-layout")
			expect(isBefore(layout, payment)).toBe(true)
			expect(screen.getByText("Waiting for payment")).toBeVisible()
			const grid = payment.closest("div.grid.min-w-0.gap-4")
			expect(grid).not.toBeNull()
			expect(grid?.className ?? "").toContain("lg:grid-cols-")
		})

		it("moves Payment and changes to the top on the phone layout without a linked review", () => {
			viewport.mobile = true
			quotePaymentStatus.current = paymentStatus("submitted")
			render(<AppointmentDetailPageContent appointmentId="apt_123" />)

			expect(screen.queryByTestId("enp-quote-sent-appointment-mobile")).toBeNull()
			const payment = screen.getByText("Payment and changes")
			// The summary sits inside the page header; the payment card follows the header,
			// above the Quote ready details card at the bottom.
			expect(isBefore(payment, screen.getByText("Quote ready"))).toBe(true)
			expect(screen.getAllByRole("button", { name: "View proof" })).toHaveLength(1)
		})
	})
})
