import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { ExternalTokenPurchaseSummary, TokenPurchaseStatus } from "@repo/contracts"

import { ExternalTokenPurchasePanel } from "./external-token-purchase-panel"

const submitProof = vi.fn()
const cancelPurchase = vi.fn()
const uploadProof = vi.fn()

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("../api/tokens.hooks", () => ({
	useSubmitExternalTokenPurchaseProofMutation: () => ({
		mutateAsync: submitProof,
		isPending: false,
	}),
	useCancelExternalTokenPurchaseMutation: () => ({ mutateAsync: cancelPurchase, isPending: false }),
}))
vi.mock("../lib/upload-qredit-purchase-proof", () => ({
	uploadQreditPurchaseProof: (...args: unknown[]) => uploadProof(...args),
}))

function makeStatus(
	externalPayment: Partial<ExternalTokenPurchaseSummary> = {},
	paid = false
): TokenPurchaseStatus {
	return {
		paymentIntentId: "pi-ext",
		status: paid ? "succeeded" : "pending",
		paid,
		amountPhp: 500,
		tokensToCredit: 10,
		checkoutUrl: null,
		qrCode: null,
		selectedPaymentBrand: "Bank transfer to Quanby",
		billerooInvoiceReference: null,
		billerooPaymentEmail: null,
		externalPayment: {
			proofStatus: "awaiting_proof",
			referenceNo: null,
			proofSubmittedAt: null,
			rejectionReason: null,
			hasProof: false,
			...externalPayment,
		},
	} as TokenPurchaseStatus
}

function renderPanel(status: TokenPurchaseStatus) {
	const handlers = { onCancelled: vi.fn(), onBuyMore: vi.fn(), onDone: vi.fn() }
	render(<ExternalTokenPurchasePanel status={status} {...handlers} />)
	return handlers
}

describe("ExternalTokenPurchasePanel", () => {
	beforeEach(() => {
		submitProof.mockReset()
		cancelPurchase.mockReset()
		uploadProof.mockReset()
	})

	it("shows Quanby's accounts and the amount to transfer", () => {
		renderPanel(makeStatus())

		expect(screen.getByText("QUANBY SOLUTIONS INC")).toBeInTheDocument()
		expect(screen.getByText("6272-1130-23")).toBeInTheDocument()
		expect(screen.getByText("Landbank Rotonda Branch")).toBeInTheDocument()
		expect(screen.getByText("₱500")).toBeInTheDocument()
	})

	it("requires the receipt and reference number before submitting", async () => {
		renderPanel(makeStatus())

		await userEvent.click(screen.getByRole("button", { name: "Submit proof of payment" }))
		expect(screen.getByRole("alert")).toHaveTextContent("Attach a screenshot or receipt")

		const file = new File(["png"], "receipt.png", { type: "image/png" })
		await userEvent.upload(screen.getByLabelText("Receipt or screenshot"), file)
		await userEvent.click(screen.getByRole("button", { name: "Submit proof of payment" }))
		expect(screen.getByRole("alert")).toHaveTextContent("Enter the reference number")
		expect(uploadProof).not.toHaveBeenCalled()
	})

	it("uploads the receipt and submits it with the reference number", async () => {
		uploadProof.mockResolvedValue({ fileObjectId: "file-1" })
		submitProof.mockResolvedValue({})
		renderPanel(makeStatus())

		const file = new File(["png"], "receipt.png", { type: "image/png" })
		await userEvent.type(screen.getByLabelText("Reference number"), " REF-9 ")
		await userEvent.upload(screen.getByLabelText("Receipt or screenshot"), file)
		await userEvent.click(screen.getByRole("button", { name: "Submit proof of payment" }))

		await waitFor(() =>
			expect(submitProof).toHaveBeenCalledWith({
				paymentIntentId: "pi-ext",
				proofFileObjectId: "file-1",
				referenceNo: "REF-9",
			})
		)
		expect(uploadProof).toHaveBeenCalledWith("pi-ext", file)
	})

	it("cancels the purchase", async () => {
		cancelPurchase.mockResolvedValue({})
		const { onCancelled } = renderPanel(makeStatus())

		await userEvent.click(screen.getByRole("button", { name: "Cancel purchase" }))

		await waitFor(() => expect(onCancelled).toHaveBeenCalled())
		expect(cancelPurchase).toHaveBeenCalledWith("pi-ext")
	})

	it("shows the rejection reason so the ENP can resubmit", () => {
		renderPanel(makeStatus({ proofStatus: "rejected", rejectionReason: "Wrong amount" }))

		expect(screen.getByText("Quanby couldn't confirm your transfer")).toBeInTheDocument()
		expect(screen.getByText("Wrong amount")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit proof of payment" })).toBeInTheDocument()
	})

	it("waits for Quanby while the proof is under review", () => {
		renderPanel(makeStatus({ proofStatus: "submitted", referenceNo: "REF-9", hasProof: true }))

		expect(screen.getByText("Under review by Quanby")).toBeInTheDocument()
		expect(screen.getByText(/reference REF-9/)).toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Submit proof of payment" })
		).not.toBeInTheDocument()
	})

	it("confirms the Qredits were added", async () => {
		const { onDone } = renderPanel(makeStatus({ proofStatus: "confirmed" }, true))

		expect(screen.getByText("Qredits added")).toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Done" }))
		expect(onDone).toHaveBeenCalled()
	})
})
