import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { ClientTransactionsContent } from "./client-transactions-content"

const nav = vi.hoisted(() => ({
	replace: vi.fn(),
	searchParams: new URLSearchParams(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
	usePathname: () => "/transactions",
	useSearchParams: () => nav.searchParams,
}))

/** The bar is the subject; everything it sits above is scenery. */
vi.mock("@/services/orpc/client", async importOriginal => {
	const actual = await importOriginal()
	return { ...actual, orpcClient: {} }
})
vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAllMeetingRecordingsQuery: () => ({
		data: [],
		isPending: false,
		isError: false,
		dataUpdatedAt: 0,
	}),
}))
vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useCancelDocumentReviewRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock("./transaction-directories", () => ({
	FindLawyerDirectory: () => <div>lawyer directory</div>,
	FindNotaryDirectory: () => <div>notary directory</div>,
}))
vi.mock("./transactions-calendar", () => ({ TransactionsCalendar: () => null }))
vi.mock("./book-notarization-booking-quotes", () => ({
	BookNotarizationBookingQuotes: () => null,
}))
vi.mock("./book-notarization-page-actions", () => ({
	BookNotarizationPageActions: () => null,
}))
vi.mock("@/features/appointments/components/principal-ien-signing-content", () => ({
	PrincipalIenSigningContent: () => null,
}))
vi.mock("@/features/appointments/components/client-cancel-appointment-button", () => ({
	ClientCancelAppointmentButton: () => null,
}))
vi.mock("@/features/appointments/components/appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: ({
		appointmentId,
		onAvailableChange,
	}: {
		appointmentId: string
		onAvailableChange?: (available: boolean) => void
	}) => {
		React.useEffect(() => {
			onAvailableChange?.(true)
		}, [onAvailableChange])
		return <div data-testid={`payment-receipt-${appointmentId}`}>Payment receipt</div>
	},
}))
vi.mock("@/features/document-review/components/landing-upload-resume-handler", () => ({
	LandingUploadResumeHandler: () => null,
}))
vi.mock("@/features/guided-tours/components/principal-book-notarization-guides-menu", () => ({
	PrincipalBookNotarizationGuidesMenu: () => null,
}))
vi.mock("@/features/guided-tours/components/ren-principal-session-demo", () => ({
	RenPrincipalSessionDemo: () => null,
}))

function renderBar(appointments: Appointment[] = []) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(
		<QueryClientProvider client={client}>
			<ClientTransactionsContent
				appointments={appointments}
				uploads={[]}
				loading={false}
				pendingPrincipalCount={0}
				viewerId="client_1"
				onViewDetails={vi.fn()}
			/>
		</QueryClientProvider>
	)
}

describe("client transaction cards keep the flat accent shell and the current copy", () => {
	it("drops the thick rails and keeps the legal copy word for word", () => {
		renderBar()
		expect(screen.getByText("Payment Policy")).toBeVisible()
		expect(
			screen.getByText(
				"Full payment is required before any notarization or online legal consultation can be scheduled or confirmed. For approved ENP Send Bill arrangements or Company Enterprise Account transactions, please coordinate with your ENP or company representative before your scheduled session."
			)
		).toBeVisible()
		expect(screen.getByText("Cancellation Policy")).toBeVisible()
		expect(
			screen.getAllByText(
				"Once payment has been made, the platform fee and applicable eDST fees are non-refundable. Notarial service fees are also non-refundable; however, you may reschedule your appointment or choose another service offered by your ENP and apply your payment toward the new booking. Check the Payment Instructions & Policy of the ENP when you Review Quote."
			).length
		).toBeGreaterThan(0)
		expect(
			screen.queryByText(/first cancellation you make during a notarization session is free/i)
		).not.toBeInTheDocument()
		expect(screen.getByText("Need to cancel or reschedule?")).toBeVisible()
		expect(screen.getByRole("button", { name: "Learn more" })).toBeVisible()
		expect(screen.getByRole("heading", { name: "Start a New Notarization" })).toBeVisible()
		expect(screen.getByRole("heading", { name: "Choose a Notary" })).toBeVisible()
		expect(
			screen.getByText("Upload your document and schedule a session with an ENP.")
		).toBeVisible()
		expect(
			screen.getByText("Browse Supreme Court commissioned ENPs and book with the one you pick.")
		).toBeVisible()
		expect(document.body.innerHTML).not.toContain("border-l-4")
		expect(document.body.innerHTML).toContain("flat-surface")
	})
})

describe("the Transactions bar separates filters from actions", () => {
	it("only the three record filters are tabs", () => {
		renderBar()
		expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual([
			"All Transactions",
			"Notarizations",
			"Consultations",
		])
	})

	it("opening a booking directory is a button, not a fourth tab", () => {
		renderBar()
		// These replace the page body rather than filtering the list, so announcing them as
		// tabs told a screen reader "tab 4 of 5" about what is really a link to another view.
		for (const name of ["Book a Notarization", "Book a Consultation"]) {
			const action = screen.getByRole("button", { name })
			expect(action).toBeInTheDocument()
			expect(action).not.toHaveAttribute("role", "tab")
			expect(action).not.toHaveAttribute("aria-selected")
		}
	})

	it("names the service rather than the person, because the consultation directory lists both", () => {
		renderBar()
		expect(screen.queryByRole("button", { name: /find a lawyer/i })).not.toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: /find a notary/i })).not.toBeInTheDocument()
	})
})

describe("completed client transactions show a payment receipt", () => {
	it("offers Payment receipt and View Details from the Actions kebab for ended appointments", () => {
		renderBar([
			{
				id: "apt_ended",
				title: "Deed of Sale",
				status: "ended",
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				enbSigningStatus: "completed",
				enpName: "Atty. Santos",
				scheduledAt: "2026-10-21T02:00:00.000Z",
				quoteTotalPhp: 600,
				quoteExternalPaidFeePhp: null,
			} as Appointment,
		])

		// List and card layouts both mount the controlled receipt host + kebab.
		expect(screen.getAllByTestId("payment-receipt-apt_ended").length).toBeGreaterThan(0)
		const kebabs = screen.getAllByRole("button", { name: /^Actions for / })
		expect(kebabs.length).toBeGreaterThan(0)
		fireEvent.click(kebabs[0]!)
		expect(screen.getByRole("menuitem", { name: /view details/i })).toBeInTheDocument()
		expect(screen.getByRole("menuitem", { name: /payment receipt/i })).toBeInTheDocument()
	})
})
