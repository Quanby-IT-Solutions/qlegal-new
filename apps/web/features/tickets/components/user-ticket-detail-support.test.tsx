import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { UserTicketDetail } from "./user-ticket-detail"

const routerPush = vi.fn()
let ticketQuery: Record<string, unknown>

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: routerPush }),
}))

vi.mock("@/features/tickets/api/tickets.hooks", () => ({
	useMyTicketQuery: () => ticketQuery,
}))

function createTicket(overrides: Record<string, unknown> = {}) {
	return {
		id: 42,
		ticketCode: "TECH-42-TICKET",
		category: "technical",
		name: "Ada Lovelace",
		email: "ada@example.test",
		subject: "Account access",
		priority: "medium",
		concern: "I need help accessing my account.",
		status: "in_progress",
		authorId: "client-1",
		firstViewedAt: null,
		firstViewedByUserId: null,
		isUnread: false,
		timeline: [],
		createdAt: new Date("2026-09-01T10:00:00.000Z"),
		updatedAt: new Date("2026-09-02T10:00:00.000Z"),
		...overrides,
	}
}

describe("UserTicketDetail support handoff", () => {
	beforeEach(() => {
		routerPush.mockReset()
		ticketQuery = { isPending: false, isError: false, data: createTicket(), error: null }
	})

	it("shows Message support only when the server exposes a reachable support conversation", async () => {
		const { rerender } = render(<UserTicketDetail ticketId={42} />)

		expect(screen.queryByRole("button", { name: "Message support" })).not.toBeInTheDocument()

		ticketQuery = {
			isPending: false,
			isError: false,
			data: createTicket({
				hasSupportMessage: true,
				supportConversationId: "support-conversation-1",
				lastSupportMessageAt: "2026-09-03T02:00:00.000Z",
			}),
			error: null,
		}
		rerender(<UserTicketDetail ticketId={42} />)

		const user = userEvent.setup()
		await user.click(screen.getByRole("button", { name: "Message support" }))

		expect(routerPush).toHaveBeenCalledWith("/messages?conversation=support-conversation-1")
	})

	it("keeps Message support hidden when the support reply has no accessible conversation", () => {
		ticketQuery = {
			isPending: false,
			isError: false,
			data: createTicket({ hasSupportMessage: true, supportConversationId: null }),
			error: null,
		}

		render(<UserTicketDetail ticketId={42} />)

		expect(screen.queryByRole("button", { name: "Message support" })).not.toBeInTheDocument()
	})
})
