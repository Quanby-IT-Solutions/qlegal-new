import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AppointmentEdstDocument } from "@repo/contracts"

import { sessionStartBlockedByIncompleteEdst } from "@/features/edst/lib/edst-session-start-gate"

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
	DocumentPreviewWithKycDialog: ({ open, displayName }: { open: boolean; displayName: string }) =>
		open ? <div role="dialog">{displayName}</div> : null,
}))

const savedDocument: AppointmentEdstDocument = {
	fileObjectId: "file-1",
	displayName: "Affidavit of Loss",
	documentType: "Affidavit",
	edstCount: 1,
	stamps: [{ amountPhp: 30, atcCode: "DST114" }],
	quotedAmountPhp: 30,
	amountPhp: 30,
	atcCode: "DST114",
	transactionNo: "25-0000184-0000417",
	paidAt: "2026-11-01T01:10:00.000Z",
	entryNumber: "15-003-11-2026",
	entryNumberLocked: true,
}

function unsaved(overrides: Partial<AppointmentEdstDocument> = {}): AppointmentEdstDocument {
	return {
		...savedDocument,
		transactionNo: null,
		paidAt: null,
		entryNumberLocked: false,
		...overrides,
	}
}

function txnInput(fileObjectId?: string) {
	const id = fileObjectId ? `edst-${fileObjectId}-txn` : "edst-shared-txn"
	return document.getElementById(id) as HTMLInputElement
}

async function fillSharedReceipt(user: ReturnType<typeof userEvent.setup>, transactionNo: string) {
	await user.clear(txnInput())
	await user.type(txnInput(), transactionNo)
	const dateButtons = screen.getAllByRole("button", { name: "BIR payment date" })
	await user.click(dateButtons[0]!)
	const dayButton = [...document.querySelectorAll("button[data-day]")].find(button => {
		if (button.hasAttribute("disabled") || button.getAttribute("aria-disabled") === "true") {
			return false
		}
		const raw = button.getAttribute("data-day")
		if (!raw) return false
		const parsed = new Date(raw)
		return Number.isFinite(parsed.getTime())
	})
	if (!dayButton) throw new Error("Could not find a selectable calendar day")
	await user.click(dayButton)
	await waitFor(() => expect(dateButtons[0]).not.toHaveAttribute("data-empty", "true"))
	const timeInputs = screen.getAllByLabelText("Payment time (PHT)")
	await user.clear(timeInputs[0]!)
	await user.type(timeInputs[0]!, "03:24")
}

describe("EdstDetailsCard", () => {
	beforeEach(() => {
		mutateAsync.mockReset()
		mutateAsync.mockResolvedValue(savedDocument)
		queryState.data = { editable: true, documents: [savedDocument] }
		Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1280 })
	})

	it("keeps the certificate preview and update action while editing is still allowed", async () => {
		const user = userEvent.setup()
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(screen.getByText("eDST PAID")).toBeVisible()
		expect(screen.getAllByText("25-0000184-0000417").length).toBeGreaterThan(0)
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
		expect(screen.getAllByText("25-0000184-0000417").length).toBeGreaterThan(0)
		expect(screen.getByText("PHP 30.00")).toBeVisible()
		expect(screen.getAllByText("DST114").length).toBeGreaterThan(0)
		expect(screen.getByLabelText("eDST transaction no.")).toBeDisabled()
		expect(screen.getByLabelText("Entry no.")).toHaveValue("15-003-11-2026")
		expect(screen.getByText("Locked for this document.")).toBeVisible()
		expect(screen.queryByRole("button", { name: "Update eDST details" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Save eDST details" })).not.toBeInTheDocument()
		expect(mutateAsync).not.toHaveBeenCalled()
	})

	it("collapses saved receipts in session layout until the ENP expands to edit", async () => {
		const user = userEvent.setup()
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" collapseWhenSaved />)

		expect(
			screen.getByText(/Receipts are saved. Continue plotting and sending signing links/i)
		).toBeVisible()
		expect(screen.queryByLabelText("eDST transaction no.")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Update eDST details" })).not.toBeInTheDocument()
		expect(screen.getByText("#1 Affidavit of Loss")).toBeVisible()

		await user.click(screen.getByRole("button", { name: "Edit eDST details" }))
		expect(screen.getByLabelText("eDST transaction no.")).toBeEnabled()
		expect(screen.getByRole("button", { name: "Update eDST details" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Collapse" })).toBeEnabled()
	})

	it("explains that multiple stamps share details and the certificate shows the total", async () => {
		const user = userEvent.setup()
		queryState.data = {
			editable: true,
			documents: [
				{
					...savedDocument,
					edstCount: 3,
					stamps: [
						{ amountPhp: 30, atcCode: "DST114" },
						{ amountPhp: 30, atcCode: "DST114" },
						{ amountPhp: 30, atcCode: "DST114" },
					],
					quotedAmountPhp: 90,
					amountPhp: 90,
					transactionNo: null,
					paidAt: null,
				},
			],
		}
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(
			screen.getByText(
				/3 stamps on this document share the same amount, ATC, transaction number, and payment time/i
			)
		).toBeVisible()
		expect(screen.getByText(/Certificate total:\s*PHP 90\.00/i)).toBeVisible()
		expect(screen.getByText(/one stamp with total/i)).toBeVisible()
		expect(screen.getByText(/Please fill up the BIR eDST Receipt Details/i)).toBeVisible()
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

	it("numbers documents and syncs the selected tile with the numbered preview chips", async () => {
		const user = userEvent.setup()
		queryState.data = {
			editable: true,
			documents: [
				{ ...savedDocument, fileObjectId: "file-1", displayName: "Deed of Sale" },
				unsaved({
					fileObjectId: "file-2",
					displayName: "Affidavit of Loss",
					entryNumber: "15-004-11-2026",
				}),
				unsaved({
					fileObjectId: "file-3",
					displayName: "Special Power of Attorney",
					entryNumber: "15-005-11-2026",
				}),
			],
		}
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(screen.getByText(/3 stamped documents — finish every receipt above/i)).toBeVisible()
		expect(screen.getByText(/2 documents still need details/i)).toBeVisible()
		expect(screen.getByText("Document 1 of 3")).toBeVisible()
		expect(screen.getByText("1 of 3 complete")).toBeVisible()
		expect(screen.getByText("Document previews")).toBeVisible()
		expect(screen.getByRole("tablist", { name: "Stamped documents" })).toBeVisible()
		expect(screen.getByRole("tab", { name: "#1 Deed of Sale" })).toBeVisible()
		expect(screen.getByRole("tab", { name: "#2 Affidavit of Loss" })).toBeVisible()
		expect(screen.getByRole("tab", { name: "#3 Special Power of Attorney" })).toBeVisible()

		expect(screen.getAllByLabelText(/^eDST transaction no\.$/)).toHaveLength(2)
		expect(screen.getAllByTestId("edst-document-preview")).toHaveLength(1)
		expect(screen.getByTestId("edst-document-preview")).toHaveTextContent("Deed of Sale")

		await user.click(screen.getByRole("tab", { name: "#2 Affidavit of Loss" }))
		expect(screen.getByText("Document 2 of 3")).toBeVisible()
		expect(screen.getByTestId("edst-document-preview")).toHaveTextContent("Affidavit of Loss")

		await user.click(
			screen.getByRole("button", {
				name: "Document 3 of 3, Special Power of Attorney, Needs details",
			})
		)
		expect(screen.getByText("Document 3 of 3")).toBeVisible()
		expect(screen.getByTestId("edst-document-preview")).toHaveTextContent(
			"Special Power of Attorney"
		)

		await user.click(screen.getByRole("button", { name: "Show preview" }))
		expect(screen.getByTestId("edst-document-preview")).toHaveTextContent(
			"Special Power of Attorney"
		)
	})

	it("applies shared transaction and payment time to all documents without changing amount or ATC", async () => {
		const user = userEvent.setup()
		queryState.data = {
			editable: true,
			documents: [
				unsaved({
					fileObjectId: "file-1",
					displayName: "Deed of Sale",
					amountPhp: 30,
					atcCode: "DS114",
					stamps: [{ amountPhp: 30, atcCode: "DS114" }],
				}),
				unsaved({
					fileObjectId: "file-2",
					displayName: "Affidavit of Loss",
					amountPhp: 60,
					atcCode: "DS2114",
					stamps: [{ amountPhp: 60, atcCode: "DS2114" }],
					entryNumber: "15-004-11-2026",
				}),
			],
		}
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(screen.getByRole("button", { name: "Save all (0)" })).toBeDisabled()
		expect(screen.getByRole("checkbox", { name: "Select Document 1 of 2" })).not.toBeChecked()
		expect(screen.getByRole("checkbox", { name: "Select Document 2 of 2" })).not.toBeChecked()

		await fillSharedReceipt(user, "25-0000184-0000999")
		await user.click(screen.getByRole("button", { name: "Apply to all 2" }))

		expect(screen.getByRole("button", { name: "Save all (2)" })).toBeEnabled()
		expect(screen.getByText(/2 documents filled \u2014 press Save all to save them/)).toBeVisible()
		expect(
			screen.getByRole("button", { name: "Document 1 of 2, Deed of Sale, Filled, not saved" })
		).toBeVisible()
		expect(screen.getByRole("checkbox", { name: "Select Document 1 of 2" })).not.toBeChecked()
		expect(screen.getByRole("checkbox", { name: "Select Document 2 of 2" })).not.toBeChecked()
		expect(screen.getByLabelText("Amount paid (PHP)")).toHaveValue("30")
		expect(screen.getByLabelText("ATC code")).toHaveValue("DS114")
		expect(txnInput("file-1")).toHaveValue("25-0000184-0000999")

		await user.click(
			screen.getByRole("button", { name: "Document 2 of 2, Affidavit of Loss, Filled, not saved" })
		)
		expect(screen.getByLabelText("Amount paid (PHP)")).toHaveValue("60")
		expect(screen.getByLabelText("ATC code")).toHaveValue("DS2114")
		expect(txnInput("file-2")).toHaveValue("25-0000184-0000999")
		expect(screen.getByLabelText("Entry no.")).toHaveValue("15-004-11-2026")
	})

	it("applies shared details only to selected documents", async () => {
		const user = userEvent.setup()
		queryState.data = {
			editable: true,
			documents: [
				unsaved({ fileObjectId: "file-1", displayName: "Deed of Sale" }),
				unsaved({ fileObjectId: "file-2", displayName: "Affidavit of Loss" }),
			],
		}
		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		await user.type(txnInput(), "TXN-SELECTED")
		await user.click(screen.getByRole("checkbox", { name: "Select Document 2 of 2" }))
		await user.click(screen.getByRole("button", { name: "Apply to selected (1)" }))

		expect(txnInput("file-1")).toHaveValue("")
		await user.click(
			screen.getByRole("button", { name: "Document 2 of 2, Affidavit of Loss, Partial" })
		)
		expect(txnInput("file-2")).toHaveValue("TXN-SELECTED")
	})

	it("saves complete documents sequentially and surfaces a per-tile error if one fails", async () => {
		const user = userEvent.setup()
		queryState.data = {
			editable: true,
			documents: [
				unsaved({
					fileObjectId: "file-1",
					displayName: "Deed of Sale",
					entryNumber: "15-003-11-2026",
				}),
				unsaved({
					fileObjectId: "file-2",
					displayName: "Affidavit of Loss",
					entryNumber: "15-004-11-2026",
				}),
			],
		}

		let releaseFirst: ((value: AppointmentEdstDocument) => void) | undefined
		const firstSave = new Promise<AppointmentEdstDocument>(resolve => {
			releaseFirst = resolve
		})
		mutateAsync
			.mockImplementationOnce(() => firstSave)
			.mockRejectedValueOnce(new Error("Vault busy"))

		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		await fillSharedReceipt(user, "25-0000184-0000417")
		await user.click(screen.getByRole("button", { name: "Apply to all 2" }))
		await user.click(screen.getByRole("button", { name: "Save all (2)" }))

		await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
		expect(mutateAsync).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({ fileObjectId: "file-1", transactionNo: "25-0000184-0000417" })
		)

		releaseFirst?.({
			...savedDocument,
			fileObjectId: "file-1",
			displayName: "Deed of Sale",
			entryNumber: "15-003-11-2026",
		})

		await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2))
		expect(mutateAsync).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({ fileObjectId: "file-2", transactionNo: "25-0000184-0000417" })
		)
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /Document 2 of 2, Affidavit of Loss, Error/ })
			).toBeVisible()
		)
	})

	it("saves every ready draft with Save all even when no tiles are checked, then unlocks the start gate", async () => {
		const user = userEvent.setup()
		const docs = [
			unsaved({
				fileObjectId: "file-1",
				displayName: "Deed of Sale",
				entryNumber: "15-003-11-2026",
			}),
			unsaved({
				fileObjectId: "file-2",
				displayName: "Affidavit of Loss",
				entryNumber: "15-004-11-2026",
			}),
		]
		queryState.data = { editable: true, documents: docs }
		expect(sessionStartBlockedByIncompleteEdst(docs)).toBe(true)

		mutateAsync.mockImplementation(async input => {
			const current = queryState.data!.documents.find(
				doc => doc.fileObjectId === input.fileObjectId
			)!
			const saved = {
				...current,
				transactionNo: input.transactionNo,
				paidAt: input.paidAt,
				entryNumberLocked: true,
			}
			queryState.data = {
				...queryState.data!,
				documents: queryState.data!.documents.map(doc =>
					doc.fileObjectId === saved.fileObjectId ? saved : doc
				),
			}
			return saved
		})

		render(<EdstDetailsCard source="documentReviewRequest" id="review-1" />)

		expect(screen.getByRole("checkbox", { name: "Select Document 1 of 2" })).not.toBeChecked()
		expect(screen.getByRole("checkbox", { name: "Select Document 2 of 2" })).not.toBeChecked()
		await fillSharedReceipt(user, "25-0000184-0000417")
		await user.click(screen.getByRole("button", { name: "Apply to all 2" }))
		expect(screen.getByRole("button", { name: "Save all (2)" })).toBeEnabled()
		expect(screen.getByRole("checkbox", { name: "Select Document 1 of 2" })).not.toBeChecked()
		expect(screen.getByRole("checkbox", { name: "Select Document 2 of 2" })).not.toBeChecked()

		await user.click(screen.getByRole("button", { name: "Save all (2)" }))

		await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2))
		expect(mutateAsync).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({ fileObjectId: "file-1", transactionNo: "25-0000184-0000417" })
		)
		expect(mutateAsync).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({ fileObjectId: "file-2", transactionNo: "25-0000184-0000417" })
		)
		await waitFor(() => expect(screen.getByText("2 of 2 complete")).toBeVisible())
		expect(
			screen.getByRole("button", { name: "Document 1 of 2, Deed of Sale, Saved" })
		).toBeVisible()
		expect(
			screen.getByRole("button", { name: "Document 2 of 2, Affidavit of Loss, Saved" })
		).toBeVisible()
		expect(screen.getByRole("button", { name: "Save all (0)" })).toBeDisabled()
		expect(screen.queryByText(/documents filled/)).not.toBeInTheDocument()
		expect(sessionStartBlockedByIncompleteEdst(queryState.data!.documents)).toBe(false)
	})
})
