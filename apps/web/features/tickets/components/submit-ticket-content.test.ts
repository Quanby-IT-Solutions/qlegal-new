import { createElement, Fragment, type ReactNode } from "react"
import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SubmitTicketContent } from "@/features/tickets/components/submit-ticket-content"

vi.mock("@/features/tickets/api/tickets.hooks", () => ({
	useMyTicketsQuery: () => ({
		data: {
			items: [
				{
					id: 42,
					ticketCode: "ACCT-42-TICKET",
					category: "account",
					name: "Ada Lovelace",
					email: "ada@example.com",
					subject: "Account access",
					priority: "medium",
					concern: "I need help accessing my account.",
					status: "received",
					authorId: "user-1",
					firstViewedAt: null,
					firstViewedByUserId: null,
					isUnread: true,
					createdAt: new Date("2026-09-01T10:00:00.000Z"),
					updatedAt: new Date("2026-09-01T10:00:00.000Z"),
				},
			],
			total: 1,
		},
		isPending: false,
		isError: false,
		isSuccess: true,
		isFetching: false,
	}),
}))

vi.mock("@/features/tickets/components/submit-ticket-dialog", () => ({
	SubmitTicketDialog: ({ children }: { children: ReactNode }) =>
		createElement(Fragment, null, children),
}))

vi.mock("@/features/tickets/components/user-ticket-detail", () => ({
	UserTicketDetail: () => createElement("aside", null, "Ticket detail"),
}))

describe("SubmitTicketContent", () => {
	it("renders one submit ticket action in the ticket table area", () => {
		render(createElement(SubmitTicketContent))

		expect(screen.getByRole("heading", { name: "Support tickets" })).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Submit ticket" })).toHaveLength(1)
		const tableRegion = screen.getByRole("region", { name: "Submitted tickets" })
		expect(within(tableRegion).getByRole("button", { name: "Submit ticket" })).toBeInTheDocument()
		expect(within(tableRegion).getByRole("table")).toBeInTheDocument()
	})
})
