import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { TicketingTicket } from "@/features/ticketing/lib/ticketing"
import { TicketingPage } from "@/features/ticketing/page"

const mocks = vi.hoisted(() => ({
	resolveEdit: vi.fn(),
	ticketsQuery: vi.fn(),
}))

vi.mock("@/features/ticketing/api/ticketing.hooks", () => ({
	useResolveTicketingEditMutation: () => ({
		mutateAsync: mocks.resolveEdit,
	}),
	useTicketingTicketsQuery: () => mocks.ticketsQuery(),
}))

vi.mock("@/features/ticketing/components/ticketing-table", () => ({
	TicketingTable: ({
		tickets,
		onEdit,
		onView,
	}: {
		tickets: TicketingTicket[]
		onEdit: (ticket: TicketingTicket) => void
		onView: (ticket: TicketingTicket) => void
	}) => (
		<div>
			<button type="button" onClick={() => onEdit(tickets[0]!)}>
				Edit ticket
			</button>
			<button type="button" onClick={() => onView(tickets[0]!)}>
				View ticket
			</button>
		</div>
	),
}))

vi.mock("@/features/ticketing/components/ticketing-ticket-dialog", () => ({
	TicketingTicketDialog: ({ ticket }: { ticket?: TicketingTicket }) => (
		<div data-testid={ticket ? "simple-ticket-editor" : "create-ticket-editor"}>
			{ticket ? `Editing ${ticket.title}` : "Creating ticket"}
		</div>
	),
}))

vi.mock("@/features/ticketing/components/ticketing-details-dialog", () => ({
	TicketingDetailsDialog: ({
		ticket,
		initialEditing,
	}: {
		ticket: TicketingTicket
		initialEditing?: boolean
	}) => (
		<div data-testid="ticket-details-dialog">
			{initialEditing ? `Inline editing ${ticket.title}` : `Viewing ${ticket.title}`}
		</div>
	),
}))

const ticket: TicketingTicket = {
	id: "ticket-42",
	ticketNumber: 42,
	title: "Cannot notarize document",
	description: "The notarization flow stops before signing.",
	status: "pending",
	priority: "normal",
	category: "Notarization",
	department: "Legal",
	location: "Manila",
	dueDate: null,
	requesterId: "requester-1",
	assigneeId: null,
	requesterName: "Ticketing requester",
	assigneeName: null,
	createdAt: "2026-08-17T01:00:00.000Z",
	updatedAt: "2026-08-17T01:00:00.000Z",
}

const latestTicket: TicketingTicket = {
	...ticket,
	title: "Cannot notarize updated document",
	updatedAt: "2026-08-17T03:00:00.000Z",
}

function deferred<T>() {
	let resolve!: (value: T) => void
	const promise = new Promise<T>(resolvePromise => {
		resolve = resolvePromise
	})
	return { promise, resolve }
}

describe("TicketingPage conditional editor", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.ticketsQuery.mockReturnValue({
			data: {
				project: { id: "project-1", code: "QLEGAL", title: "QLegal" },
				tickets: [ticket],
			},
			error: null,
			isError: false,
			isFetching: false,
			isPending: false,
			refetch: vi.fn(),
		})
	})

	it("opens the view-style inline editor even when the ticket has no comments", async () => {
		const user = userEvent.setup()
		mocks.resolveEdit.mockResolvedValue({ ticket: latestTicket })

		render(<TicketingPage />)
		await user.click(screen.getByRole("button", { name: "Edit ticket" }))

		expect(await screen.findByTestId("ticket-details-dialog")).toHaveTextContent(
			"Inline editing Cannot notarize updated document"
		)
		expect(mocks.resolveEdit).toHaveBeenCalledWith(ticket.id)
	})

	it("ignores an older same-ticket lookup after Edit is reopened", async () => {
		const user = userEvent.setup()
		const firstRequest = deferred<{ ticket: TicketingTicket }>()
		const secondRequest = deferred<{ ticket: TicketingTicket }>()
		mocks.resolveEdit
			.mockReturnValueOnce(firstRequest.promise)
			.mockReturnValueOnce(secondRequest.promise)

		render(<TicketingPage />)
		await user.click(screen.getByRole("button", { name: "Edit ticket" }))
		await user.click(screen.getByRole("button", { name: "Cancel" }))
		await user.click(screen.getByRole("button", { name: "Edit ticket" }))

		await act(async () => {
			firstRequest.resolve({ ticket })
			await firstRequest.promise
		})
		expect(screen.getByText("Loading the latest ticket…")).toBeInTheDocument()

		await act(async () => {
			secondRequest.resolve({
				ticket: latestTicket,
			})
			await secondRequest.promise
		})

		expect(await screen.findByTestId("ticket-details-dialog")).toHaveTextContent(
			"Inline editing Cannot notarize updated document"
		)
	})
})
