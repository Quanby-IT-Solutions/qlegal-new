import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ClientPendingQuoteCountdown } from "./client-pending-quote-countdown"

const reviewRows = vi.hoisted(() => ({ value: [] as unknown[] }))
const paymentStatus = vi.hoisted(() => ({ value: undefined as unknown }))
const viewport = vi.hoisted(() => ({ mobile: false }))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => viewport.mobile,
}))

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
	useBookingQuotePaymentStatusQuery: () => ({ data: paymentStatus.value }),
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
		paymentStatus.value = undefined
		viewport.mobile = false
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

	describe("ENP payment rejection", () => {
		const rejected = (reason: string | null) => ({
			externalPayment: { proofStatus: "rejected", rejectionReason: reason },
		})

		function renderCountdown() {
			render(
				<QueryClientProvider client={new QueryClient()}>
					<ClientPendingQuoteCountdown />
				</QueryClientProvider>
			)
		}

		it("shows the rejection and its reason in the card on phones", () => {
			viewport.mobile = true
			paymentStatus.value = rejected("  Wrong reference number  ")
			renderCountdown()

			const alert = screen.getByRole("alert")
			expect(alert).toHaveTextContent("The ENP rejected your payment")
			expect(alert).toHaveTextContent("Wrong reference number")
		})

		it("omits the description when the ENP gave no reason", () => {
			viewport.mobile = true
			paymentStatus.value = rejected(null)
			renderCountdown()

			expect(screen.getByRole("alert")).toHaveTextContent(/^The ENP rejected your payment$/)
		})

		it("adds nothing on desktop", () => {
			paymentStatus.value = rejected("Wrong reference number")
			renderCountdown()

			expect(screen.queryByRole("alert")).not.toBeInTheDocument()
		})

		it("adds nothing on phones unless the proof was rejected", () => {
			viewport.mobile = true
			paymentStatus.value = { externalPayment: { proofStatus: "submitted" } }
			renderCountdown()

			expect(screen.queryByRole("alert")).not.toBeInTheDocument()
		})
	})
})
