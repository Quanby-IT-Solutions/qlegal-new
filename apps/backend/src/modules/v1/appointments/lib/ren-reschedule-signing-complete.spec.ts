import {
	REN_RESCHEDULE_ALL_DOCUMENTS_SIGNED_MESSAGE,
	renRescheduleBlockedByCompletedSigning,
} from "./ren-reschedule-signing-complete"

describe("renRescheduleBlockedByCompletedSigning", () => {
	it("allows when there are no MSR rows yet", () => {
		expect(renRescheduleBlockedByCompletedSigning([])).toBe(false)
	})

	it("allows when any signer is still pending", () => {
		expect(
			renRescheduleBlockedByCompletedSigning([
				{ status: "signed" },
				{ status: "pending" },
			])
		).toBe(false)
	})

	it("blocks when every MSR row is signed", () => {
		expect(
			renRescheduleBlockedByCompletedSigning([
				{ status: "signed" },
				{ status: "signed" },
			])
		).toBe(true)
	})

	it("blocks when parent and child rows are all signed", () => {
		const parentAndChild = [
			{ status: "signed" },
			{ status: "signed" },
			{ status: "signed" },
		]
		expect(renRescheduleBlockedByCompletedSigning(parentAndChild)).toBe(true)
	})
})

describe("REN_RESCHEDULE_ALL_DOCUMENTS_SIGNED_MESSAGE", () => {
	it("explains why reschedule is blocked", () => {
		expect(REN_RESCHEDULE_ALL_DOCUMENTS_SIGNED_MESSAGE).toMatch(/already been signed/i)
	})
})
