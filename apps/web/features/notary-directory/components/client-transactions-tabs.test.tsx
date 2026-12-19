import * as React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { ClientTransactionsContent } from "./client-transactions-content"

const viewport = vi.hoisted(() => ({ mobile: false }))
vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => viewport.mobile }))

const nav = vi.hoisted(() => ({
	replace: vi.fn(),
	push: vi.fn(),
	searchParams: new URLSearchParams(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: nav.replace, push: nav.push }),
	usePathname: () => "/transactions",
	useSearchParams: () => nav.searchParams,
}))

/** The bar is the subject; everything it sits above is scenery. */
vi.mock("@/services/orpc/client", () => ({ orpc: {}, orpcClient: {} }))
vi.mock("@/features/appointments/components/ien-guest-session-status-card", () => ({
	useGuestInviteSigningStates: () => new Map(),
}))
vi.mock("@/features/appointments/lib/use-booking-client-session-entry", () => ({
	useBookingClientSessionEntry: () => null,
}))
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
vi.mock("@/features/notary-directory/components/transaction-directories", () => ({
	FindLawyerDirectory: () => <div>lawyer directory</div>,
	FindNotaryDirectory: () => <div>notary directory</div>,
}))
vi.mock("@/features/notary-directory/components/transactions-calendar", () => ({
	TransactionsCalendar: () => null,
}))
vi.mock("@/features/notary-directory/components/book-notarization-booking-quotes", () => ({
	BookNotarizationBookingQuotes: () => null,
}))
vi.mock("@/features/notary-directory/components/book-notarization-page-actions", () => ({
	BookNotarizationPageActions: ({
		label,
		showButton = true,
	}: {
		label?: string
		showButton?: boolean
	}) => (showButton === false ? null : <button type="button">{label}</button>),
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
	return render(
		<ClientTransactionsContent
			appointments={appointments}
			uploads={[]}
			loading={false}
			pendingPrincipalCount={0}
			viewerId="client_1"
			onViewDetails={vi.fn()}
		/>
	)
}

describe("client transaction cards keep the flat accent shell and the current copy", () => {
	it("drops the thick rails and keeps the legal copy word for word", () => {
		renderBar()
		expect(screen.getByText("Payment Policy")).toBeVisible()
		expect(
			screen.getByText(
				"Full payment is required before your notarization or consultation can be scheduled or confirmed. For approved Send Bill or Enterprise Account transactions, confirm payment arrangements with your ENP or company representative before the session."
			)
		).toBeVisible()
		expect(screen.getByText("Cancellation Policy")).toBeVisible()
		expect(
			screen.getAllByText(
				"Paid platform fees, applicable eDST, and notarial service fees are non-refundable. You may reschedule or apply your service payment to another booking with the same ENP. Review your ENP's Payment Instructions & Policy in Review Quote."
			).length
		).toBeGreaterThan(0)
		expect(
			screen.queryByText(/first cancellation you make during a notarization session is free/i)
		).not.toBeInTheDocument()
		expect(screen.getByText("Need to cancel or reschedule?")).toBeVisible()
		expect(screen.getByRole("button", { name: /learn more/i })).toBeVisible()
		expect(screen.getByRole("heading", { name: "Start a New Notarization" })).toBeVisible()
		expect(screen.getByRole("heading", { name: "Choose a Notary" })).toBeVisible()
		expect(
			screen.getByText("Upload your document and schedule a session with an ENP.")
		).toBeVisible()
		expect(
			screen.getByText("Browse Supreme Court-commissioned ENPs and book the notary you choose.")
		).toBeVisible()
		expect(document.body.innerHTML).not.toContain("border-l-4")
		expect(document.body.innerHTML).toContain("flat-surface")
	})
})

describe("the Transactions bar separates filters from actions", () => {
	it("only the three record filters are tabs", () => {
		renderBar()
		fireEvent.click(screen.getByRole("button", { name: /^Filters/ }))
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
		for (const name of ["Choose a notary", "Book a consultation"]) {
			const action = screen.getByRole("button", { name })
			expect(action).toBeInTheDocument()
			expect(action).not.toHaveAttribute("role", "tab")
			expect(action).not.toHaveAttribute("aria-selected")
		}
	})

	it("puts Notarial Request in the Upload & requests menu, after Upload a document", () => {
		renderBar()
		fireEvent.click(screen.getByRole("button", { name: /Notarize a document/ }))
		const request = screen.getByRole("menuitem", { name: /Certified true copy/ })
		expect(request).not.toHaveAttribute("role", "tab")
		const labels = screen.getAllByRole("menuitem").map(el => (el.textContent ?? "").trim())
		expect(labels.findIndex(label => label.includes("Certified true copy"))).toBe(
			labels.findIndex(label => label.includes("Notarize a document")) + 1
		)
		fireEvent.click(request)
		expect(nav.push).toHaveBeenCalledWith("/notarial-request")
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

describe("mobile layout (< 768px)", () => {
	function withMobile(run: () => void) {
		viewport.mobile = true
		try {
			run()
		} finally {
			viewport.mobile = false
		}
	}

	it("shows both policy cards, and Learn more opens the cancellation explanation", () => {
		withMobile(() => {
			renderBar()
			expect(
				screen.queryByRole("button", { name: "Payment & cancellation policy" })
			).not.toBeInTheDocument()
			expect(screen.getByText("Payment Policy")).toBeVisible()
			expect(screen.getByText(/Full payment is required before your notarization/)).toBeVisible()
			expect(screen.getByText("Cancellation Policy")).toBeVisible()
			fireEvent.click(screen.getByRole("button", { name: /learn more/i }))
			expect(screen.getByRole("heading", { name: "Cancellation policy" })).toBeVisible()
			expect(
				screen.getByText(/If the ENP or lawyer cancels the transaction entirely/)
			).toBeVisible()
		})
	})

	it("puts Upload a document first, then three action tiles, and keeps the record filters as tabs", () => {
		withMobile(() => {
			renderBar()
			const upload = screen.getAllByRole("button", { name: "Notarize a document" })[0]!
			const tiles = ["Choose a notary", "Book a consultation", "Certified true copy"].map(name =>
				screen.getByRole("button", { name })
			)
			for (const tile of tiles) {
				expect(upload.compareDocumentPosition(tile) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
			}
			fireEvent.click(screen.getByRole("button", { name: /^Filters/ }))
			const tabs = screen.getAllByRole("tab")
			expect(tabs.map(tab => tab.textContent)).toEqual([
				"All Transactions",
				"Notarizations",
				"Consultations",
			])
			const firstTab = tabs[0]!
			for (const tile of tiles) {
				expect(
					tile.compareDocumentPosition(firstTab) & Node.DOCUMENT_POSITION_FOLLOWING
				).toBeTruthy()
			}
			fireEvent.click(tiles[2]!)
			expect(nav.push).toHaveBeenCalledWith("/notarial-request")
			fireEvent.click(tiles[0]!)
			expect(nav.replace).toHaveBeenCalledWith("/transactions?tab=find-notary", { scroll: false })
		})
	})

	it("desktop keeps both policy cards open and the original action row", () => {
		renderBar()
		expect(screen.getByText("Payment Policy")).toBeVisible()
		expect(screen.getByText("Cancellation Policy")).toBeVisible()
		expect(
			screen.queryByRole("button", { name: "Payment & cancellation policy" })
		).not.toBeInTheDocument()
	})
})
