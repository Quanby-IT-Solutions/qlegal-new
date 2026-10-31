import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AvailableDocument } from "@repo/contracts"

import { AvailableDocumentsContent } from "./available-documents-content"

const rows = vi.hoisted(() => ({ current: [] as AvailableDocument[] }))

vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock("../api/available-documents.hooks", () => ({
	useAvailableDocumentsQuery: () => ({
		data: rows.current,
		isLoading: false,
		isError: false,
		refetch: vi.fn(),
	}),
	useInvalidateAvailableDocuments: () => vi.fn(),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: { id: "enp-1", role: "enp" } }),
}))

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useClaimDocumentReviewRequestMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
		variables: undefined,
	}),
}))

vi.mock("@/features/document-review/components/send-review-quote-dialog", () => ({
	SendReviewQuoteDialog: () => null,
}))

vi.mock("@/features/tokens/components/enp-session-qredit-estimate", () => ({
	useDocumentReviewQreditPreview: () => ({
		insufficientQredits: false,
		preview: null,
		shortfall: 0,
	}),
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: () => () => undefined,
}))

function row(overrides: Partial<AvailableDocument> = {}): AvailableDocument {
	return {
		reviewRequestId: "review-deed",
		documentKey: "deed",
		documentName: "deed.pdf",
		category: "deed",
		otherName: null,
		uploadedAt: "2026-10-31T07:05:00.000Z",
		offersOpenUntil: null,
		alreadyApprovedByViewer: false,
		viewerBusyWithExclusiveUpload: false,
		reclaimAvailableAt: null,
		appointmentPurpose: "notarization",
		clientName: "Maya Cruz",
		...overrides,
	}
}

describe("AvailableDocumentsContent", () => {
	beforeEach(() => {
		rows.current = [
			row(),
			row({
				reviewRequestId: "review-other",
				documentKey: "other",
				documentName: "clearance.pdf",
				category: "other",
				otherName: "Barangay clearance",
			}),
		]
	})

	it("defaults to All and filters to a category whose count matches the rows", async () => {
		const user = userEvent.setup()
		render(<AvailableDocumentsContent />)

		expect(screen.getByRole("button", { name: "All 2" })).toHaveAttribute("aria-pressed", "true")
		expect(screen.getByRole("button", { name: "Deed 1" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Other 1" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "deed.pdf" })).toBeInTheDocument()
		expect(screen.getByText("Other · Barangay clearance")).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "clearance.pdf" })).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Approve" })).toHaveLength(2)

		await user.click(screen.getByRole("button", { name: "Deed 1" }))

		expect(screen.getByRole("heading", { name: "deed.pdf" })).toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "clearance.pdf" })).not.toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Approve" })).toHaveLength(1)
	})

	it("hides a document after its quote window closes", () => {
		rows.current = [
			row({ offersOpenUntil: "2020-01-01T00:00:00.000Z" }),
			row({
				reviewRequestId: "review-open",
				documentKey: "open",
				documentName: "still-open.pdf",
				offersOpenUntil: null,
			}),
		]

		render(<AvailableDocumentsContent />)

		expect(screen.queryByRole("heading", { name: "deed.pdf" })).not.toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "still-open.pdf" })).toBeInTheDocument()
		expect(screen.getByText("Open for quotes")).toBeInTheDocument()
	})

	it("disables Approve during the denial cooldown", () => {
		rows.current = [
			row({
				alreadyApprovedByViewer: true,
				reclaimAvailableAt: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
			}),
		]

		render(<AvailableDocumentsContent />)

		const approve = screen.getByRole("button", { name: "Approve" })
		expect(approve).toBeDisabled()
		expect(approve).toHaveAttribute("title", "You can approve this upload again in 20 minutes")
	})
})
