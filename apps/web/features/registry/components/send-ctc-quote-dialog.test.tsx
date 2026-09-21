import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { EnbAccessRequest } from "@repo/contracts"

import { SendCtcQuoteDialog } from "./send-ctc-quote-dialog"

const mutateAsync = vi.fn(async () => undefined)

vi.mock("@/features/registry/api/registry.hooks", () => ({
	useSendCtcQuoteMutation: () => ({ mutateAsync, isPending: false }),
}))

const request: EnbAccessRequest = {
	id: "ctc-1",
	enpUserId: "enp-1",
	registryActId: "act-1",
	bookNo: "6",
	requestType: "copy",
	requestMode: "entry",
	certifiedTrueCopy: true,
	requesterUserId: "client-1",
	appointmentId: "appointment-1",
	documentFileObjectId: "file-1",
	requesterName: "Client One",
	requesterAddress: "Manila",
	lawfulPurpose: "Personal records",
	requesterSignatureImageData: "data:image/png;base64,signature",
	requesterSignatureFileObjectId: null,
	identityEvidenceFileObjectId: null,
	enbComplianceForm: null,
	requesterPaymentMethod: "online",
	quotedFeePhp: null,
	quoteSentAt: null,
	paymentIntentId: null,
	ctcPaymentStatus: null,
	outcome: "pending",
	refusalReason: null,
	enpSignatureImageData: null,
	ctcComplianceForm: null,
	requestedAt: "2026-09-21T00:00:00.000Z",
	decidedAt: null,
	registryActTitle: "Affidavit",
	entryNumber: "Book 6 / Entry 103",
	createdAt: new Date("2026-09-21T00:00:00.000Z"),
	updatedAt: new Date("2026-09-21T00:00:00.000Z"),
}

describe("SendCtcQuoteDialog", () => {
	beforeEach(() => {
		mutateAsync.mockClear()
	})

	it("validates and sends an integer PHP quote", async () => {
		const user = userEvent.setup()
		render(<SendCtcQuoteDialog open onOpenChange={vi.fn()} request={request} />)

		await user.type(screen.getByRole("spinbutton", { name: "Fee (PHP)" }), "250")
		await user.click(screen.getByRole("button", { name: "Send quote" }))

		expect(mutateAsync).toHaveBeenCalledWith({ id: "ctc-1", feePhp: 250 })
	})

	it("rejects a fractional PHP quote instead of silently rounding it", async () => {
		const user = userEvent.setup()
		render(<SendCtcQuoteDialog open onOpenChange={vi.fn()} request={request} />)

		await user.type(screen.getByRole("spinbutton", { name: "Fee (PHP)" }), "250.75")
		await user.click(screen.getByRole("button", { name: "Send quote" }))

		expect(screen.getByRole("alert")).toHaveTextContent("Enter a whole-peso fee of at least ₱1")
		expect(mutateAsync).not.toHaveBeenCalled()
	})
})
