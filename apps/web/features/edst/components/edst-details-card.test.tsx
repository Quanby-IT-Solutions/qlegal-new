import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AppointmentEdstDocument } from "@repo/contracts"

import { EdstDetailsCard } from "./edst-details-card"

const mutateAsync = vi.hoisted(() => vi.fn())
const queryState = vi.hoisted(() => ({
	data: undefined as
		| {
				editable: boolean
				documents: AppointmentEdstDocument[]
		  }
		| undefined,
}))

vi.mock("@/features/edst/api/edst.hooks", () => ({
	useEdstDocumentsQuery: () => queryState,
	useUpdateEdstDocumentMutation: () => ({
		mutateAsync,
		isPending: false,
	}),
}))

vi.mock("@/features/appointments/components/meeting/document-preview-with-kyc-dialog", () => ({
	DocumentPreviewWithKycPanel: ({ displayName }: { displayName: string }) => (
		<div data-testid="edst-document-preview">{displayName}</div>
	),
	DocumentPreviewWithKycDialog: ({
		open,
		displayName,
	}: {
		open: boolean
		displayName: string
	}) => (open ? <div role="dialog">{displayName}</div> : null),
}))

const savedDocument: AppointmentEdstDocument = {
	fileObjectId: "file-1",
	displayName: "Affidavit of Loss",
	documentType: "Affidavit",
	edstCount: 1,
	quotedAmountPhp: 30,
	amountPhp: 30,
	atcCode: "DST114",
	transactionNo: "25-0000184-0000417",
	paidAt: "2026-11-01T01:10:00.000Z",
	entryNumber: "15-003-11-2026",
	entryNumberLocked: true,
}

describe("EdstDetailsCard", () => {
	beforeEach(() => {
		mutateAsync.mockReset()
		mutateAsync.mockResolvedValue(savedDocument)
		queryState.data = { editable: true, documents: [savedDocument] }
	})

	it("keeps the certificate preview and update action while editing is still allowed", async () => {
		const user = userEvent.setup()
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(screen.getByText("eDST PAID")).toBeVisible()
		expect(screen.getByText("25-0000184-0000417")).toBeVisible()
		expect(screen.getByLabelText("eDST transaction no.")).toBeEnabled()
		expect(screen.getByLabelText("Entry no.")).toHaveValue("15-003-11-2026")
		expect(screen.getByRole("button", { name: "Update eDST details" })).toBeEnabled()

		await user.clear(screen.getByLabelText("eDST transaction no."))
		await user.type(screen.getByLabelText("eDST transaction no."), "25-0000184-0000999")
		await user.click(screen.getByRole("button", { name: "Update eDST details" }))

		expect(mutateAsync).toHaveBeenCalledWith(
			expect.objectContaining({
				id: "review-1",
				fileObjectId: "file-1",
				transactionNo: "25-0000184-0000999",
				amountPhp: 30,
				atcCode: "DST114",
			})
		)
	})

	it("shows a read-only receipt and hides the update action after finalization", () => {
		queryState.data = { editable: false, documents: [savedDocument] }
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(
			screen.getByText("BIR eDST receipt details printed on the notarial certificate.")
		).toBeVisible()
		expect(screen.getByText("eDST PAID")).toBeVisible()
		expect(screen.getByText("25-0000184-0000417")).toBeVisible()
		expect(screen.getByText("PHP 30.00")).toBeVisible()
		expect(screen.getByText("DST114")).toBeVisible()
		expect(screen.getByLabelText("eDST transaction no.")).toBeDisabled()
		expect(screen.getByLabelText("Entry no.")).toHaveValue("15-003-11-2026")
		expect(screen.getByText("Locked for this document.")).toBeVisible()
		expect(screen.queryByRole("button", { name: "Update eDST details" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Save eDST details" })).not.toBeInTheDocument()
		expect(mutateAsync).not.toHaveBeenCalled()
	})

	it("collapses saved receipts in session layout until the ENP expands to edit", async () => {
		const user = userEvent.setup()
		render(
			<EdstDetailsCard source="documentReviewRequest" id="review-1" collapseWhenSaved />
		)

		expect(
			screen.getByText(/Receipts are saved. Continue plotting and sending signing links/i)
		).toBeVisible()
		expect(screen.queryByLabelText("eDST transaction no.")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Update eDST details" })).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Edit eDST details" }))
		expect(screen.getByLabelText("eDST transaction no.")).toBeEnabled()
		expect(screen.getByRole("button", { name: "Update eDST details" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Collapse" })).toBeEnabled()
	})

	it("explains that multiple stamps on one document share a single BIR receipt", async () => {
		const user = userEvent.setup()
		queryState.data = {
			editable: true,
			documents: [{ ...savedDocument, edstCount: 3, transactionNo: null, paidAt: null }],
		}
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(screen.getByText(/3 stamps on this document share one BIR receipt/i)).toBeVisible()
		expect(screen.getByText(/Total for all 3 stamps/i)).toBeVisible()
		expect(screen.getByText(/one BIR eDST receipt per stamped document/i)).toBeVisible()
		expect(screen.getByRole("button", { name: "Open full preview" })).toBeEnabled()

		await user.click(screen.getByRole("button", { name: "Open full preview" }))
		expect(screen.getByRole("dialog")).toHaveTextContent("Affidavit of Loss")
	})

	it("stacks BIR payment date and payment time so the fields do not overlap on mobile", () => {
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		const dateLabel = screen.getByText("BIR payment date")
		const timeLabel = screen.getByText("Payment time (PHT)")
		expect(dateLabel).toBeVisible()
		expect(timeLabel).toBeVisible()
		expect(dateLabel).toHaveClass("whitespace-nowrap")

		const picker = dateLabel.parentElement?.parentElement
		expect(picker).toHaveClass("grid-cols-1", "sm:grid-cols-2", "gap-3")
		const dateButton = screen.getByRole("button", { name: "BIR payment date" })
		expect(dateButton).toHaveClass("w-full", "min-w-0")
		expect(screen.getByLabelText("Payment time (PHT)")).toHaveValue("09:10")
	})

	it("groups all receipt forms above a shared tabbed document preview", async () => {
		const user = userEvent.setup()
		queryState.data = {
			editable: true,
			documents: [
				{ ...savedDocument, fileObjectId: "file-1", displayName: "Deed of Sale" },
				{
					...savedDocument,
					fileObjectId: "file-2",
					displayName: "Affidavit of Loss",
					transactionNo: null,
					paidAt: null,
					entryNumber: "15-004-11-2026",
				},
				{
					...savedDocument,
					fileObjectId: "file-3",
					displayName: "Special Power of Attorney",
					transactionNo: null,
					paidAt: null,
					entryNumber: "15-005-11-2026",
				},
			],
		}
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(screen.getByText(/3 stamped documents — finish every receipt below/i)).toBeVisible()
		expect(screen.getByText("Document previews")).toBeVisible()
		expect(screen.getByRole("tablist", { name: "Stamped documents" })).toBeVisible()

		const transactionFields = screen.getAllByLabelText("eDST transaction no.")
		expect(transactionFields).toHaveLength(3)
		expect(screen.getAllByTestId("edst-document-preview")).toHaveLength(1)
		expect(screen.getByTestId("edst-document-preview")).toHaveTextContent("Deed of Sale")

		await user.click(screen.getByRole("tab", { name: "Affidavit of Loss" }))
		expect(screen.getByTestId("edst-document-preview")).toHaveTextContent("Affidavit of Loss")

		await user.click(screen.getAllByRole("button", { name: "Show preview" })[2]!)
		expect(screen.getByTestId("edst-document-preview")).toHaveTextContent(
			"Special Power of Attorney"
		)
	})
})
