import type { PropsWithChildren, ReactNode } from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TicketingDetailsDialog } from "@/features/ticketing/components/ticketing-details-dialog"
import type { TicketingComment, TicketingTicket } from "@/features/ticketing/lib/ticketing"

const mocks = vi.hoisted(() => ({
	attachmentsQuery: vi.fn(),
	commentsQuery: vi.fn(),
	commentsRefetch: vi.fn(),
	detailsQuery: vi.fn(),
	detailsRefetch: vi.fn(),
	updateTicket: vi.fn(),
	uploadAttachments: vi.fn(),
}))

vi.mock("@/features/ticketing/api/ticketing.hooks", () => ({
	useTicketingAttachmentsQuery: () => mocks.attachmentsQuery(),
	useTicketingCommentsQuery: () => mocks.commentsQuery(),
	useTicketingTicketQuery: () => mocks.detailsQuery(),
	useUpdateTicketingTicketMutation: () => ({
		isPending: false,
		mutateAsync: mocks.updateTicket,
	}),
	useUploadTicketingAttachmentsMutation: () => ({
		isPending: false,
		mutateAsync: mocks.uploadAttachments,
	}),
}))

vi.mock("@/features/ticketing/components/ticketing-conversation", () => ({
	TicketingConversation: () => <div data-testid="ticket-conversation">Conversation contents</div>,
}))

vi.mock("@/features/ticketing/components/ticketing-badges", () => ({
	TicketingPriorityBadge: () => <span>Normal priority</span>,
	TicketingStatusBadge: () => <span>Pending status</span>,
}))

vi.mock("@/core/components/ui/dialog", () => ({
	Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
		open ? <div>{children}</div> : null,
	DialogContent: ({ children }: PropsWithChildren) => <section>{children}</section>,
	DialogDescription: ({ children }: PropsWithChildren) => <p>{children}</p>,
	DialogFooter: ({ children }: PropsWithChildren) => <footer>{children}</footer>,
	DialogHeader: ({ children }: PropsWithChildren) => <header>{children}</header>,
	DialogTitle: ({ children }: PropsWithChildren) => <h2>{children}</h2>,
}))

vi.mock("@/core/components/ui/select", () => ({
	Select: ({ children }: PropsWithChildren) => <div>{children}</div>,
	SelectContent: ({ children }: PropsWithChildren) => <div>{children}</div>,
	SelectItem: ({ children }: PropsWithChildren) => <div>{children}</div>,
	SelectTrigger: ({ children, id }: PropsWithChildren<{ id?: string }>) => (
		<button id={id} type="button">
			{children}
		</button>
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

const comment: TicketingComment = {
	id: "comment-1",
	parentCommentId: null,
	authorName: "Support agent",
	body: "We are investigating.",
	createdAt: "2026-08-17T02:00:00.000Z",
}

const latestTicket: TicketingTicket = {
	...ticket,
	title: "Cannot notarize updated document",
	description: "The latest description from the ticketing service.",
	updatedAt: "2026-08-17T03:00:00.000Z",
}

describe("TicketingDetailsDialog Edit behavior", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.detailsQuery.mockReturnValue({
			data: {
				ticket,
				project: { id: "project-1", code: "QLEGAL", title: "QLegal" },
				requester: { id: "requester-1", name: "Ticketing requester" },
				assignee: null,
				history: [],
			},
			error: null,
			isError: false,
			refetch: mocks.detailsRefetch,
		})
		mocks.attachmentsQuery.mockReturnValue({
			data: { attachments: [] },
			error: null,
			isError: false,
			refetch: vi.fn(),
		})
		mocks.commentsQuery.mockReturnValue({
			data: { comments: [] },
			error: null,
			isError: false,
			refetch: mocks.commentsRefetch,
		})
		mocks.detailsRefetch.mockResolvedValue({
			data: {
				ticket,
				project: { id: "project-1", code: "QLEGAL", title: "QLegal" },
				requester: { id: "requester-1", name: "Ticketing requester" },
				assignee: null,
				history: [],
			},
			error: null,
		})
	})

	it("hands a comment-free ticket to the create-style editor", async () => {
		const user = userEvent.setup()
		const onSimpleEdit = vi.fn()
		mocks.commentsRefetch.mockResolvedValue({ data: { comments: [] }, error: null })
		mocks.detailsRefetch.mockResolvedValue({
			data: {
				ticket: latestTicket,
				project: { id: "project-1", code: "QLEGAL", title: "QLegal" },
				requester: { id: "requester-1", name: "Ticketing requester" },
				assignee: null,
				history: [],
			},
			error: null,
		})

		render(
			<TicketingDetailsDialog
				ticket={ticket}
				open
				onOpenChange={vi.fn()}
				onSimpleEdit={onSimpleEdit}
			/>
		)
		await user.click(screen.getByRole("button", { name: "Edit" }))

		expect(onSimpleEdit).toHaveBeenCalledWith(latestTicket)
		expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument()
	})

	it("edits in the details layout when the ticket has comments", async () => {
		const user = userEvent.setup()
		const onSimpleEdit = vi.fn()
		mocks.commentsRefetch.mockResolvedValue({
			data: { comments: [comment] },
			error: null,
		})

		render(
			<TicketingDetailsDialog
				ticket={ticket}
				open
				onOpenChange={vi.fn()}
				onSimpleEdit={onSimpleEdit}
			/>
		)
		await user.click(screen.getByRole("button", { name: "Edit" }))

		expect(await screen.findByRole("button", { name: "Save changes" })).toBeInTheDocument()
		expect(screen.getByLabelText("Title")).toHaveValue(ticket.title)
		expect(screen.getByTestId("ticket-conversation")).toBeInTheDocument()
		expect(onSimpleEdit).not.toHaveBeenCalled()
	})

	it("submits the inline editor form and sends the complete mutation payload", async () => {
		const user = userEvent.setup()
		const updatedTitle = "Notarization signing still fails"
		mocks.updateTicket.mockResolvedValue({
			ticket: { ...ticket, title: updatedTitle },
		})

		render(
			<TicketingDetailsDialog
				ticket={ticket}
				open
				initialEditing
				onOpenChange={vi.fn()}
				onSimpleEdit={vi.fn()}
			/>
		)

		const titleInput = screen.getByLabelText("Title")
		await user.clear(titleInput)
		await user.type(titleInput, updatedTitle)
		await user.click(screen.getByRole("button", { name: "Save changes" }))

		await waitFor(() => {
			expect(mocks.updateTicket).toHaveBeenCalledWith({
				ticketId: ticket.id,
				title: updatedTitle,
				description: ticket.description,
				priority: ticket.priority,
				category: ticket.category,
				department: ticket.department,
				location: ticket.location,
				dueDate: "",
			})
		})
		expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument()
	})
})
