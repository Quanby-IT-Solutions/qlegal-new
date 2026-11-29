import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { NotarizationHubContent } from "./notarization-hub-content"

const navigation = vi.hoisted(() => ({
	search: "review=review-deed",
	replace: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: navigation.replace, push: vi.fn() }),
	usePathname: () => "/appointments",
	useSearchParams: () => new URLSearchParams(navigation.search),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { id: "enp-1", role: "enp" },
		isLoading: false,
	}),
}))

vi.mock("@/features/document-review/api/scoped-document-review-requests", () => ({
	useScopedDocumentReviewRequests: () => ({
		requests: [],
		consultationsOnly: false,
	}),
}))

vi.mock("@/features/guided-tours/lib/ien-live-demo-bridge", () => ({
	registerEnpIenDemoHandlers: () => () => undefined,
	registerSessionDemoHandlers: () => () => undefined,
}))

vi.mock("@/features/guided-tours/components/enp-appointments-guides-menu", () => ({
	EnpAppointmentsGuidesMenu: () => null,
}))

vi.mock("@/features/guided-tours/components/enp-ren-session-demo", () => ({
	EnpRenSessionDemo: () => null,
}))

vi.mock("@/features/document-review/components/document-reviews-content", () => ({
	DocumentReviewsContent: ({ focusReviewId }: { focusReviewId?: string | null }) => (
		<div>Focused review {focusReviewId}</div>
	),
}))

vi.mock("@/features/document-review/components/document-review-layout-toggle", () => ({
	DocumentReviewLayoutToggle: () => null,
}))

vi.mock("@/features/document-review/components/enp-upload-for-client-dialog", () => ({
	EnpUploadForClientDialog: () => null,
}))

vi.mock("@/features/notarial-record-requests/components/notarial-enp-requests-list", () => ({
	NotarialEnpRequestsList: () => null,
}))

vi.mock("./appointments-content", () => ({
	AppointmentsContent: () => <div>Sessions</div>,
}))

describe("NotarizationHubContent review deep link", () => {
	beforeEach(() => {
		navigation.search = "review=review-deed"
		navigation.replace.mockReset()
	})

	it("opens Document reviews with the review from the query selected", () => {
		render(<NotarizationHubContent />)

		expect(screen.getByRole("tab", { name: "Document reviews" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		expect(screen.getByText("Focused review review-deed")).toBeInTheDocument()
		expect(navigation.replace).not.toHaveBeenCalled()
	})

	it("switches to Document reviews when a review deep link arrives on another tab", () => {
		navigation.search = "tab=sessions&review=review-deed"
		render(<NotarizationHubContent />)

		expect(navigation.replace).toHaveBeenCalledWith(
			"/appointments?tab=reviews&review=review-deed",
			{ scroll: false }
		)
	})

	it("defaults to Sessions when no tab query is present", () => {
		navigation.search = ""
		render(<NotarizationHubContent />)

		expect(screen.getByRole("tab", { name: "Sessions" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		expect(screen.getByRole("tab", { name: "Document reviews" })).toHaveAttribute(
			"aria-selected",
			"false"
		)
	})
})
