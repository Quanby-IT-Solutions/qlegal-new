import { createElement, Fragment, type ReactNode } from "react"
import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SubmitTicketContent } from "@/features/tickets/components/submit-ticket-content"

const mocks = vi.hoisted(() => ({
	searchParams: "",
	lastTicketsInput: null as { statusGroup?: string } | null,
	requestedTicketQuery: {
		data: undefined as { id: number; status?: string } | undefined,
		error: { status: 404 } as { status?: number } | null,
		isPending: false,
		isError: true,
		isSuccess: false,
	},
}))

vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams(mocks.searchParams),
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-1" } } }),
	},
}))

vi.mock("@/features/tickets/api/tickets.hooks", () => ({
	useMyTicketsQuery: (input: { statusGroup?: string }) => {
		mocks.lastTicketsInput = input
		return {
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
		}
	},
	useMyTicketQuery: () => mocks.requestedTicketQuery,
	useMyTicketAnalyticsQuery: () => ({
		data: {
			range: { from: "2026-08-16", to: "2026-09-14" },
			totals: { submitted: 2, open: 1, inProgress: 0, resolved: 1, closed: 0 },
			categoryBreakdown: [{ key: "account", count: 2 }],
			statusBreakdown: [
				{ key: "received", count: 1 },
				{ key: "resolved", count: 1 },
			],
			submissionTrend: [{ date: "2026-09-14", submitted: 1 }],
		},
		isPending: false,
		isError: false,
	}),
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

	it("renders one new ticket action in the page header", () => {
		mocks.searchParams = ""
		render(createElement(SubmitTicketContent))

		expect(screen.getByRole("heading", { name: "Support tickets" })).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "New ticket" })).toHaveLength(1)
		expect(screen.getByRole("tab", { name: "Active" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "History" })).toBeInTheDocument()
		expect(mocks.lastTicketsInput?.statusGroup).toBe("active")
		const tableRegion = screen.getByRole("region", { name: "Submitted tickets" })
		expect(within(tableRegion).getByRole("table")).toBeInTheDocument()
		expect(within(tableRegion).getByText("ACCT-42-TICKET")).toBeInTheDocument()
		expect(within(tableRegion).getByText("Account")).toBeInTheDocument()
	})

	it("keeps the ticket workflow visible alongside the support activity summary", () => {
		mocks.searchParams = ""
		render(createElement(SubmitTicketContent))

		expect(screen.getByRole("region", { name: "Your support activity" })).toBeInTheDocument()
		expect(screen.getByText("Awaiting support")).toBeInTheDocument()
		expect(screen.getByRole("region", { name: "Submitted tickets" })).toBeInTheDocument()
	})

	it("opens history when a deep-linked ticket is resolved or closed", () => {
		mocks.searchParams = "ticketId=7"
		mocks.requestedTicketQuery = {
			data: { id: 7, status: "resolved" },
			error: null,
			isPending: false,
			isError: false,
			isSuccess: true,
		}
		render(createElement(SubmitTicketContent))

		expect(mocks.lastTicketsInput?.statusGroup).toBe("history")
		expect(screen.getByText("Ticket detail 7")).toBeInTheDocument()
	})
})
