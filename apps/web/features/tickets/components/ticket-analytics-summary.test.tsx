import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { TicketAnalyticsSummary } from "./ticket-analytics-summary"

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		useSession: () => ({ data: { user: { id: "user-1" } } }),
	},
}))

vi.mock("@/features/tickets/api/tickets.hooks", () => ({
	useMyTicketAnalyticsQuery: () => ({
		data: {
			range: { from: "2026-08-16", to: "2026-09-14" },
			totals: { submitted: 1, open: 1, inProgress: 0, resolved: 0, closed: 0 },
			categoryBreakdown: [{ key: "account", count: 1 }],
			statusBreakdown: [{ key: "received", count: 1 }],
			submissionTrend: [{ date: "2026-09-14", submitted: 1 }],
		},
		isPending: false,
		isError: false,
	}),
}))

describe("TicketAnalyticsSummary", () => {
	it("keeps UTC trend days unchanged for users west of UTC", () => {
		render(<TicketAnalyticsSummary />)

		expect(screen.getByRole("table", { name: "Your recent ticket volume" })).toHaveTextContent(
			"Sep 14"
		)
	})
})
