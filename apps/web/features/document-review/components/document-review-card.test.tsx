import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { DocumentReviewCard } from "./document-review-card"

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("./enp-review-document-dialog", () => ({
	EnpReviewDocumentDialog: () => null,
}))

vi.mock("@/features/tokens/components/enp-session-qredit-estimate", () => ({
	useDocumentReviewQreditPreview: () => ({
		insufficientQredits: false,
		preview: null,
		shortfall: 0,
	}),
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
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		signingMode: "live",
		appointmentPurpose: "notarization",
		status: "pending",
		proposedSlots: [],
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
		const r = request()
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
})
