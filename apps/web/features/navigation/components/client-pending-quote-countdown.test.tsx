import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ClientPendingQuoteCountdown } from "./client-pending-quote-countdown"

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		appointment: { key: () => ["appointment"] },
		documentReviewRequest: { key: () => ["document-review"] },
	},
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	selectAppointmentList: (data: { items?: unknown[] } | undefined) => data,
	useAppointmentsQuery: () => ({
		data: {
			items: [
				{
					id: "apt_1",
					title: "Deed of sale",
					status: "quote_sent",
					scheduledAt: "2026-10-30T02:00:00.000Z",
					quoteSentAt: "2026-10-29T00:00:00.000Z",
					quoteExpiresAt: "2026-10-30T00:00:00.000Z",
					quoteTotalPhp: 1500,
					quotePaymentChannel: "altpaynet",
				},
			],
		},
	}),
	useBookingQuotePaymentStatusQuery: () => ({ data: undefined }),
}))

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useDocumentReviewRequestsQuery: () => ({ data: [] }),
}))

vi.mock("@/features/document-review/components/document-review-quote-dialog", () => ({
	DocumentReviewQuoteDialog: () => null,
}))

describe("ClientPendingQuoteCountdown", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-10-29T00:00:00.000Z"))
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("shows the same 24-hour deadline as the on-page timer", () => {
		const queryClient = new QueryClient()
		render(
			<QueryClientProvider client={queryClient}>
				<ClientPendingQuoteCountdown />
			</QueryClientProvider>
		)

		expect(screen.getByRole("complementary", { name: "Pending quote payment" })).toBeVisible()
		expect(screen.getByText("24:00:00")).toBeVisible()
		expect(screen.queryByText("1440:00")).not.toBeInTheDocument()
		expect(screen.queryByText("1d")).not.toBeInTheDocument()
	})
})
