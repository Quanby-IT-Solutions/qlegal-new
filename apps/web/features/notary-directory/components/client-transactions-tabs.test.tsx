import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { ClientTransactionsContent } from "./client-transactions-content"

const nav = vi.hoisted(() => ({
	replace: vi.fn(),
	searchParams: new URLSearchParams(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
	usePathname: () => "/book-appointments",
	useSearchParams: () => nav.searchParams,
}))

/** The bar is the subject; everything it sits above is scenery. */
vi.mock("@/services/orpc/client", () => ({ orpcClient: {} }))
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
vi.mock("@/features/document-review/components/landing-upload-resume-handler", () => ({
	LandingUploadResumeHandler: () => null,
}))
vi.mock("@/features/guided-tours/components/principal-book-notarization-guides-menu", () => ({
	PrincipalBookNotarizationGuidesMenu: () => null,
}))
vi.mock("@/features/guided-tours/components/ren-principal-session-demo", () => ({
	RenPrincipalSessionDemo: () => null,
}))

function renderBar() {
	return render(
		<ClientTransactionsContent
			appointments={[]}
			uploads={[]}
			loading={false}
			pendingPrincipalCount={0}
			onViewDetails={vi.fn()}
		/>
	)
}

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
