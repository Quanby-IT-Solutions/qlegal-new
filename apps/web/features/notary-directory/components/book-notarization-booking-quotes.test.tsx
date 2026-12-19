import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BookNotarizationBookingQuotes } from "./book-notarization-booking-quotes"

const state = vi.hoisted(() => ({
	appointments: [] as Array<Record<string, unknown>>,
	reviews: [] as Array<Record<string, unknown>>,
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock("@tanstack/react-query", () => ({
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock("@/services/orpc/client", () => ({
	orpc: {
		appointment: {
			list: { key: () => ["appointment", "list"] },
			get: { key: () => ["appointment", "get"] },
		},
	},
}))
vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentsQuery: () => ({ data: { items: state.appointments }, isLoading: false }),
	selectAppointmentList: (data: unknown) => data,
	useBookingQuotePaymentReturnFromAltPayNet: () => undefined,
}))
vi.mock("@/features/appointments/components/booking-quote-review-dialog", () => ({
	BookingQuoteReviewDialog: () => null,
}))
vi.mock("@/core/components/quote-expiry-countdown", () => ({
	QuoteExpiryCountdown: () => null,
}))
vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: { id: "viewer_1" } }),
}))
vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useDocumentReviewRequestsQuery: () => ({ data: state.reviews }),
}))

const uploadQuote = {
	id: "review_1",
	clientId: "viewer_1",
	enpId: "enp_other",
	enpName: "Other Notary",
	title: "Affidavit of Loss",
	status: "quote_sent",
	quoteAppointmentId: null,
}

const bookingQuote = {
	id: "appt_1",
	clientId: "viewer_1",
	enpId: "enp_booked",
	enpName: "Booked Notary",
	title: "Deed of Sale",
	status: "quote_sent",
	sessionMode: "remote",
	scheduledAt: "2026-12-20T02:00:00.000Z",
	quoteExpiresAt: null,
}

beforeEach(() => {
	state.appointments = []
	state.reviews = []
})

describe("BookNotarizationBookingQuotes upload quotes visibility", () => {
	it("shows 'Upload quotes to review' by default when the viewer has a quoted upload", () => {
		state.reviews = [uploadQuote]
		render(<BookNotarizationBookingQuotes />)
		expect(screen.getByText("Upload quotes to review")).toBeVisible()
		expect(screen.getByText("Affidavit of Loss")).toBeVisible()
	})

	it("shows 'Upload quotes to review' when showUploadQuotes is true", () => {
		state.reviews = [uploadQuote]
		render(<BookNotarizationBookingQuotes showUploadQuotes={true} />)
		expect(screen.getByText("Upload quotes to review")).toBeVisible()
	})

	it("hides 'Upload quotes to review' when showUploadQuotes is false, even with quoted uploads", () => {
		state.reviews = [uploadQuote]
		const { container } = render(<BookNotarizationBookingQuotes showUploadQuotes={false} />)
		expect(screen.queryByText("Upload quotes to review")).not.toBeInTheDocument()
		expect(screen.queryByText("Affidavit of Loss")).not.toBeInTheDocument()
		// Nothing else to review, so no empty wrapper is left behind.
		expect(container).toBeEmptyDOMElement()
	})

	it("still shows 'Booking quotes to review' when showUploadQuotes is false", () => {
		state.reviews = [uploadQuote]
		state.appointments = [bookingQuote]
		render(<BookNotarizationBookingQuotes showUploadQuotes={false} />)
		expect(screen.queryByText("Upload quotes to review")).not.toBeInTheDocument()
		expect(screen.getByText("Booking quotes to review")).toBeVisible()
		expect(screen.getByText(/Deed of Sale/)).toBeVisible()
	})

	it("shows both sections by default", () => {
		state.reviews = [uploadQuote]
		state.appointments = [bookingQuote]
		render(<BookNotarizationBookingQuotes />)
		expect(screen.getByText("Upload quotes to review")).toBeVisible()
		expect(screen.getByText("Booking quotes to review")).toBeVisible()
	})

	it("ignores quoted uploads that belong to another client", () => {
		state.reviews = [{ ...uploadQuote, clientId: "someone_else" }]
		render(<BookNotarizationBookingQuotes />)
		expect(screen.queryByText("Upload quotes to review")).not.toBeInTheDocument()
	})
})
