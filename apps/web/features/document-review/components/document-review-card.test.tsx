import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { DocumentReviewCard } from "./document-review-card"

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}))

// Unmocked, these hooks need a QueryClientProvider. No test here drives payment proof or EDST state.
vi.mock("@/features/edst/api/edst.hooks", () => ({
	useSessionStartBlockedByEdst: () => false,
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useBookingQuotePaymentStatusQuery: () => ({ data: undefined }),
	useSetQuotePaymentDeadlineMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock("@/features/appointments/components/external-payment-review-card", () => ({
	ExternalPaymentReviewCard: () => null,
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

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		documentReviewRequest: {
			key: () => ["document-review"],
		},
	},
	orpcClient: {
		documentReviewRequest: {
			pauseDeckOffer: vi.fn(async () => ({})),
			resumeDeckOffer: vi.fn(async () => ({})),
		},
	},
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

function renderCard(ui: ReactElement) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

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
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		sessionSignerSlots: [],
		uploadLimitMb: 15,
		offersOpenUntil: null,
		offers: [],
		alreadyApprovedByViewer: false,
		viewerBusyWithExclusiveUpload: false,
		respondedAt: null,
		files: [],
		createdAt: "2026-09-04T00:00:00.000Z",
		updatedAt: "2026-09-04T00:00:00.000Z",
		...overrides,
	}
}

describe("DocumentReviewCard", () => {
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
		expect(screen.getByRole("button", { name: "Set payment deadline" })).toBeVisible()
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
		expect(screen.queryByRole("button", { name: "Set payment deadline" })).not.toBeInTheDocument()
	})

	it("shows Approve for open-pool uploads", () => {
		render(
			<DocumentReviewCard
				request={request({ status: "open", enpId: null, enpName: null })}
				isEnp
				onApprove={() => undefined}
			/>
		)

		expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument()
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
		expect(screen.getByRole("button", { name: "Review deed.pdf" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Download deed.pdf" })).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Review deed.pdf" }))
		expect(screen.getByRole("dialog")).toHaveAttribute("data-kyc", "true")
		expect(screen.getByRole("dialog")).toHaveTextContent("deed.pdf")
		expect(screen.getByRole("link", { name: "View details" })).toHaveAttribute(
			"href",
			"/upload-document/review_123"
		)
		expect(screen.getByText("Client note:")).toBeInTheDocument()
		expect(screen.getByText("TEST")).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "QChat" }))
		expect(onMessageClient).toHaveBeenCalledTimes(1)
		fireEvent.click(screen.getByRole("button", { name: "Approve" }))
		expect(onApprove).toHaveBeenCalledWith("review_123")
	})

	it("shows the three-minute deck turn and freezes it while a document is open", () => {
		renderCard(
			<DocumentReviewCard
				request={request({
					status: "open",
					enpId: null,
					enpName: null,
					deckOfferedToViewer: true,
					deckOfferExpiresAt: new Date(Date.now() + 125_000).toISOString(),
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
			/>
		)

		expect(screen.getByText(/Your turn — \d+:\d+ left/)).toBeInTheDocument()
		expect(
			screen.getByText("Review pauses your turn clock until you close the document.")
		).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Review deed.pdf" }))
		expect(screen.getByText(/Your turn — paused at \d+:\d+/)).toBeInTheDocument()
	})

	it("keeps a paused deck turn frozen when the document is already closed", () => {
		renderCard(
			<DocumentReviewCard
				request={request({
					status: "open",
					enpId: null,
					enpName: null,
					deckOfferedToViewer: true,
					deckOfferPausedRemainingMs: 125_000,
				})}
				isEnp
			/>
		)

		expect(screen.getByText("Your turn — paused at 2:05")).toBeInTheDocument()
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

	it("reads the reason off either field for the legacy terminal statuses", () => {
		// Rows from before uploads returned to the pool carry their reason in whichever of
		// the two columns the path of the day wrote to, and read as Cancelled either way.
		const { unmount } = render(
			<DocumentReviewCard
				request={request({ status: "declined", declineReason: "Too expensive." })}
			/>
		)
		expect(screen.getByText("Cancelled")).toBeInTheDocument()
		expect(screen.getByText("Too expensive.")).toBeInTheDocument()
		expect(screen.queryByText("Quote declined")).not.toBeInTheDocument()
		unmount()

		render(
			<DocumentReviewCard
				request={request({ status: "rejected", rejectionReason: "Not a notarizable document." })}
			/>
		)
		expect(screen.getByText("Cancelled")).toBeInTheDocument()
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

	it("asks the client to accept or deny the notary before a quote", () => {
		const onAcceptEnp = vi.fn()
		const onDenyEnp = vi.fn()
		render(
			<DocumentReviewCard
				request={request({ status: "pending" })}
				isEnp={false}
				onAcceptEnp={onAcceptEnp}
				onDenyEnp={onDenyEnp}
			/>
		)

		fireEvent.click(screen.getByRole("button", { name: "Accept notary" }))
		expect(onAcceptEnp).toHaveBeenCalledWith("review_123")
		expect(screen.getByRole("button", { name: "Deny notary" })).toBeInTheDocument()
		expect(screen.getByText(/Accept or deny this notary/)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument()
	})

	it("hides send quote until the client accepts the notary", () => {
		render(
			<DocumentReviewCard
				request={request({ status: "pending" })}
				isEnp
				onSendQuote={vi.fn()}
				onReject={vi.fn()}
			/>
		)

		expect(screen.getByText("Waiting for the client to accept you")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument()
	})

	it("tells a denied notary when they can approve again", () => {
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

		const approve = screen.getByRole("button", { name: "Approve" })
		expect(approve).toBeDisabled()
		expect(approve).toHaveAttribute("title", "You can approve this upload again in 20 minutes")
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
