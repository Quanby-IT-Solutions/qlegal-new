import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminExternalTokenPurchase } from "@repo/contracts"

import { AdminQreditBankTransfersContent } from "./admin-qredit-bank-transfers-content"

const confirmMutate = vi.fn()
const rejectMutate = vi.fn()
const proofMutate = vi.fn()
const downloadPdf = vi.fn()
let items: AdminExternalTokenPurchase[] = []

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/admin/lib/export-admin-qredit-bank-transfers", () => ({
	downloadAdminQreditBankTransfersPdf: (...args: unknown[]) => downloadPdf(...args),
}))
vi.mock("@/features/tokens/api/tokens.hooks", () => ({
	useAdminExternalTokenPurchasesQuery: () => ({
		isPending: false,
		isError: false,
		data: { items, total: items.length, page: 1, pageSize: 20 },
	}),
	useAdminConfirmExternalTokenPurchaseMutation: () => ({ mutate: confirmMutate, isPending: false }),
	useAdminRejectExternalTokenPurchaseMutation: () => ({ mutate: rejectMutate, isPending: false }),
	useExternalTokenPurchaseProofUrlMutation: () => ({
		mutate: proofMutate,
		reset: vi.fn(),
		isPending: false,
		data: { url: "https://files.example.test/receipt.png", mimeType: "image/png" },
	}),
}))

function submittedTransfer(): AdminExternalTokenPurchase {
	return {
		paymentIntentId: "pi-1",
		enpUserId: "enp-1",
		enpName: "Juan Dela Cruz",
		enpEmail: "juan@example.com",
		amountPhp: 500,
		tokensToCredit: 10,
		status: "processing",
		proofStatus: "submitted",
		referenceNo: "REF-9",
		proofSubmittedAt: "2026-10-13T00:00:00.000Z",
		rejectionReason: null,
		hasProof: true,
		createdAt: "2026-10-12T00:00:00.000Z",
		confirmedAt: null,
	}
}

describe("AdminQreditBankTransfersContent", () => {
	beforeEach(() => {
		confirmMutate.mockReset()
		rejectMutate.mockReset()
		proofMutate.mockReset()
		downloadPdf.mockReset()
		downloadPdf.mockResolvedValue(undefined)
		items = [submittedTransfer()]
	})

	it("lists submitted transfers with their reference", () => {
		render(<AdminQreditBankTransfersContent />)

		expect(screen.getByText("Juan Dela Cruz")).toBeInTheDocument()
		expect(screen.getByText("REF-9")).toBeInTheDocument()
		expect(screen.getByText("₱500")).toBeInTheDocument()
	})

	it("opens the ENP's proof inline", async () => {
		render(<AdminQreditBankTransfersContent />)

		await userEvent.click(screen.getByRole("button", { name: "View proof" }))

		await waitFor(() => expect(proofMutate).toHaveBeenCalledWith("pi-1", expect.any(Object)))
		expect(await screen.findByRole("img", { name: "Proof of payment" })).toHaveAttribute(
			"src",
			"https://files.example.test/receipt.png"
		)
	})

	it("confirms a transfer after the admin double-checks", async () => {
		render(<AdminQreditBankTransfersContent />)

		await userEvent.click(screen.getByRole("button", { name: "Confirm" }))
		const dialog = await screen.findByRole("alertdialog")
		await userEvent.click(within(dialog).getByRole("button", { name: "Confirm & add Qredits" }))

		expect(confirmMutate).toHaveBeenCalledWith({ paymentIntentId: "pi-1" }, expect.any(Object))
	})

	it("records the amount received for a postpaid statement transfer", async () => {
		items = [
			{
				...submittedTransfer(),
				kind: "postpaid_statement",
				amountPhp: 40,
				statementAmountPhp: 100,
				amountPaidPhp: 60,
				tokensToCredit: 2,
			},
		]
		render(<AdminQreditBankTransfersContent />)

		await userEvent.click(screen.getByRole("button", { name: "Confirm" }))
		const dialog = await screen.findByRole("alertdialog")
		const amount = within(dialog).getByLabelText("Amount received (₱)")
		expect(amount).toHaveValue(40)
		await userEvent.clear(amount)
		await userEvent.type(amount, "25")
		await userEvent.click(within(dialog).getByRole("button", { name: "Record partial payment" }))

		expect(confirmMutate).toHaveBeenCalledWith(
			{ paymentIntentId: "pi-1", amountReceivedPhp: 25 },
			expect.any(Object)
		)
	})

	it("requires a reason to reject a proof", async () => {
		render(<AdminQreditBankTransfersContent />)

		await userEvent.click(screen.getByRole("button", { name: "Reject" }))
		const dialog = await screen.findByRole("dialog")
		await userEvent.click(within(dialog).getByRole("button", { name: "Reject proof" }))
		expect(rejectMutate).not.toHaveBeenCalled()

		await userEvent.type(within(dialog).getByLabelText("Reason"), "Reference not found")
		await userEvent.click(within(dialog).getByRole("button", { name: "Reject proof" }))

		expect(rejectMutate).toHaveBeenCalledWith(
			{ paymentIntentId: "pi-1", reason: "Reference not found" },
			expect.any(Object)
		)
	})

	it("only offers Confirm and Reject for submitted proofs", () => {
		items = [{ ...submittedTransfer(), proofStatus: "awaiting_proof", hasProof: false }]
		render(<AdminQreditBankTransfersContent />)

		expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "View proof" })).not.toBeInTheDocument()
	})

	it("exports the loaded transfers as PDF", async () => {
		render(<AdminQreditBankTransfersContent />)

		await userEvent.click(
			screen.getByRole("button", { name: "Export loaded bank transfers page as PDF" })
		)

		await waitFor(() =>
			expect(downloadPdf).toHaveBeenCalledWith(
				[expect.objectContaining({ paymentIntentId: "pi-1" })],
				expect.objectContaining({
					scopeLabel: expect.stringContaining("Submitted (to review)"),
				})
			)
		)
	})

	it("disables Save as PDF when the list is empty", () => {
		items = []
		render(<AdminQreditBankTransfersContent />)

		expect(
			screen.getByRole("button", { name: "Export loaded bank transfers page as PDF" })
		).toBeDisabled()
	})
})
