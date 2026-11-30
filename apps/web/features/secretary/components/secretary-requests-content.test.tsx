import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type {
	SecretaryAppointment,
	SecretaryDocumentReview,
	SecretaryQuicksignProject,
} from "@repo/contracts"

import { DocumentReviewsTable, SecretaryRequestsContent } from "./secretary-requests-content"

const mocks = vi.hoisted(() => ({
	searchParams: "",
	replace: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	usePathname: () => "/secretary/requests",
	useRouter: () => ({ replace: mocks.replace }),
	useSearchParams: () => new URLSearchParams(mocks.searchParams),
}))

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useDocumentReviewRequestQuery: () => ({ data: null }),
}))

vi.mock("@/features/document-review/components/send-review-quote-dialog", () => ({
	SendReviewQuoteDialog: () => null,
}))

vi.mock("@/features/document-review/lib/review-file-actions", () => ({
	downloadReviewFile: vi.fn(),
	openReviewFile: vi.fn(),
}))

vi.mock("@/features/secretary/components/secretary-message-client-button", () => ({
	SecretaryMessageClientButton: () => null,
}))

vi.mock("@/features/secretary/components/secretary-upload-for-client-dialog", () => ({
	SecretaryUploadForClientDialog: () => null,
}))

vi.mock("@/features/appointments/components/external-payment-review-card", () => ({
	ExternalPaymentReviewCard: () => <div>External payment review</div>,
}))

vi.mock("@/features/secretary/lib/secretary-kind-context", () => ({
	useIsEnterpriseSecretary: () => false,
}))

const emptyPage = { items: [], total: 0, limit: 50, offset: 0 }

vi.mock("@/features/secretary/api/secretary.hooks", () => ({
	useSecretaryAssignedEnpsQuery: () => ({
		isPending: false,
		data: [
			{
				id: "enp-1",
				name: "ENP Jane",
				email: "jane@example.com",
				assignmentId: "a1",
				assignedAt: "2026-11-01T00:00:00.000Z",
			},
		],
	}),
	useSecretaryDocumentReviewsQuery: () => ({
		isPending: false,
		isError: false,
		refetch: vi.fn(),
		data: emptyPage,
	}),
	useSecretaryCancelledAppointmentsQuery: () => ({
		isPending: false,
		isError: false,
		refetch: vi.fn(),
		data: emptyPage,
	}),
	useSecretaryAppointmentReassignmentsQuery: () => ({
		isPending: false,
		isError: false,
		refetch: vi.fn(),
		data: emptyPage,
	}),
	useSecretaryAppointmentsQuery: (input: { status?: string }) => {
		if (input.status === "ended") {
			const ended: SecretaryAppointment = {
				id: "apt-ended",
				enpUserId: "enp-1",
				enpName: "ENP Jane",
				clientUserId: "client-1",
				title: "Finished acknowledgment",
				status: "ended",
				scheduledAt: "2026-11-10T10:00:00.000Z",
				durationMinutes: 30,
				sessionMode: "remote",
				notarizationType: "acknowledgment",
				files: [],
				createdAt: "2026-11-09T10:00:00.000Z",
			}
			return {
				isPending: false,
				isError: false,
				refetch: vi.fn(),
				data: { items: [ended], total: 1, limit: 50, offset: 0 },
			}
		}
		return {
			isPending: false,
			isError: false,
			refetch: vi.fn(),
			data: emptyPage,
		}
	},
	useSecretaryQuicksignProjectsQuery: (input: { status?: string }) => {
		if (input.status === "completed") {
			const completed: SecretaryQuicksignProject = {
				id: "qs-1",
				enpUserId: "enp-1",
				enpName: "ENP Jane",
				clientUserId: "client-1",
				title: "Completed IEN affidavit",
				status: "completed",
				signingMode: "live",
				appointmentId: null,
				documentFileObjectId: "file-qs",
				expiresAt: null,
				completedAt: "2026-11-11T12:00:00.000Z",
				createdAt: "2026-11-11T10:00:00.000Z",
				updatedAt: "2026-11-11T12:00:00.000Z",
			}
			return {
				isPending: false,
				isError: false,
				refetch: vi.fn(),
				data: { items: [completed], total: 1, limit: 50, offset: 0 },
			}
		}
		return {
			isPending: false,
			isError: false,
			refetch: vi.fn(),
			data: emptyPage,
		}
	},
}))

const quoteSentRow: SecretaryDocumentReview = {
	id: "rev-1",
	enpUserId: "enp-1",
	enpName: "Alamil org enp",
	clientUserId: "client-1",
	title: "for notary",
	status: "quote_sent",
	notarizationType: "acknowledgment",
	sessionMode: "remote",
	signingMode: "live",
	quoteAppointmentId: "apt_quote",
	files: [{ fileObjectId: "file-1", displayName: "doc.pdf" }],
	createdAt: "2026-11-12T00:57:24.000Z",
	updatedAt: "2026-11-12T00:57:24.000Z",
}

describe("DocumentReviewsTable", () => {
	it("shows retry UI instead of empty copy when the query failed", () => {
		const onRetry = vi.fn()
		render(
			<DocumentReviewsTable
				rows={[]}
				loading={false}
				error
				onRetry={onRetry}
				empty="No quotes waiting on the client."
			/>
		)

		expect(screen.queryByText("No quotes waiting on the client.")).toBeNull()
		expect(screen.getByText("Could not load requests.")).toBeTruthy()
		fireEvent.click(screen.getByRole("button", { name: "Try again" }))
		expect(onRetry).toHaveBeenCalledTimes(1)
	})

	it("shows empty copy for a successful empty quote-sent page", () => {
		render(
			<DocumentReviewsTable
				rows={[]}
				loading={false}
				error={false}
				empty="No quotes waiting on the client."
			/>
		)

		expect(screen.getByText("No quotes waiting on the client.")).toBeTruthy()
		expect(screen.queryByText("Could not load requests.")).toBeNull()
	})

	it("renders loaded quote-sent rows", () => {
		render(
			<DocumentReviewsTable
				rows={[quoteSentRow]}
				loading={false}
				error={false}
				empty="No quotes waiting on the client."
			/>
		)

		expect(screen.getByText("for notary")).toBeTruthy()
		expect(screen.getByText("Alamil org enp")).toBeTruthy()
		expect(screen.queryByText("No quotes waiting on the client.")).toBeNull()
	})

	it("lets a firm secretary open Review payment for a quote-sent row", async () => {
		render(
			<DocumentReviewsTable
				rows={[quoteSentRow]}
				loading={false}
				error={false}
				empty="No quotes waiting on the client."
			/>
		)

		// Review payment lives in the row's Request actions menu.
		await userEvent.click(screen.getByRole("button", { name: "Request actions" }))
		fireEvent.click(await screen.findByRole("menuitem", { name: "Review payment" }))
		expect(await screen.findByText("External payment review")).toBeTruthy()
		expect(screen.getByText(/Confirm or reject the client's proof for for notary/)).toBeTruthy()
	})

	it("hides Review payment when the quote has no appointment shell", async () => {
		render(
			<DocumentReviewsTable
				rows={[{ ...quoteSentRow, quoteAppointmentId: null }]}
				loading={false}
				error={false}
				empty="No quotes waiting on the client."
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "Request actions" }))
		await screen.findAllByRole("menuitem")
		expect(screen.queryByRole("menuitem", { name: "Review payment" })).toBeNull()
	})

	it("keeps Send quote dialog mounted after the actions menu closes", () => {
		const pendingRow: SecretaryDocumentReview = {
			...quoteSentRow,
			id: "rev-pending",
			status: "pending",
			quoteAppointmentId: null,
		}
		render(
			<DocumentReviewsTable
				rows={[pendingRow]}
				loading={false}
				error={false}
				empty="No pending reviews."
			/>
		)

		fireEvent.click(screen.getByRole("button", { name: "Request actions" }))
		fireEvent.click(screen.getByRole("menuitem", { name: "Send quote" }))
		// Menu should close on item click; dialog state lives beside the menu, not inside it.
		expect(screen.queryByRole("menuitem", { name: "Send quote" })).toBeNull()
	})
})

describe("SecretaryRequestsContent completed view", () => {
	const scrollIntoView = Element.prototype.scrollIntoView

	beforeEach(() => {
		mocks.searchParams = "view=completed"
		mocks.replace.mockReset()
		// cmdk EnpFilter in the Filters dialog calls scrollIntoView; jsdom does not implement it.
		Element.prototype.scrollIntoView = vi.fn()
	})

	afterEach(() => {
		Element.prototype.scrollIntoView = scrollIntoView
	})

	it("lists ended appointments and completed IEN sessions", async () => {
		render(<SecretaryRequestsContent />)

		// The status picker lives in the Filters dialog; Completed is the selected view.
		await userEvent.click(screen.getByRole("button", { name: /Filters/ }))
		expect(await screen.findByRole("button", { name: /Completed/ })).toHaveAttribute(
			"aria-pressed",
			"true"
		)
		expect(screen.getByText("Ended appointments")).toBeTruthy()
		expect(screen.getByText("Finished acknowledgment")).toBeTruthy()
		expect(screen.getByText("Completed IEN sessions")).toBeTruthy()
		expect(screen.getByText("Completed IEN affidavit")).toBeTruthy()
	})
})
