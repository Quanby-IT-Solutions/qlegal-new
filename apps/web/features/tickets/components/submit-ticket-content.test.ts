import { createElement, Fragment, type ReactNode } from "react"
import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SubmitTicketContent } from "@/features/tickets/components/submit-ticket-content"

const mocks = vi.hoisted(() => ({
	searchParams: "",
	requestedTicketQuery: {
		data: undefined,
		error: { status: 404 },
		isPending: false,
		isError: true,
		isSuccess: false,
	},
}))

vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams(mocks.searchParams),
}))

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
				{
					id: 7,
					ticketCode: "LEGAL-7-TICKET",
					category: "legal",
					name: "Ada Lovelace",
					email: "ada@example.com",
					subject: "Contract question",
					priority: "medium",
					concern: "I need help with a contract.",
					status: "received",
					authorId: "user-1",
					firstViewedAt: null,
					firstViewedByUserId: null,
					isUnread: true,
					createdAt: new Date("2026-09-01T11:00:00.000Z"),
					updatedAt: new Date("2026-09-01T11:00:00.000Z"),
				},
			],
			total: 2,
		},
		isPending: false,
		isError: false,
		isSuccess: true,
		isFetching: false,
	}),
	useMyTicketQuery: () => mocks.requestedTicketQuery,
}))

vi.mock("@/features/tickets/components/submit-ticket-dialog", () => ({
	SubmitTicketDialog: ({ children }: { children: ReactNode }) =>
		createElement(Fragment, null, children),
}))

vi.mock("@/features/tickets/components/user-ticket-detail", () => ({
	UserTicketDetail: ({ ticketId }: { ticketId: number | null }) =>
		createElement("aside", null, `Ticket detail ${ticketId ?? "none"}`),
}))

describe("SubmitTicketContent", () => {
	it("selects an owned ticket requested by a ticketId deep link", () => {
		mocks.searchParams = "ticketId=7"
		mocks.requestedTicketQuery = {
			data: { id: 7 },
			error: null,
			isPending: false,
			isError: false,
			isSuccess: true,
		}
		render(createElement(SubmitTicketContent))

		expect(screen.getByText("Ticket detail 7")).toBeInTheDocument()
	})

	it("selects an owned deep-linked ticket outside the loaded list page", () => {
		mocks.searchParams = "ticketId=99"
		mocks.requestedTicketQuery = {
			data: { id: 99 },
			error: null,
			isPending: false,
			isError: false,
			isSuccess: true,
		}
		render(createElement(SubmitTicketContent))

		expect(screen.getByText("Ticket detail 99")).toBeInTheDocument()
	})

	it("falls back to the first owned ticket for invalid or foreign deep-link ids", () => {
		mocks.searchParams = "ticketId=999"
		mocks.requestedTicketQuery = {
			data: undefined,
			error: { status: 404 },
			isPending: false,
			isError: true,
			isSuccess: false,
		}
		const { rerender } = render(createElement(SubmitTicketContent))

		expect(screen.getByText("Ticket detail 42")).toBeInTheDocument()

		mocks.searchParams = "ticketId=not-a-ticket"
		rerender(createElement(SubmitTicketContent))

		expect(screen.getByText("Ticket detail 42")).toBeInTheDocument()
	})

	it("renders one submit ticket action in the ticket table area", () => {
		mocks.searchParams = ""
		render(createElement(SubmitTicketContent))

		expect(screen.getByRole("heading", { name: "Support tickets" })).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Submit ticket" })).toHaveLength(1)
		const tableRegion = screen.getByRole("region", { name: "Submitted tickets" })
		expect(within(tableRegion).getByRole("button", { name: "Submit ticket" })).toBeInTheDocument()
		expect(within(tableRegion).getByRole("table")).toBeInTheDocument()
		expect(within(tableRegion).getByText("ACCT-42-TICKET")).toBeInTheDocument()
		expect(within(tableRegion).getByText("Account")).toBeInTheDocument()
	})
})
