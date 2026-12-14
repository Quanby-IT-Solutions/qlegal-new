import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { ExternalQuotePaymentSummary } from "@repo/contracts"

import { ExternalPaymentPanel } from "./external-payment-panel"

const mutateAsync = vi.fn()
const uploadQuotePaymentProof = vi.fn()

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useSubmitExternalQuotePaymentMutation: () => ({ mutateAsync, isPending: false }),
}))

vi.mock("@/features/appointments/lib/upload-quote-payment-proof", async importOriginal => {
	const actual =
		await importOriginal<typeof import("@/features/appointments/lib/upload-quote-payment-proof")>()
	return {
		...actual,
		uploadQuotePaymentProof: (...args: unknown[]) => uploadQuotePaymentProof(...args),
	}
})

function summary(
	overrides: Partial<ExternalQuotePaymentSummary> = {}
): ExternalQuotePaymentSummary {
	return {
		details: { method: "gcash", accountName: "Juan Dela Cruz", accountNumber: "09171234567" },
		proofStatus: "awaiting_proof",
		referenceNo: null,
		proofSubmittedAt: null,
		rejectionReason: null,
		hasProof: false,
		...overrides,
	}
}

const scrollIntoView = vi.fn()

describe("ExternalPaymentPanel", () => {
	beforeEach(() => {
		mutateAsync.mockReset().mockResolvedValue({})
		uploadQuotePaymentProof.mockReset().mockResolvedValue({ fileObjectId: "file-1" })
		scrollIntoView.mockReset()
		Element.prototype.scrollIntoView = scrollIntoView
	})

	it("shows where to pay and the amount", () => {
		render(<ExternalPaymentPanel appointmentId="apt-1" summary={summary()} amountDuePhp={1500} />)

		expect(screen.getByText("GCash")).toBeInTheDocument()
		expect(screen.getByText("Juan Dela Cruz")).toBeInTheDocument()
		expect(screen.getByText("09171234567")).toBeInTheDocument()
		expect(screen.getByText("₱1,500")).toBeInTheDocument()
	})

	it("uploads the proof and submits it with the reference number", async () => {
		const user = userEvent.setup()
		render(<ExternalPaymentPanel appointmentId="apt-1" summary={summary()} amountDuePhp={1500} />)

		const file = new File(["receipt"], "receipt.png", { type: "image/png" })
		await user.type(screen.getByLabelText("Reference number"), "REF-123")
		await user.upload(screen.getByLabelText("Receipt or screenshot"), file)
		await user.click(screen.getByRole("button", { name: "Submit proof of payment" }))

		await waitFor(() =>
			expect(mutateAsync).toHaveBeenCalledWith({
				id: "apt-1",
				proofFileObjectId: "file-1",
				referenceNo: "REF-123",
			})
		)
		expect(uploadQuotePaymentProof).toHaveBeenCalledWith("apt-1", file)
	})

	it("retries the proof submit without uploading the same receipt again", async () => {
		mutateAsync.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({})
		const user = userEvent.setup()
		render(<ExternalPaymentPanel appointmentId="apt-1" summary={summary()} amountDuePhp={1500} />)

		const file = new File(["receipt"], "receipt.png", { type: "image/png" })
		await user.type(screen.getByLabelText("Reference number"), "REF-123")
		await user.upload(screen.getByLabelText("Receipt or screenshot"), file)
		await user.click(screen.getByRole("button", { name: "Submit proof of payment" }))

		await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
		await user.click(screen.getByRole("button", { name: "Submit proof of payment" }))

		await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2))
		expect(uploadQuotePaymentProof).toHaveBeenCalledTimes(1)
	})

	it("asks for a receipt before submitting", async () => {
		const user = userEvent.setup()
		render(<ExternalPaymentPanel appointmentId="apt-1" summary={summary()} amountDuePhp={1500} />)

		await user.type(screen.getByLabelText("Reference number"), "REF-123")
		await user.click(screen.getByRole("button", { name: "Submit proof of payment" }))

		expect(screen.getByRole("alert")).toHaveTextContent("Attach a screenshot or receipt")
		expect(uploadQuotePaymentProof).not.toHaveBeenCalled()
	})

	it("shows the waiting state once proof is submitted", () => {
		render(
			<ExternalPaymentPanel
				appointmentId="apt-1"
				summary={summary({ proofStatus: "submitted", referenceNo: "REF-9", hasProof: true })}
				amountDuePhp={1500}
			/>
		)

		expect(screen.getByText("Waiting for your notary to confirm")).toBeInTheDocument()
		expect(screen.getByText(/reference REF-9/)).toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Submit proof of payment" })
		).not.toBeInTheDocument()
	})

	it("shows the rejection reason and lets the client resubmit", () => {
		render(
			<ExternalPaymentPanel
				appointmentId="apt-1"
				summary={summary({ proofStatus: "rejected", rejectionReason: "Amount not received" })}
				amountDuePhp={1500}
			/>
		)

		expect(screen.getByText("Amount not received")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit proof of payment" })).toBeInTheDocument()
	})
	it("renders a footer Submit into the sheet slot and submits the same form", async () => {
		const user = userEvent.setup()
		const slot = document.createElement("div")
		document.body.appendChild(slot)
		render(
			<ExternalPaymentPanel
				appointmentId="apt-1"
				summary={summary()}
				amountDuePhp={1500}
				submitContainer={slot}
			/>
		)

		expect(
			screen.queryByRole("button", { name: "Submit proof of payment" })
		).not.toBeInTheDocument()
		const submitButton = within(slot).getByRole("button", { name: "Submit" })
		expect(submitButton).toHaveClass("rounded-xl", "h-12", "text-base")
		expect(submitButton).not.toHaveClass("rounded-full")
		expect(submitButton).toHaveAttribute("form", "external-proof-form-apt-1")

		const file = new File(["receipt"], "receipt.png", { type: "image/png" })
		await user.type(screen.getByLabelText("Reference number"), "REF-123")
		await user.upload(screen.getByLabelText("Receipt or screenshot"), file)
		await user.click(submitButton)

		await waitFor(() =>
			expect(mutateAsync).toHaveBeenCalledWith({
				id: "apt-1",
				proofFileObjectId: "file-1",
				referenceNo: "REF-123",
			})
		)
		slot.remove()
	})

	it("keeps the footer Submit validation: asks for a receipt first", async () => {
		const user = userEvent.setup()
		const slot = document.createElement("div")
		document.body.appendChild(slot)
		render(
			<ExternalPaymentPanel
				appointmentId="apt-1"
				summary={summary()}
				amountDuePhp={1500}
				submitContainer={slot}
			/>
		)

		await user.click(within(slot).getByRole("button", { name: "Submit" }))
		expect(screen.getByRole("alert")).toHaveTextContent(/Attach a screenshot or receipt/)
		expect(mutateAsync).not.toHaveBeenCalled()
		slot.remove()
	})

	it("footer Submit with no receipt scrolls to and focuses the receipt input", async () => {
		const user = userEvent.setup()
		const slot = document.createElement("div")
		document.body.appendChild(slot)
		render(
			<ExternalPaymentPanel
				appointmentId="apt-1"
				summary={summary()}
				amountDuePhp={1500}
				submitContainer={slot}
			/>
		)

		await user.type(screen.getByLabelText("Reference number"), "REF-123")
		await user.click(within(slot).getByRole("button", { name: "Submit" }))

		const receipt = screen.getByLabelText("Receipt or screenshot")
		expect(screen.getByRole("alert")).toHaveTextContent(/Attach a screenshot or receipt/)
		expect(receipt).toHaveAttribute("aria-invalid", "true")
		await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" }))
		await waitFor(() => expect(receipt).toHaveFocus())
		expect(mutateAsync).not.toHaveBeenCalled()
		slot.remove()
	})

	it("renders a waiting status in the footer once proof is submitted", () => {
		const slot = document.createElement("div")
		document.body.appendChild(slot)
		render(
			<ExternalPaymentPanel
				appointmentId="apt-1"
				summary={summary({ proofStatus: "submitted", referenceNo: "REF-1", hasProof: true })}
				amountDuePhp={1500}
				submitContainer={slot}
			/>
		)
		expect(screen.getByText("Waiting for your notary to confirm")).toBeInTheDocument()
		const waiting = within(slot).getByRole("status")
		expect(waiting).toHaveTextContent("Awaiting approval")
		expect(waiting).toHaveAttribute("data-proof-submit", "")
		expect(waiting).toHaveAttribute("data-proof-waiting", "")
		expect(waiting).toHaveClass("text-sm", "whitespace-nowrap")
		expect(waiting).not.toHaveClass("h-12", "rounded-xl", "bg-muted")
		expect(within(slot).queryByRole("button", { name: "Submit" })).not.toBeInTheDocument()
		expect(screen.queryByText(/Upload your proof of payment/)).not.toBeInTheDocument()
		expect(screen.queryByText("Waiting for your notary to approve your payment")).not.toBeInTheDocument()
		slot.remove()
	})

	it("renders footer Submit again after the proof is rejected", () => {
		const slot = document.createElement("div")
		document.body.appendChild(slot)
		render(
			<ExternalPaymentPanel
				appointmentId="apt-1"
				summary={summary({ proofStatus: "rejected", rejectionReason: "Amount not received" })}
				amountDuePhp={1500}
				submitContainer={slot}
			/>
		)
		expect(within(slot).getByRole("button", { name: "Submit" })).toBeInTheDocument()
		expect(screen.queryByText("Awaiting approval")).not.toBeInTheDocument()
		expect(
			screen.queryByText("Waiting for your notary to approve your payment")
		).not.toBeInTheDocument()
		slot.remove()
	})

	it("desktop submitted state keeps the inline waiting alert and no footer status", () => {
		const { container } = render(
			<ExternalPaymentPanel
				appointmentId="apt-1"
				summary={summary({ proofStatus: "submitted", referenceNo: "REF-1", hasProof: true })}
				amountDuePhp={1500}
			/>
		)
		expect(screen.getByText("Waiting for your notary to confirm")).toBeInTheDocument()
		expect(screen.queryByText("Awaiting approval")).not.toBeInTheDocument()
		expect(
			screen.queryByText("Waiting for your notary to approve your payment")
		).not.toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Submit proof of payment" })
		).not.toBeInTheDocument()
		expect(container.querySelector("[data-proof-submit]")).toBeNull()
		expect(container.querySelector("[data-proof-waiting]")).toBeNull()
	})
})
