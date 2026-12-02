import { notarialRecordStepEmails } from "./notarial-record-step-emails"
import { notarialNextStatus, notarialTransitionError } from "./notarial-record-workflow"

describe("inspection fee (RON-158)", () => {
	const inspection = (status: string) => ({ kind: "inspection" as const, status })

	it("lets the ENP quote a fee while reviewing an inspection", () => {
		expect(notarialTransitionError("sendFeeQuote", inspection("under_review"))).toBeNull()
		expect(notarialNextStatus("sendFeeQuote", inspection("under_review"))).toBe(
			"awaiting_payment"
		)
		expect(notarialTransitionError("sendFeeQuote", inspection("approved_scheduled"))).not.toBeNull()
	})

	it("takes a direct payment and the ENP's confirmation", () => {
		expect(notarialTransitionError("submitPayment", inspection("awaiting_payment"))).toBeNull()
		expect(notarialTransitionError("confirmPayment", inspection("awaiting_payment"))).toBeNull()
		expect(notarialNextStatus("confirmPayment", inspection("awaiting_payment"))).toBe("paid")
	})

	it("blocks approval until a quoted fee is paid, then approves from Paid", () => {
		expect(notarialTransitionError("approveInspection", inspection("awaiting_payment"))).not.toBeNull()
		expect(notarialTransitionError("approveInspection", inspection("paid"))).toBeNull()
		expect(notarialNextStatus("approveInspection", inspection("paid"))).toBe("approved_scheduled")
	})

	it("still approves straight from review when there is no fee", () => {
		expect(notarialTransitionError("approveInspection", inspection("under_review"))).toBeNull()
	})

	it("can decline while the fee is pending or paid", () => {
		expect(notarialTransitionError("declineInspection", inspection("awaiting_payment"))).toBeNull()
		expect(notarialTransitionError("declineInspection", inspection("paid"))).toBeNull()
	})

	it("keeps the reproduction fee path unchanged", () => {
		const rep = { kind: "reproduction" as const, status: "accepted" }
		expect(notarialTransitionError("sendFeeQuote", rep)).toBeNull()
		expect(notarialTransitionError("startVerification", { ...rep, status: "paid" })).toBeNull()
	})

	it("sends the inspection fee and payment emails to the principal only", () => {
		const ctx = {
			kind: "inspection" as const,
			requestId: "r1",
			referenceNo: "INS-1",
			documentTitle: "Deed",
			principalName: "Ana",
			principalEmail: "ana@example.com",
			enpEmail: "enp@example.com",
			appUrl: "https://app.example",
			feePhp: 500,
		}
		const quote = notarialRecordStepEmails("fee_quote_sent", ctx)
		expect(quote.map(m => [m.to, m.template])).toEqual([
			["ana@example.com", "notarial_inspection_fee_quote"],
		])
		const paid = notarialRecordStepEmails("payment_confirmed", ctx)
		expect(paid.map(m => [m.to, m.template])).toEqual([
			["ana@example.com", "notarial_inspection_payment_confirmed"],
		])
	})
})