import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AdminTicketAnalyticsContent } from "./admin-ticket-analytics-content"

const analyticsQuery = vi.hoisted(() => ({
	data: {
		range: { from: "2026-09-01", to: "2026-09-14" },
		totals: { submitted: 8, unread: 2, open: 2, inProgress: 1, resolved: 3, closed: 2 },
		timing: {
			responseRate: 75,
			averageFirstResponseMinutes: 42.5,
			averageResolutionMinutes: 180,
		},
		categoryBreakdown: [{ key: "technical", count: 5 }],
		statusBreakdown: [
			{ key: "received", count: 2 },
			{ key: "resolved", count: 3 },
		],
		trend: [{ date: "2026-09-14", submitted: 2, resolved: 1 }],
	},
	isPending: false,
	isError: false,
}))

vi.mock("@/features/admin/api/admin-ticket-analytics.hooks", () => ({
	useAdminTicketAnalyticsQuery: () => analyticsQuery,
}))

describe("AdminTicketAnalyticsContent", () => {
	it("shows operational metrics and accessible ticket breakdowns", () => {
		render(<AdminTicketAnalyticsContent />)

		expect(screen.getByText("8")).toBeInTheDocument()
		expect(screen.getByText("75%")).toBeInTheDocument()
		expect(screen.getByRole("table", { name: "Tickets by status" })).toBeInTheDocument()
		expect(screen.getByRole("table", { name: "Tickets by category" })).toBeInTheDocument()
		const volumeTrend = screen.getByRole("table", { name: "Ticket volume trend" })
		expect(volumeTrend).toBeInTheDocument()
		expect(volumeTrend).toHaveTextContent("Sep 14")
	})

	it("shows a resolution-only trend when no tickets were submitted in the range", () => {
		const previousData = analyticsQuery.data
		analyticsQuery.data = {
			...previousData,
			totals: { ...previousData.totals, submitted: 0 },
			trend: [{ date: "2026-09-14", submitted: 0, resolved: 1 }],
		}

		try {
			render(<AdminTicketAnalyticsContent />)
			expect(screen.getByRole("table", { name: "Ticket volume trend" })).toHaveTextContent("1")
		} finally {
			analyticsQuery.data = previousData
		}
	})

	it("reports an inverted custom date range", () => {
		render(<AdminTicketAnalyticsContent />)

		fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-09-14" } })
		fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-09-01" } })

		expect(screen.getByRole("alert")).toHaveTextContent("end date must be on or after")
	})
})
