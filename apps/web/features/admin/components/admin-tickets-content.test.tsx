import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AdminTicketsContent } from "./admin-tickets-content"

const ticketsQuery = vi.hoisted(() => ({
	data: {
		items: [
			{
				id: 1,
				ticketCode: "ACCT-1-TICKET",
				category: "account",
				name: "Ada Lovelace",
				email: "ada@example.test",
				subject: "Account issue",
				priority: "medium",
				concern: "I need help.",
				status: "received",
				authorId: "user-1",
				firstViewedAt: null,
				firstViewedByUserId: null,
				isUnread: true,
				createdAt: "2026-09-14T00:00:00.000Z",
				updatedAt: "2026-09-14T00:00:00.000Z",
			},
			{
				id: 2,
				ticketCode: "AUTH-2-TICKET",
				category: "auth",
				name: "Grace Hopper",
				email: "grace@example.test",
				subject: "Login issue",
				priority: "high",
				concern: "I cannot log in.",
				status: "in_progress",
				authorId: "user-2",
				firstViewedAt: "2026-09-14T00:00:00.000Z",
				firstViewedByUserId: "admin-1",
				isUnread: false,
				createdAt: "2026-09-14T00:00:00.000Z",
				updatedAt: "2026-09-14T00:00:00.000Z",
			},
			{
				id: 3,
				ticketCode: "OTHER-3-TICKET",
				category: "other",
				name: "Katherine Johnson",
				email: "katherine@example.test",
				subject: "General question",
				priority: "low",
				concern: "I have a question.",
				status: "resolved",
				authorId: "user-3",
				firstViewedAt: "2026-09-14T00:00:00.000Z",
				firstViewedByUserId: "admin-1",
				isUnread: false,
				createdAt: "2026-09-14T00:00:00.000Z",
				updatedAt: "2026-09-14T00:00:00.000Z",
			},
			{
				id: 4,
				ticketCode: "BILL-4-TICKET",
				category: "payment",
				name: "Alan Turing",
				email: "alan@example.test",
				subject: "Billing question",
				priority: "medium",
				concern: "I need help with billing.",
				status: "closed",
				authorId: "user-4",
				firstViewedAt: "2026-09-14T00:00:00.000Z",
				firstViewedByUserId: "admin-1",
				isUnread: false,
				createdAt: "2026-09-14T00:00:00.000Z",
				updatedAt: "2026-09-14T00:00:00.000Z",
			},
		],
		total: 4,
		statusCounts: { received: 4, inProgress: 3, resolved: 2, closed: 1 },
	},
	isPending: false,
	isError: false,
	isFetching: false,
}))

const analyticsQuery = vi.hoisted(() => ({
	data: {
		range: { from: "2026-08-17", to: "2026-09-15" },
		totals: { submitted: 6, unread: 3, open: 2, inProgress: 3, resolved: 1, closed: 0 },
		timing: {
			responseRate: 50,
			averageFirstResponseMinutes: 12,
			averageResolutionMinutes: 180,
		},
		categoryBreakdown: [{ key: "other", count: 3 }],
		statusBreakdown: [
			{ key: "received", count: 2 },
			{ key: "in_progress", count: 3 },
			{ key: "resolved", count: 1 },
		],
		trend: [
			{ date: "2026-09-09", submitted: 0, resolved: 0 },
			{ date: "2026-09-10", submitted: 2, resolved: 0 },
			{ date: "2026-09-11", submitted: 0, resolved: 0 },
			{ date: "2026-09-12", submitted: 0, resolved: 0 },
			{ date: "2026-09-13", submitted: 0, resolved: 0 },
			{ date: "2026-09-14", submitted: 1, resolved: 0 },
			{ date: "2026-09-15", submitted: 3, resolved: 1 },
		],
	},
	isPending: false,
	isError: false,
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/features/admin/api/admin.hooks", () => ({
	useAdminTicketsQuery: () => ticketsQuery,
	useAdminTicketAnalyticsQuery: () => analyticsQuery,
	useMarkAdminTicketViewedMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
}))

describe("AdminTicketsContent", () => {
	it("shows the current count for each support ticket status", () => {
		render(<AdminTicketsContent />)

		expect(screen.getByRole("heading", { name: "Support tickets" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "Active" })).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "History" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Ticket" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Reporter" })).toBeInTheDocument()
		expect(screen.queryByRole("columnheader", { name: "Subject" })).not.toBeInTheDocument()
		const summary = screen.getByRole("region", { name: "Support ticket status summary" })
		expect(summary).toHaveTextContent("Received")
		expect(summary).toHaveTextContent("4")
		expect(summary).toHaveTextContent("In progress")
		expect(summary).toHaveTextContent("3")
		expect(summary).toHaveTextContent("Resolved")
		expect(summary).toHaveTextContent("2")
		expect(summary).toHaveTextContent("Closed")
		expect(summary).toHaveTextContent("1")
		expect(screen.getByRole("button", { name: "Reset filters" })).toBeInTheDocument()
	})

	it("uses a distinct status tone for every ticket status", () => {
		render(<AdminTicketsContent />)

		expect(screen.getByTestId("ticket-status-received")).toHaveClass("text-violet-700")
		expect(screen.getByTestId("ticket-status-in_progress")).toHaveClass("text-primary")
		expect(screen.getByTestId("ticket-status-resolved")).toHaveClass("text-emerald-700")
		expect(screen.getByTestId("ticket-status-closed")).toHaveClass("text-stone-700")
	})

	it("shows recent volume and status breakdown panels from analytics data", () => {
		render(<AdminTicketsContent />)

		expect(screen.getByRole("region", { name: "Recent ticket volume" })).toHaveTextContent("6")
		expect(screen.getByRole("region", { name: "Ticket status breakdown" })).toHaveTextContent(
			"In progress"
		)
		expect(screen.getByRole("region", { name: "Ticket status breakdown" })).toHaveTextContent("3")
	})
})
