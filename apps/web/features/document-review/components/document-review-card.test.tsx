import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { downloadReviewFile } from "../lib/review-file-actions"
import { DocumentReviewCard } from "./document-review-card"

vi.mock("../lib/review-file-actions", () => ({
	downloadReviewFile: vi.fn(() => Promise.resolve()),
}))

const routerPush = vi.hoisted(() => vi.fn())

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: routerPush }),
}))

// Unmocked, these hooks need a QueryClientProvider. No test here drives payment proof or EDST state.
vi.mock("@/features/edst/api/edst.hooks", () => ({
	useSessionStartBlockedByEdst: () => false,
	useSessionStartBlockedByUnreviewedDetails: () => false,
}))

const paymentStatusMock = vi.hoisted(() => ({
	data: undefined as
		| {
				paid?: boolean
				externalPayment?: { proofStatus: "awaiting_proof" | "submitted" | "rejected" }
		  }
		| undefined,
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useBookingQuotePaymentStatusQuery: () => ({ data: paymentStatusMock.data }),
	useSetQuotePaymentDeadlineMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock("@/features/appointments/components/external-payment-review-card", () => ({
	ExternalPaymentReviewCard: (props: { variant?: string }) =>
		props.variant === "confirmed-readonly" ? (
			<div>Payment confirmed</div>
		) : (
			<div>Direct payment review</div>
		),
}))

vi.mock("@/features/tokens/components/enp-session-qredit-estimate", () => ({
	useDocumentReviewQreditPreview: () => ({
		insufficientQredits: false,
		preview: null,
		shortfall: 0,
	}),
}))

vi.mock("@/features/messages/components/dm-peer-unread-badge", () => ({
	DmPeerUnreadBadge: ({ peerUserId }: { peerUserId: string | null }) => (
		<span data-testid="dm-peer-unread-badge" data-peer={peerUserId ?? ""} />
	),
}))

vi.mock("./ctc-decision-panel", () => ({
	CtcDecisionPanel: (props: { viewerIsAssignedEnp: boolean }) => (
		<div data-testid="ctc-decision-panel" data-assigned={String(props.viewerIsAssignedEnp)} />
	),
}))

vi.mock("./enp-review-document-dialog", () => ({
	EnpReviewDocumentDialog: (props: {
		open: boolean
		showClientKyc?: boolean
		target: { displayName: string | null } | null
	}) =>
		props.open ? (
			<div role="dialog" data-kyc={String(Boolean(props.showClientKyc))}>
				{props.target?.displayName}
			</div>
		) : null,
}))

function request(overrides: Partial<DocumentReviewRequest> = {}): DocumentReviewRequest {
	return {
		id: "review_123",
		clientId: "client_123",
		clientName: "Maya Cruz",
		clientEmail: "maya@example.com",
		enpId: "enp_123",
		enpName: "Atty. Reyes",
		title: "Affidavit",
		note: null,
		companyRetainerName: null,
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		signingMode: "live",
		appointmentPurpose: "notarization",
		status: "pending",
		proposedSlots: [],
		legalSpecializations: [],
		rejectionReason: null,
		declineReason: null,
		quoteSentAt: null,
		quoteNotes: null,
		quoteProposedSlots: [],
		requiresQuoteAvailabilitySlots: false,
		quoteScheduledAt: null,
		quoteMeetingAddress: null,
		quoteDurationMinutes: null,
		quoteTotalPhp: null,
		quoteAppointmentId: null,
		approvedAppointmentId: null,
		childAppointmentIds: [],
		approvedPath: null,
		activeQuicksignProjectId: null,
		quicksignQueue: null,
		notarizationComplete: false,
		participantsTimeline: [],
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		sessionSignerSlots: [],
		uploadLimitMb: 15,
		offersOpenUntil: null,
		offers: [],
		alreadyApprovedByViewer: false,
		declinedByViewer: false,
		viewerDeclineReason: null,
		viewerBusyWithExclusiveUpload: false,
		respondedAt: null,
		files: [],
		createdAt: "2026-09-04T00:00:00.000Z",
		updatedAt: "2026-09-04T00:00:00.000Z",
		...overrides,
	}
}

describe("DocumentReviewCard", () => {
	beforeEach(() => {
		paymentStatusMock.data = undefined
	})

	it("opens the send quote dialog for ENPs instead of routing to the upload page", () => {
		const onSendQuote = vi.fn()
		const r = request({ clientAcceptedEnpAt: "2026-09-04T00:30:00.000Z" })
		render(<DocumentReviewCard request={r} isEnp onSendQuote={onSendQuote} />)

		expect(screen.queryByRole("link", { name: "Send quote" })).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "View details" })).not.toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))
		expect(onSendQuote).toHaveBeenCalledWith(r)
	})

	it("routes ENPs to the focused upload page once the quote is sent", () => {
		render(<DocumentReviewCard request={request({ status: "quote_sent" })} isEnp />)

		expect(screen.getByRole("link", { name: "View details" })).toHaveAttribute(
			"href",
			"/upload-document/review_123"
		)
		expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument()
	})

	it("hides the duration-based estimate until the ENP actually sends a quote", () => {
		// A pending consultation already carries ₱50/30 min on quoteTotalPhp from upload time.
		const { rerender } = render(
			<DocumentReviewCard
				request={request({
					appointmentPurpose: "consultation",
					status: "pending",
					quoteTotalPhp: 50,
				})}
				isEnp={false}
			/>
		)
		expect(screen.queryByText(/₱50/)).not.toBeInTheDocument()

		rerender(
			<DocumentReviewCard
				request={request({
					appointmentPurpose: "consultation",
					status: "quote_sent",
					quoteSentAt: "2026-09-04T01:00:00.000Z",
					quoteTotalPhp: 50,
				})}
				isEnp={false}
			/>
		)
		expect(screen.getByText(/₱50 quoted/)).toBeVisible()
	})

	it("lets the ENP set a payment deadline while the client still owes the quote", () => {
		render(
			<DocumentReviewCard
				request={request({
					status: "quote_sent",
					quoteAppointmentId: "apt_1",
					quotePaymentChannel: "altpaynet",
					quoteTotalPhp: 1500,
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Awaiting client payment")).toBeVisible()
		expect(screen.getByRole("button", { name: "Send payment notice" })).toBeVisible()
	})

	it("tells the ENP when the client submitted proof of payment", () => {
		paymentStatusMock.data = {
			paid: false,
			externalPayment: { proofStatus: "submitted" },
		}
		render(
			<DocumentReviewCard
				request={request({
					status: "quote_sent",
					quoteAppointmentId: "apt_1",
					quotePaymentChannel: "external",
					quoteTotalPhp: 1500,
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Client submitted proof of payment")).toBeVisible()
		expect(screen.queryByText("Awaiting client payment")).toBeNull()
	})

	it("does not offer a payment deadline when nothing is due on the platform", () => {
		render(
			<DocumentReviewCard
				request={request({
					status: "quote_sent",
					quoteAppointmentId: "apt_1",
					quotePaymentChannel: "waived",
					quoteTotalPhp: 0,
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Awaiting client acceptance")).toBeVisible()
		expect(screen.queryByRole("button", { name: "Send payment notice" })).not.toBeInTheDocument()
	})

	const ctcFixture = (stage: "paid_ready" | "approved_awaiting_payment") =>
		({
			stage,
			referenceNo: "CTC-20261203-TEST",
			registryActId: "act-1",
			supportingFiles: {
				validIdFileObjectId: "id-1",
				actingOnBehalf: false,
				authorityFileObjectId: null,
				principalCopyFileObjectId: null,
			},
		}) satisfies NonNullable<DocumentReviewRequest["ctc"]>

	it("RON-187: on CTC paid_ready removes Send payment notice, waiting banner, and proof review card", () => {
		paymentStatusMock.data = {
			paid: true,
			externalPayment: { proofStatus: "submitted" },
		}
		render(
			<DocumentReviewCard
				request={request({
					status: "quote_sent",
					quoteAppointmentId: "apt_1",
					quotePaymentChannel: "external",
					quoteTotalPhp: 200,
					ctc: ctcFixture("paid_ready"),
				})}
				isEnp
				viewerUserId="enp_123"
			/>
		)

		expect(screen.queryByRole("button", { name: "Send payment notice" })).toBeNull()
		expect(screen.queryByText("Awaiting client payment")).toBeNull()
		expect(screen.queryByText("Direct payment review")).toBeNull()
		// RON-200: the read-only Direct payment card is gone too.
		expect(screen.queryByText("Payment confirmed")).toBeNull()
	})

	it("RON-187: while CTC proof is submitted, keeps Confirm card and removes Send payment notice", () => {
		paymentStatusMock.data = {
			paid: false,
			externalPayment: { proofStatus: "submitted" },
		}
		render(
			<DocumentReviewCard
				request={request({
					status: "quote_sent",
					quoteAppointmentId: "apt_1",
					quotePaymentChannel: "external",
					quoteTotalPhp: 200,
					ctc: ctcFixture("approved_awaiting_payment"),
				})}
				isEnp
				viewerUserId="enp_123"
			/>
		)

		expect(screen.queryByRole("button", { name: "Send payment notice" })).toBeNull()
		expect(screen.queryByText("Awaiting client payment")).toBeNull()
		expect(screen.getByText("Direct payment review")).toBeVisible()
	})

	it("does not offer Approve for open-pool uploads", () => {
		render(
			<DocumentReviewCard
				request={request({ status: "open", enpId: null, enpName: null })}
				isEnp
				onApprove={() => undefined}
			/>
		)

		expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Available Documents" })).toHaveAttribute(
			"href",
			"/available-documents?review=review_123"
		)
	})

	it("lays out an open-pool upload as the notary's approval card", () => {
		const onApprove = vi.fn()
		const onMessageClient = vi.fn()
		render(
			<DocumentReviewCard
				request={request({
					status: "open",
					enpId: null,
					enpName: null,
					title: "Deed Of Absolute Sale",
					note: "TEST",
					files: [
						{
							fileObjectId: "file_1",
							displayName: "deed.pdf",
							sizeBytes: 3_788,
							mime: "application/pdf",
							notarizationType: "acknowledgment",
							feePhp: null,
							documentTypeId: null,
							documentTypeName: null,
							signingMode: "live",
						},
					],
				})}
				isEnp
				layout="grid"
				onApprove={onApprove}
				onMessageClient={onMessageClient}
			/>
		)

		expect(screen.getByText("Awaiting notary").className).toContain("bg-blue-500/10")
		expect(screen.getByText("From Maya Cruz · shared pool")).toBeInTheDocument()
		expect(screen.getByText("Remote (Online)")).toBeInTheDocument()
		expect(screen.getByText("Document review")).toBeInTheDocument()
		expect(screen.getByText("Client document for approval")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Review deed.pdf" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Download deed.pdf" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Available Documents" })).toHaveAttribute(
			"href",
			"/available-documents?review=review_123"
		)
		expect(screen.getByText("Client note:")).toBeInTheDocument()
		expect(screen.getByText("TEST")).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "QChat" }))
		expect(onMessageClient).toHaveBeenCalledTimes(1)
		expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument()
		expect(onApprove).not.toHaveBeenCalled()
	})

	it("does not offer Review to the client", () => {
		render(
			<DocumentReviewCard
				request={request({
					status: "quote_sent",
					files: [
						{
							fileObjectId: "file_1",
							displayName: "deed.pdf",
							sizeBytes: 3_788,
							mime: "application/pdf",
							notarizationType: "acknowledgment",
							feePhp: null,
							documentTypeId: null,
							documentTypeName: null,
							signingMode: "live",
						},
					],
				})}
				isEnp={false}
			/>
		)

		expect(screen.queryByRole("button", { name: "Review deed.pdf" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Download deed.pdf" })).toBeInTheDocument()
	})

	it("hides Review/Download files when notarization is complete and tells clients about email", () => {
		render(
			<DocumentReviewCard
				request={request({
					status: "approved",
					approvedPath: "quicksign",
					notarizationComplete: true,
					files: [
						{
							fileObjectId: "file_1",
							displayName: "1AFFIDAVIT OF LOSS.pdf",
							sizeBytes: 64_307,
							mime: "application/pdf",
							notarizationType: "acknowledgment",
							feePhp: 300,
							documentTypeId: null,
							documentTypeName: null,
							signingMode: "live",
						},
					],
				})}
				isEnp={false}
			/>
		)

		expect(screen.getByText("Notarization complete")).toBeInTheDocument()
		expect(
			screen.getByText(
				"Your in-person notarization is finished. Your notarized documents have been sent to your email."
			)
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Review/i })).not.toBeInTheDocument()
		expect(screen.queryByText("1AFFIDAVIT OF LOSS.pdf")).not.toBeInTheDocument()
	})

	it("shows a Session record on a completed notarization card", () => {
		render(
			<DocumentReviewCard
				request={request({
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
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Notarization complete")).toBeInTheDocument()
		expect(screen.getByText("Session record")).toBeInTheDocument()
		expect(screen.getByText("Atty. Reyes")).toBeInTheDocument()
		expect(screen.getByText("Maya Cruz")).toBeInTheDocument()
		expect(
			screen.getByText("Joined Nov 16, 2026, 1:41 PM \u00B7 Signed 1:52 PM")
		).toBeInTheDocument()
	})

	it("shows Completed (not Scheduled) for an ended file-less consultation meeting", () => {
		render(
			<DocumentReviewCard
				request={request({
					title: "Consultation",
					appointmentPurpose: "consultation",
					status: "approved",
					approvedPath: "meeting",
					approvedAppointmentId: "apt_ended",
					notarizationComplete: true,
					quoteTotalPhp: 500,
					files: [],
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Completed")).toBeInTheDocument()
		expect(screen.queryByText("Scheduled")).not.toBeInTheDocument()
		expect(screen.queryByText(/REN meeting ready/i)).not.toBeInTheDocument()
		expect(screen.getByText("Consultation complete")).toBeInTheDocument()
		expect(screen.getByText("This consultation session is finished.")).toBeInTheDocument()
		expect(screen.queryByText("Notarization complete")).not.toBeInTheDocument()
		expect(screen.queryByText(/notarized documents/i)).not.toBeInTheDocument()
		expect(screen.queryByText("Session record")).not.toBeInTheDocument()
	})

	it("shows Cancelled (not Scheduled) after a REN meeting is cancelled", () => {
		render(
			<DocumentReviewCard
				request={request({
					title: "Memorandum of Agreement",
					status: "cancelled",
					approvedPath: "meeting",
					approvedAppointmentId: "apt_cancelled",
					sessionMode: "remote",
					quoteScheduledAt: "2026-11-09T05:30:00.000Z",
					declineReason: "Conflict of Time / Schedule",
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Cancelled")).toBeInTheDocument()
		expect(screen.queryByText("Scheduled")).not.toBeInTheDocument()
		expect(screen.queryByText(/REN meeting ready/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "View details" })).not.toBeInTheDocument()
	})

	/**
	 * A notary who turns an upload down writes a reason, and so does a client who turns down
	 * a quote. Both are saved on the request; the upload then goes back to the open pool.
	 * Until now the only callouts that read those fields were keyed to `rejected` and
	 * `declined` — statuses the request no longer reaches — so the client saw an upload
	 * sitting in "Awaiting notary" with no hint that anyone had looked at it, and the reason
	 * lived only in an email.
	 */
	it("shows why an upload came back to the pool", () => {
		render(
			<DocumentReviewCard
				request={request({
					status: "open",
					rejectionReason: "Please re-upload page 2 — it is unreadable.",
				})}
			/>
		)

		expect(screen.getByText("Returned to the notary pool")).toBeInTheDocument()
		expect(screen.getByText("Please re-upload page 2 — it is unreadable.")).toBeInTheDocument()
	})

	it("tells the client to re-upload when an open-pool upload is cancelled", async () => {
		const user = userEvent.setup()
		routerPush.mockClear()
		render(
			<DocumentReviewCard
				request={request({
					status: "cancelled",
					rejectionReason:
						"This upload was removed from Available Documents after several notaries declined it. Please upload a new document (check IEN vs REN and your meeting time).",
				})}
			/>
		)

		expect(screen.getByText("Please upload again")).toBeInTheDocument()
		expect(screen.getByText(/several notaries declined/i)).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Reupload" }))
		expect(routerPush).toHaveBeenCalledWith(
			"/transactions/create?fromCancelled=review_123"
		)
	})

	it("reads the reason off either field for declined terminal statuses", () => {
		const { unmount } = render(
			<DocumentReviewCard
				request={request({ status: "declined", declineReason: "Too expensive." })}
			/>
		)
		expect(screen.getByText("Declined")).toBeInTheDocument()
		expect(screen.getByText("Too expensive.")).toBeInTheDocument()
		expect(screen.queryByText("Quote declined")).not.toBeInTheDocument()
		unmount()

		render(
			<DocumentReviewCard
				request={request({ status: "rejected", rejectionReason: "Not a notarizable document." })}
			/>
		)
		expect(screen.getByText("Declined")).toBeInTheDocument()
		expect(screen.getByText("Not a notarizable document.")).toBeInTheDocument()
		expect(screen.queryByText("Rejected")).not.toBeInTheDocument()
	})

	it("tells a client which service a request is for", () => {
		// Consultations and notarizations share this card, and the word for which one it was
		// only ever rendered on the notary's side — so a client's list showed two services
		// that looked identical.
		render(<DocumentReviewCard request={request({ appointmentPurpose: "consultation" })} />)

		expect(screen.getByText("Consultation")).toBeInTheDocument()
	})

	/**
	 * The open pool for a consultation is lawyers, not notaries — and nobody is approving an
	 * upload, because a consultation can have no files at all. A client watching their
	 * request sit there was told the wrong profession was looking at it.
	 */
	it("says a consultation is waiting on a lawyer", () => {
		render(
			<DocumentReviewCard
				request={request({ appointmentPurpose: "consultation", status: "open", files: [] })}
			/>
		)

		expect(screen.getAllByText("Awaiting lawyer").length).toBeGreaterThan(0)
		expect(screen.getAllByText(/Shared with certified lawyers/).length).toBeGreaterThan(0)
		expect(screen.queryByText(/certified notaries/)).not.toBeInTheDocument()
	})

	it("still says a notarization is waiting on a notary", () => {
		render(<DocumentReviewCard request={request({ status: "open" })} />)

		expect(screen.getAllByText("Awaiting notary").length).toBeGreaterThan(0)
		expect(screen.getAllByText(/Shared with certified notaries/).length).toBeGreaterThan(0)
	})

	/**
	 * The button opens the QChat sheet, and the sidebar, the nav and the page itself all call
	 * that QChat. Calling it "Messages" here made it look like a different place.
	 */
	it("names the chat button after where it goes", () => {
		render(
			<DocumentReviewCard
				request={request({ status: "pending" })}
				isEnp
				onMessageClient={vi.fn()}
			/>
		)

		expect(screen.getByRole("button", { name: "QChat" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Messages" })).not.toBeInTheDocument()
	})

	it("puts the unread badge for the client's thread on the QChat button", () => {
		render(
			<DocumentReviewCard
				request={request({ status: "pending" })}
				isEnp
				onMessageClient={vi.fn()}
			/>
		)

		const button = screen.getByRole("button", { name: "QChat" })
		const badge = screen.getByTestId("dm-peer-unread-badge")
		expect(button).toContainElement(badge)
		expect(badge).toHaveAttribute("data-peer", "client_123")
	})

	it("shows the assigned notary's quote step without accept or deny controls", () => {
		render(
			<DocumentReviewCard
				request={request({ status: "pending", clientAcceptedEnpAt: null })}
				isEnp={false}
			/>
		)

		expect(screen.getByText("Waiting for Atty. Reyes to send a quote.")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Accept notary" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Deny notary" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument()
	})

	it("lets the ENP send a quote as soon as the upload is pending", () => {
		const onSendQuote = vi.fn()
		render(
			<DocumentReviewCard
				request={request({ status: "pending", clientAcceptedEnpAt: null })}
				isEnp
				onSendQuote={onSendQuote}
				onReject={vi.fn()}
			/>
		)

		fireEvent.click(screen.getByRole("button", { name: "Send quote" }))
		expect(onSendQuote).toHaveBeenCalled()
		expect(screen.queryByText("Waiting for the client to accept you")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument()
	})

	it("does not keep the cooldown Approve control on the open-pool card", () => {
		const reclaimAvailableAt = new Date(Date.now() + 20 * 60 * 1000).toISOString()
		render(
			<DocumentReviewCard
				request={request({
					status: "open",
					enpId: null,
					enpName: null,
					alreadyApprovedByViewer: true,
					reclaimAvailableAt,
				})}
				isEnp
				onApprove={vi.fn()}
			/>
		)

		expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Available Documents" })).toBeInTheDocument()
	})

	it("offers the notary Decline rather than Reject on a pending request", () => {
		render(<DocumentReviewCard request={request({ status: "pending" })} isEnp onReject={vi.fn()} />)

		expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument()
	})

	it("colours Awaiting review orange and Approved green", () => {
		const { unmount } = render(
			<DocumentReviewCard request={request({ status: "pending" })} isEnp />
		)
		expect(screen.getByText("Awaiting review").className).toContain("bg-orange-500")
		unmount()

		render(
			<DocumentReviewCard
				request={request({
					status: "approved",
					approvedPath: "quicksign",
					sessionMode: "in_person",
				})}
				isEnp
			/>
		)
		expect(screen.getByText("Approved").className).toContain("bg-green-600")
	})

	it("tells the notary when and where a paid IEN session is", () => {
		const scheduledAt = "2026-10-20T02:00:00.000Z"
		render(
			<DocumentReviewCard
				request={request({
					status: "approved",
					approvedPath: "quicksign",
					sessionMode: "in_person",
					quoteScheduledAt: scheduledAt,
					quoteMeetingAddress: "123 Ayala Ave, Makati City",
				})}
				isEnp
			/>
		)

		expect(screen.getByText("IEN quote paid — session ready")).toBeInTheDocument()
		expect(screen.getByText("123 Ayala Ave, Makati City")).toBeInTheDocument()
		expect(screen.getByText(/waiting time of 10 minutes/)).toBeInTheDocument()
		const when = screen.getByText(/You have an IEN appointment on/).querySelector("span")
		expect(when?.className).toContain("text-red-600")
	})

	it("shows the client where to meet for a paid IEN session", () => {
		render(
			<DocumentReviewCard
				request={request({
					status: "approved",
					approvedPath: "quicksign",
					sessionMode: "in_person",
					quoteMeetingAddress: "123 Ayala Ave, Makati City",
				})}
			/>
		)

		expect(screen.getByText("Approved for in-person notarization")).toBeInTheDocument()
		expect(screen.getByText("123 Ayala Ave, Makati City")).toBeInTheDocument()
		expect(screen.queryByText("IEN quote paid — session ready")).not.toBeInTheDocument()
		expect(screen.queryByText(/waiting time of 10 minutes/)).not.toBeInTheDocument()
	})

	it("shows the client's requested notarization time while the request is pending", () => {
		render(
			<DocumentReviewCard
				request={request({
					proposedSlots: ["2026-10-22T01:00:00.000Z"],
					status: "pending",
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Client requested:")).toBeInTheDocument()
		expect(screen.getByText("Thu, Oct 22 · 9:00 AM")).toBeInTheDocument()
		expect(screen.queryByText("Preferred times:")).not.toBeInTheDocument()
	})

	it("keeps the client requested time visible after the quote is sent", () => {
		render(
			<DocumentReviewCard
				request={request({
					proposedSlots: ["2026-10-22T01:00:00.000Z"],
					status: "quote_sent",
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Client requested:")).toBeInTheDocument()
	})

	it("does not label a consultation schedule as a notarization client request", () => {
		render(
			<DocumentReviewCard
				request={request({
					appointmentPurpose: "consultation",
					proposedSlots: ["2026-10-22T01:00:00.000Z"],
					status: "pending",
				})}
				isEnp
			/>
		)

		expect(screen.queryByText("Client requested:")).not.toBeInTheDocument()
	})

	it("shows the meeting address on a pending in-person quote", () => {
		render(
			<DocumentReviewCard
				request={request({
					status: "quote_sent",
					sessionMode: "in_person",
					quoteMeetingAddress: "123 Ayala Ave, Makati City",
				})}
			/>
		)

		expect(screen.getByText("123 Ayala Ave, Makati City")).toBeInTheDocument()
	})

	it("still shows a stored test area beside a real one on an existing consultation", () => {
		render(
			<DocumentReviewCard
				request={request({
					appointmentPurpose: "consultation",
					legalSpecializations: ["test", "Criminal Law"],
				})}
			/>
		)

		expect(screen.getByText("Fields of law:")).toBeVisible()
		expect(screen.getByText("test", { exact: true })).toBeVisible()
		expect(screen.getByText("Criminal Law")).toBeVisible()
	})

	it("shows a removed document and its reason to the client", () => {
		render(
			<DocumentReviewCard
				request={request({
					status: "quote_sent",
					files: [
						{
							fileObjectId: "file_1",
							displayName: "deed.pdf",
							sizeBytes: 3_788,
							mime: "application/pdf",
							notarizationType: "acknowledgment",
							feePhp: null,
							documentTypeId: null,
							documentTypeName: null,
							signingMode: "live",
							removedReason: "Wrong affidavit",
						},
					],
				})}
				isEnp={false}
			/>
		)

		expect(screen.getByText("deed.pdf").className).toContain("line-through")
		expect(screen.getByText("Removed — Wrong affidavit")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Download deed.pdf" })).not.toBeInTheDocument()
	})
})

function groupFile(
	displayName: string,
	documentType: string,
	overrides: Record<string, unknown> = {}
) {
	return {
		fileObjectId: `id-${displayName}`,
		displayName,
		sizeBytes: 2_048,
		mime: "application/pdf",
		documentType,
		notarizationType: "acknowledgment",
		feePhp: null,
		documentTypeId: null,
		documentTypeName: null,
		signingMode: "live",
		clientSigningDetails: {
			notarizationMode: "remote",
			parties: [{ name: "Ana Cruz", role: "principal", signingStatus: "to_sign" }],
		},
		...overrides,
	}
}

function fileTitles(): string[] {
	return screen.getAllByTitle(/\.pdf$/).map(node => node.getAttribute("title") ?? "")
}

function renderPendingEnp(
	files: ReturnType<typeof groupFile>[],
	handlers?: {
		onSendQuote?: (request: unknown) => void
		onReject?: (request: unknown) => void
		onMessageClient?: (request: unknown) => void
	}
) {
	const onSendQuote = handlers?.onSendQuote ?? vi.fn()
	const onReject = handlers?.onReject ?? vi.fn()
	const onMessageClient = handlers?.onMessageClient ?? vi.fn()
	const view = render(
		<DocumentReviewCard
			request={request({ status: "pending", files })}
			isEnp
			onSendQuote={onSendQuote}
			onReject={onReject}
			onMessageClient={onMessageClient}
		/>
	)
	return { ...view, onSendQuote, onReject, onMessageClient }
}

describe("document group file collapse", () => {
	it("shows the first two files and toggles the rest with the keyboard", async () => {
		const user = userEvent.setup()
		const onSendQuote = vi.fn()
		const onReject = vi.fn()
		const onMessageClient = vi.fn()
		renderPendingEnp(
			[
				groupFile("a.pdf", "Memorandum of Agreement", { sizeBytes: 2_048 }),
				groupFile("b.pdf", "Memorandum of Agreement", { sizeBytes: 4_096 }),
				groupFile("c.pdf", "Memorandum of Agreement", {
					sizeBytes: 512,
					clientSigningDetails: {
						notarizationMode: "remote",
						parties: [{ name: "Ben Santos", role: "principal", signingStatus: "to_sign" }],
					},
				}),
				groupFile("d.pdf", "Memorandum of Agreement", { sizeBytes: 3_072 }),
			],
			{ onSendQuote, onReject, onMessageClient }
		)

		expect(fileTitles()).toEqual(["a.pdf", "b.pdf"])
		expect(screen.getByText("2.0 KB")).toBeVisible()
		expect(screen.getByText("4.0 KB")).toBeVisible()
		expect(screen.queryByText("512 B")).not.toBeInTheDocument()
		expect(screen.getAllByText("0 of 1 already signed")).toHaveLength(2)
		expect(screen.getAllByText("REN")).toHaveLength(2)
		expect(screen.queryByText(/Ana Cruz/)).not.toBeInTheDocument()
		expect(screen.queryByText(/Notarization mode: REN/)).not.toBeInTheDocument()
		expect(screen.getAllByText("Unsigned")).toHaveLength(2)
		expect(screen.getByTitle("a.pdf").className).toContain("truncate")
		expect(screen.queryByRole("button", { name: "Review c.pdf" })).not.toBeInTheDocument()

		const toggle = screen.getByRole("button", { name: "View 2 more" })
		expect(toggle).toHaveAttribute("aria-expanded", "false")
		expect(toggle.className).toContain("focus-visible:ring")
		const listId = toggle.getAttribute("aria-controls")
		expect(listId).toBeTruthy()
		const list = document.getElementById(listId!)
		expect(list).not.toBeNull()
		expect(within(list!).getByText("a.pdf")).toBeVisible()
		expect(within(list!).queryByText("c.pdf")).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "QChat" }))
		await user.click(screen.getByRole("button", { name: "Decline" }))
		await user.click(screen.getByRole("button", { name: "Send quote" }))
		expect(onMessageClient).toHaveBeenCalledTimes(1)
		expect(onReject).toHaveBeenCalledTimes(1)
		expect(onSendQuote).toHaveBeenCalledTimes(1)

		toggle.focus()
		await user.keyboard("{Enter}")
		expect(toggle).toHaveAttribute("aria-expanded", "true")
		expect(toggle).toHaveAccessibleName("View less")
		expect(fileTitles()).toEqual(["a.pdf", "b.pdf", "c.pdf", "d.pdf"])
		expect(screen.getByText("512 B")).toBeVisible()
		expect(screen.getAllByText("0 of 1 already signed")).toHaveLength(4)
		expect(screen.queryByText(/Ben Santos/)).not.toBeInTheDocument()
		expect(screen.getByText("3.0 KB")).toBeVisible()
		expect(within(list!).getByText("c.pdf")).toBeVisible()

		await user.click(screen.getByRole("button", { name: "Review c.pdf" }))
		expect(screen.getByRole("dialog")).toHaveTextContent("c.pdf")
		await user.click(screen.getByRole("button", { name: "Download c.pdf" }))
		expect(downloadReviewFile).toHaveBeenCalledTimes(1)
		expect(downloadReviewFile).toHaveBeenCalledWith("id-c.pdf", "c.pdf")

		await user.click(screen.getByRole("button", { name: "QChat" }))
		await user.click(screen.getByRole("button", { name: "Decline" }))
		await user.click(screen.getByRole("button", { name: "Send quote" }))
		expect(onMessageClient).toHaveBeenCalledTimes(2)
		expect(onReject).toHaveBeenCalledTimes(2)
		expect(onSendQuote).toHaveBeenCalledTimes(2)

		toggle.focus()
		await user.keyboard(" ")
		expect(toggle).toHaveAttribute("aria-expanded", "false")
		expect(toggle).toHaveAccessibleName("View 2 more")
		expect(fileTitles()).toEqual(["a.pdf", "b.pdf"])
		expect(screen.queryByTitle("c.pdf")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Review c.pdf" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Download c.pdf" })).not.toBeInTheDocument()
	})

	it("shows exactly two files with no toggle", () => {
		renderPendingEnp([
			groupFile("a.pdf", "Memorandum of Agreement"),
			groupFile("b.pdf", "Memorandum of Agreement"),
		])

		expect(fileTitles()).toEqual(["a.pdf", "b.pdf"])
		expect(
			screen.queryByRole("button", { name: /View \d+ more|View less/ })
		).not.toBeInTheDocument()
	})

	it("shows one file with no toggle", () => {
		renderPendingEnp([groupFile("a.pdf", "Memorandum of Agreement")])

		expect(fileTitles()).toEqual(["a.pdf"])
		expect(
			screen.queryByRole("button", { name: /View \d+ more|View less/ })
		).not.toBeInTheDocument()
	})

	it("keeps each group's expansion on that document type when groups reorder", async () => {
		const user = userEvent.setup()
		const memorandum = [
			groupFile("moa-1.pdf", "Memorandum of Agreement"),
			groupFile("moa-2.pdf", "Memorandum of Agreement"),
			groupFile("moa-3.pdf", "Memorandum of Agreement"),
		]
		const affidavit = [
			groupFile("affidavit-1.pdf", "Affidavit"),
			groupFile("affidavit-2.pdf", "Affidavit"),
			groupFile("affidavit-3.pdf", "Affidavit"),
		]
		const view = renderPendingEnp([...memorandum, ...affidavit])

		expect(fileTitles()).toEqual(["moa-1.pdf", "moa-2.pdf", "affidavit-1.pdf", "affidavit-2.pdf"])
		const [memorandumToggle, affidavitToggle] = screen.getAllByRole("button", {
			name: "View 1 more",
		})
		expect(memorandumToggle).toHaveAttribute("aria-expanded", "false")
		expect(affidavitToggle).toHaveAttribute("aria-expanded", "false")

		await user.click(memorandumToggle)
		expect(fileTitles()).toEqual([
			"moa-1.pdf",
			"moa-2.pdf",
			"moa-3.pdf",
			"affidavit-1.pdf",
			"affidavit-2.pdf",
		])
		expect(memorandumToggle).toHaveAttribute("aria-expanded", "true")
		expect(affidavitToggle).toHaveAttribute("aria-expanded", "false")

		view.rerender(
			<DocumentReviewCard
				request={request({ status: "pending", files: [...affidavit, ...memorandum] })}
				isEnp
				onSendQuote={view.onSendQuote}
				onReject={view.onReject}
				onMessageClient={view.onMessageClient}
			/>
		)

		expect(fileTitles()).toEqual([
			"affidavit-1.pdf",
			"affidavit-2.pdf",
			"moa-1.pdf",
			"moa-2.pdf",
			"moa-3.pdf",
		])
		expect(screen.queryByText("affidavit-3.pdf")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "View 1 more" })).toHaveAttribute(
			"aria-expanded",
			"false"
		)
		expect(screen.getByRole("button", { name: "View less" })).toHaveAttribute(
			"aria-expanded",
			"true"
		)
	})
})

describe("review file signer summary on the appointment card", () => {
	it("shows the pre-signed count, expands signer rows, and still opens Review", async () => {
		const user = userEvent.setup()
		render(
		<DocumentReviewCard
			request={request({
				status: "quote_sent",
				files: [
					groupFile("spa.pdf", "Special Power of Attorney", {
						feePhp: 130,
						clientSigningDetails: {
							notarizationMode: "in_person",
							parties: [
								{ name: "Luke Client", role: "principal", signingStatus: "to_sign" },
								{
									name: "asdzxcz zxcasdaqwdas",
									role: "client",
									signingStatus: "pre_signed",
									signedAt: "2026-11-05",
								},
								{
									name: "asdasd asdasd",
									role: "client",
									signingStatus: "pre_signed",
									signedAt: "2026-11-06",
								},
						],
					},
				}),
				],
			})}
			isEnp
		/>
	)

		expect(screen.getByText("2 of 3 already signed")).toBeVisible()
		expect(screen.getByText("Mixed")).toBeVisible()
		expect(screen.getByText("IEN")).toBeVisible()
		expect(screen.getByText("₱130")).toBeVisible()
		expect(screen.queryByText("Luke Client")).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: /View signers/i }))
		expect(screen.getByText("Luke Client")).toBeVisible()
		expect(screen.getByText("Unsigned")).toBeVisible()
		expect(screen.getAllByText("Pre-signed")).toHaveLength(2)

		await user.click(screen.getByRole("button", { name: "Review spa.pdf" }))
		expect(screen.getByRole("dialog")).toHaveTextContent("spa.pdf")
	})
})

describe("DocumentReviewCard — Certified True Copy (RON-154)", () => {
	const ctc = {
		stage: "under_review",
		referenceNo: "CTC-20261129-ABCDEF",
		registryActId: "act-1",
		supportingFiles: {
			validIdFileObjectId: "id-1",
			actingOnBehalf: false,
			authorityFileObjectId: null,
			principalCopyFileObjectId: null,
		},
	} as unknown as DocumentReviewRequest["ctc"]

	it("never offers the booking Send quote on a CTC", () => {
		for (const status of ["pending", "quote_sent"] as const) {
			const { unmount } = render(
				<DocumentReviewCard
					request={request({ status, ctc })}
					isEnp
					viewerUserId="enp_123"
					onSendQuote={vi.fn()}
				/>
			)
			expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument()
			unmount()
		}
	})

	it("lets only the originating ENP decide; a secretary or other ENP-role viewer sees status only", () => {
		const { unmount } = render(
			<DocumentReviewCard request={request({ ctc })} isEnp viewerUserId="enp_123" />
		)
		expect(screen.getByTestId("ctc-decision-panel")).toHaveAttribute("data-assigned", "true")
		unmount()
		render(<DocumentReviewCard request={request({ ctc })} isEnp viewerUserId="secretary_9" />)
		expect(screen.getByTestId("ctc-decision-panel")).toHaveAttribute("data-assigned", "false")
	})
})
