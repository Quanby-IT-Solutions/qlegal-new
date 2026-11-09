import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AvailableDocument, AvailableDocumentFile } from "@repo/contracts"

import { AvailableDocumentsContent } from "./available-documents-content"

function openActionsMenu(index = 0) {
	fireEvent.click(screen.getAllByRole("button", { name: "Actions" })[index]!)
}

function menuItem(name: string | RegExp) {
	return screen.getByRole("menuitem", { name })
}

const rows = vi.hoisted(() => ({
	current: [] as AvailableDocument[],
	isLoading: false,
	isError: false,
}))

const claim = vi.hoisted(() => ({
	mutateAsync: vi.fn(),
	isPending: false,
	variables: undefined as string | undefined,
}))

const router = vi.hoisted(() => ({
	push: vi.fn(),
}))

const getReview = vi.hoisted(() => vi.fn())

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		documentReviewRequest: {
			get: (...args: unknown[]) => getReview(...args),
		},
	},
}))

vi.mock("@/features/document-review/components/enp-review-document-dialog", () => ({
	EnpReviewDocumentDialog: ({
		open,
		target,
	}: {
		open: boolean
		target: { fileObjectId: string; displayName: string | null } | null
	}) => (open ? <div>Review open {target?.fileObjectId}</div> : null),
}))

vi.mock("@/features/messages/components/dm-peer-chat-sheet", () => ({
	DmPeerChatSheet: ({
		open,
		peerUserId,
		peerName,
	}: {
		open: boolean
		peerUserId: string | null
		peerName: string
	}) =>
		open ? (
			<div>
				QChat open {peerUserId} {peerName}
			</div>
		) : null,
}))

vi.mock("@/features/messages/components/dm-peer-unread-badge", () => ({
	DmPeerUnreadBadge: () => null,
}))

vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams(),
	useRouter: () => router,
}))

vi.mock("../api/available-documents.hooks", () => ({
	useAvailableDocumentsQuery: () => ({
		data: rows.current,
		isLoading: rows.isLoading,
		isError: rows.isError,
		refetch: vi.fn(),
	}),
	useInvalidateAvailableDocuments: () => vi.fn(),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: { id: "enp-1", role: "enp" } }),
}))

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useClaimDocumentReviewRequestMutation: () => claim,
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

function documentFile(overrides: Partial<AvailableDocumentFile> = {}): AvailableDocumentFile {
	return {
		documentKey: "deed",
		documentName: "deed.pdf",
		category: "deed",
		otherName: null,
		uploadedAt: "2026-10-31T07:05:00.000Z",
		...overrides,
	}
}

function row(overrides: Partial<AvailableDocument> = {}): AvailableDocument {
	const { documents, ...rest } = overrides
	return {
		reviewRequestId: "review-deed",
		documents: documents ?? [documentFile()],
		offersOpenUntil: null,
		alreadyApprovedByViewer: false,
		viewerBusyWithExclusiveUpload: false,
		reclaimAvailableAt: null,
		appointmentPurpose: "notarization",
		clientId: "client-maya",
		clientName: "Maya Cruz",
		...rest,
	}
}

function numberedDeeds(count: number): AvailableDocument[] {
	return Array.from({ length: count }, (_, index) =>
		row({
			reviewRequestId: `review-${index + 1}`,
			documents: [
				documentFile({
					documentKey: `deed-${index + 1}`,
					documentName: `deed-${String(index + 1).padStart(2, "0")}.pdf`,
				}),
			],
		})
	)
}

describe("AvailableDocumentsContent", () => {
	beforeEach(() => {
		rows.current = [
			row(),
			row({
				reviewRequestId: "review-other",
				documents: [
					documentFile({
						documentKey: "other",
						documentName: "clearance.pdf",
						category: "other",
						otherName: "Barangay clearance",
					}),
				],
			}),
		]
		rows.isLoading = false
		rows.isError = false
		getReview.mockReset()
		claim.mutateAsync.mockReset()
		claim.isPending = false
		claim.variables = undefined
		router.push.mockReset()
		vi.mocked(toast.success).mockReset()
		vi.mocked(toast.error).mockReset()
	})

	it("defaults to All and filters to a category whose count matches the rows", async () => {
		const user = userEvent.setup()
		render(<AvailableDocumentsContent />)

		expect(screen.getByRole("button", { name: "All 2" })).toHaveAttribute("aria-pressed", "true")
		expect(screen.getByRole("button", { name: "Deed 1" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Other 1" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Document type" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Document name" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Uploaded" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Uploaded by" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Status" })).toBeInTheDocument()
		expect(screen.getByRole("columnheader", { name: "Action" })).toBeInTheDocument()

		const otherRow = screen.getByRole("row", { name: /clearance\.pdf/ })
		expect(
			within(otherRow).getByRole("cell", { name: "Other · Barangay clearance" })
		).toBeInTheDocument()
		expect(within(otherRow).getByRole("cell", { name: "Maya Cruz" })).toBeInTheDocument()
		expect(screen.getByRole("cell", { name: "deed.pdf" })).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(2)

		await user.click(screen.getByRole("button", { name: "Deed 1" }))

		expect(screen.getByRole("cell", { name: "deed.pdf" })).toBeInTheDocument()
		expect(screen.queryByRole("cell", { name: "clearance.pdf" })).not.toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(1)
		expect(screen.getByRole("button", { name: "Other 1" })).toBeInTheDocument()
	})

	it("shows an empty category and a loading state", () => {
		const { rerender } = render(<AvailableDocumentsContent />)
		rows.isLoading = true
		rerender(<AvailableDocumentsContent />)
		expect(screen.getByText("Loading available documents…")).toBeInTheDocument()

		rows.isLoading = false
		rerender(<AvailableDocumentsContent />)
	})

	it("says when a category has no documents", async () => {
		const user = userEvent.setup()
		render(<AvailableDocumentsContent />)

		await user.click(screen.getByRole("button", { name: "Affidavit 0" }))

		expect(screen.getByText("No documents in this category")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "All 2" })).toBeInTheDocument()
	})

	it("hides a document after its quote window closes", () => {
		rows.current = [
			row({ offersOpenUntil: "2020-01-01T00:00:00.000Z" }),
			row({
				reviewRequestId: "review-open",
				documents: [
					documentFile({
						documentKey: "open",
						documentName: "still-open.pdf",
					}),
				],
				offersOpenUntil: null,
			}),
		]

		render(<AvailableDocumentsContent />)

		expect(screen.queryByRole("cell", { name: "deed.pdf" })).not.toBeInTheDocument()
		expect(screen.getByRole("cell", { name: "still-open.pdf" })).toBeInTheDocument()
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
		openActionsMenu()

		const approve = menuItem("Approve")
		expect(approve).toHaveAttribute("data-disabled", "")
		expect(approve).toHaveAttribute("title", "You can approve this upload again in 20 minutes")
	})

	it("pages 10 rows at a time and keeps tab counts for the full list", async () => {
		const user = userEvent.setup()
		rows.current = [
			...numberedDeeds(11),
			row({
				reviewRequestId: "review-other",
				documents: [
					documentFile({
						documentKey: "other",
						documentName: "clearance.pdf",
						category: "other",
						otherName: "Barangay clearance",
					}),
				],
			}),
		]

		render(<AvailableDocumentsContent />)

		expect(screen.getByRole("button", { name: "All 12" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Other 1" })).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(10)
		expect(screen.getByRole("cell", { name: "deed-01.pdf" })).toBeInTheDocument()
		expect(screen.queryByRole("cell", { name: "clearance.pdf" })).not.toBeInTheDocument()
		expect(screen.getByText("Page 1 of 2")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Next" }))

		expect(screen.getByRole("button", { name: "All 12" })).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(2)
		expect(screen.getByRole("cell", { name: "deed-11.pdf" })).toBeInTheDocument()
		expect(screen.getByRole("cell", { name: "Other · Barangay clearance" })).toBeInTheDocument()
		expect(screen.queryByRole("cell", { name: "deed-01.pdf" })).not.toBeInTheDocument()
		expect(screen.getByText("Page 2 of 2")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Previous" }))

		expect(screen.getByRole("cell", { name: "deed-01.pdf" })).toBeInTheDocument()
		expect(screen.getByText("Page 1 of 2")).toBeInTheDocument()
	})

	it("returns to page 1 when the category tab changes", async () => {
		const user = userEvent.setup()
		rows.current = [
			...numberedDeeds(10),
			row({
				reviewRequestId: "review-affidavit",
				documents: [
					documentFile({
						documentKey: "affidavit",
						documentName: "affidavit.pdf",
						category: "affidavit",
					}),
				],
			}),
		]

		render(<AvailableDocumentsContent />)
		await user.click(screen.getByRole("button", { name: "Next" }))
		expect(screen.getByRole("cell", { name: "affidavit.pdf" })).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Deed 10" }))

		expect(screen.getByText("Page 1 of 1")).toBeInTheDocument()
		expect(screen.getByRole("cell", { name: "deed-01.pdf" })).toBeInTheDocument()
		expect(screen.queryByRole("cell", { name: "affidavit.pdf" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "All 11" })).toBeInTheDocument()
	})

	it("returns to page 1 when the page size changes", async () => {
		const user = userEvent.setup()
		rows.current = numberedDeeds(12)

		render(<AvailableDocumentsContent />)
		await user.click(screen.getByRole("button", { name: "Next" }))
		expect(screen.getByText("Page 2 of 2")).toBeInTheDocument()

		await user.selectOptions(screen.getByLabelText("Rows per page"), "25")

		expect(screen.getByText("Page 1 of 1")).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(12)
		expect(screen.getByRole("cell", { name: "deed-01.pdf" })).toBeInTheDocument()
		expect(screen.getByRole("cell", { name: "deed-12.pdf" })).toBeInTheDocument()
	})

	it("clamps off an empty trailing page when rows drop out", async () => {
		const user = userEvent.setup()
		rows.current = numberedDeeds(12)
		const { rerender } = render(<AvailableDocumentsContent />)

		await user.click(screen.getByRole("button", { name: "Next" }))
		expect(screen.getByRole("cell", { name: "deed-11.pdf" })).toBeInTheDocument()

		rows.current = numberedDeeds(10)
		rerender(<AvailableDocumentsContent />)

		expect(screen.getByText("Page 1 of 1")).toBeInTheDocument()
		expect(screen.getByRole("cell", { name: "deed-01.pdf" })).toBeInTheDocument()
		expect(screen.queryByRole("cell", { name: "deed-11.pdf" })).not.toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(10)
	})

	it("keeps a long document type inside its column", () => {
		rows.current = [
			row({
				reviewRequestId: "review-waiver",
				documents: [
					documentFile({
						documentKey: "waiver",
						documentName: "quitclaim.pdf",
						category: "waiver_release_quitclaim",
					}),
				],
			}),
		]

		render(<AvailableDocumentsContent />)

		const cell = screen.getByRole("cell", { name: "Waiver/Release/Quitclaim" })
		expect(cell).toHaveClass("break-words")
		expect(cell).toHaveAttribute("title", "Waiver/Release/Quitclaim")
		expect(cell.querySelector("wbr")).toBeInTheDocument()
	})

	it("groups multiple files from one upload into aligned sub-rows with one Approve", async () => {
		const user = userEvent.setup()
		rows.current = [
			row({
				reviewRequestId: "review-multi",
				documents: [
					documentFile({
						documentKey: "aff",
						documentName: "affidavit-of-loss.pdf",
						category: "affidavit",
					}),
					documentFile({
						documentKey: "poa",
						documentName: "notarials-spa.pdf",
						category: "power_of_attorney",
					}),
				],
			}),
		]

		render(<AvailableDocumentsContent />)

		expect(screen.getByRole("button", { name: "All 1" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Affidavit 1" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Power of Attorney 1" })).toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(1)

		const affidavitRow = screen.getByRole("row", { name: /affidavit-of-loss\.pdf/ })
		expect(within(affidavitRow).getByText("Affidavit")).toBeInTheDocument()
		expect(within(affidavitRow).getByText("affidavit-of-loss.pdf")).toBeInTheDocument()
		expect(within(affidavitRow).queryByText("notarials-spa.pdf")).not.toBeInTheDocument()

		const poaRow = screen.getByRole("row", { name: /notarials-spa\.pdf/ })
		expect(within(poaRow).getByText("Power of Attorney")).toBeInTheDocument()
		expect(within(poaRow).getByText("notarials-spa.pdf")).toBeInTheDocument()
		expect(within(poaRow).queryByText("affidavit-of-loss.pdf")).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Affidavit 1" }))
		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(1)

		openActionsMenu(0)
		expect(menuItem("Approve")).toBeInTheDocument()
		expect(menuItem("Review")).toBeInTheDocument()
	})

	it("renders Review, QChat, and Approve in each row's Actions menu", () => {
		render(<AvailableDocumentsContent />)

		expect(screen.getAllByRole("button", { name: "Actions" })).toHaveLength(2)
		openActionsMenu(0)
		expect(menuItem("Review")).toBeInTheDocument()
		expect(menuItem("QChat")).toBeInTheDocument()
		expect(menuItem("Approve")).toBeInTheDocument()
	})

	it("opens the existing review dialog for that row's file", async () => {
		getReview.mockResolvedValue({
			id: "review-deed",
			files: [
				{
					documentKey: "deed",
					fileObjectId: "file-deed",
					displayName: "deed.pdf",
					removedAt: null,
				},
				{
					documentKey: "other",
					fileObjectId: "file-other",
					displayName: "clearance.pdf",
					removedAt: null,
				},
			],
		})

		render(<AvailableDocumentsContent />)
		openActionsMenu(0)
		fireEvent.click(menuItem("Review"))

		expect(getReview).toHaveBeenCalledWith({ id: "review-deed" })
		expect(await screen.findByText("Review open file-deed")).toBeInTheDocument()
	})

	it("opens a specific file from a multi-file Review submenu", async () => {
		const user = userEvent.setup()
		rows.current = [
			row({
				reviewRequestId: "review-multi",
				documents: [
					documentFile({
						documentKey: "aff",
						documentName: "affidavit.pdf",
						category: "affidavit",
					}),
					documentFile({
						documentKey: "poa",
						documentName: "poa.pdf",
						category: "power_of_attorney",
					}),
				],
			}),
		]
		getReview.mockResolvedValue({
			id: "review-multi",
			files: [
				{
					documentKey: "aff",
					fileObjectId: "file-aff",
					displayName: "affidavit.pdf",
					removedAt: null,
				},
				{
					documentKey: "poa",
					fileObjectId: "file-poa",
					displayName: "poa.pdf",
					removedAt: null,
				},
			],
		})

		render(<AvailableDocumentsContent />)
		openActionsMenu(0)
		await user.hover(menuItem("Review"))
		fireEvent.click(await screen.findByRole("menuitem", { name: "poa.pdf" }))

		expect(getReview).toHaveBeenCalledWith({ id: "review-multi" })
		expect(await screen.findByText("Review open file-poa")).toBeInTheDocument()
	})

	it("opens the existing QChat sheet for the client who uploaded the row", () => {
		render(<AvailableDocumentsContent />)

		openActionsMenu(1)
		fireEvent.click(menuItem("QChat"))

		expect(screen.getByText("QChat open client-maya Maya Cruz")).toBeInTheDocument()
		expect(getReview).not.toHaveBeenCalled()
	})

	it("redirects to the claimed request on Appointments after Approve", async () => {
		claim.mutateAsync.mockResolvedValue({
			id: "review-deed",
			status: "pending",
			initiatedBy: "client",
			clientAcceptedEnpAt: null,
			enpId: "enp-1",
			appointmentPurpose: "notarization",
		})

		render(<AvailableDocumentsContent />)
		openActionsMenu(0)
		fireEvent.click(menuItem("Approve"))

		await waitFor(() => {
			expect(router.push).toHaveBeenCalledWith("/appointments?review=review-deed")
		})
		expect(claim.mutateAsync).toHaveBeenCalledWith("review-deed")
		expect(vi.mocked(toast.success)).toHaveBeenCalledWith("Upload approved — send your quote next")
		expect(vi.mocked(toast.error)).not.toHaveBeenCalled()
	})

	it("stays on the page and shows an error when Approve fails", async () => {
		claim.mutateAsync.mockRejectedValue(new Error("Quote window closed"))

		render(<AvailableDocumentsContent />)
		openActionsMenu(0)
		fireEvent.click(menuItem("Approve"))

		await waitFor(() => {
			expect(vi.mocked(toast.error)).toHaveBeenCalledWith("Quote window closed")
		})
		expect(router.push).not.toHaveBeenCalled()
		expect(screen.getByRole("cell", { name: "deed.pdf" })).toBeInTheDocument()
	})
})
