import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ClientPendingQuoteCountdown } from "./client-pending-quote-countdown"

const reviewRows = vi.hoisted(() => ({ value: [] as unknown[] }))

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
	useDocumentReviewRequestsQuery: () => ({ data: reviewRows.value }),
}))

vi.mock("@/features/document-review/components/document-review-quote-dialog", () => ({
	DocumentReviewQuoteDialog: () => <div data-testid="document-review-quote-dialog" />,
}))

describe("ClientPendingQuoteCountdown", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-10-29T00:00:00.000Z"))
	})

	afterEach(() => {
		reviewRows.value = []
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

	it("opens the document review quote when the appointment list only has its approved id", () => {
		reviewRows.value = [
			{
				id: "review_1",
				status: "quote_sent",
				quoteAppointmentId: "quote_apt_1",
				approvedAppointmentId: "apt_1",
				quoteSentAt: "2026-10-29T00:00:00.000Z",
				quoteExpiresAt: "2026-10-30T00:00:00.000Z",
				quoteTotalPhp: 239,
				quotePaymentChannel: "external",
				quoteScheduledAt: "2026-10-30T02:00:00.000Z",
				proposedSlots: [],
			} as never,
		]

		const queryClient = new QueryClient()
		render(
			<QueryClientProvider client={queryClient}>
				<ClientPendingQuoteCountdown />
			</QueryClientProvider>
		)

		fireEvent.click(screen.getByRole("button", { name: "Review and pay" }))
		expect(screen.getByTestId("document-review-quote-dialog")).toBeVisible()
		expect(screen.queryByRole("link", { name: "Review and pay" })).not.toBeInTheDocument()
	})
})
