import { CTC_INELIGIBLE_MESSAGES, ctcEligibilityOf } from "./ctc-eligibility"

describe("ctcEligibilityOf (RON-152)", () => {
	const plain = Buffer.from("%PDF-1.7 plain")
	const looksEncrypted = (bytes: Uint8Array | Buffer) => Buffer.from(bytes).includes("/Encrypt")

	it("refuses a record with no QuickSign project (e.g. a DocOnChain seal)", () => {
		expect(ctcEligibilityOf({ quicksignProjectId: null, bytes: plain, looksEncrypted })).toEqual({
			eligible: false,
			reason: "no_quicksign_record",
		})
	})

	it("refuses when the sealed PDF bytes are not available", () => {
		expect(ctcEligibilityOf({ quicksignProjectId: "p1", bytes: null, looksEncrypted })).toEqual({
			eligible: false,
			reason: "pdf_unavailable",
		})
		expect(
			ctcEligibilityOf({ quicksignProjectId: "p1", bytes: Buffer.alloc(0), looksEncrypted })
		).toEqual({ eligible: false, reason: "pdf_unavailable" })
	})

	it("refuses a password-protected sealed PDF", () => {
		expect(
			ctcEligibilityOf({
				quicksignProjectId: "p1",
				bytes: Buffer.from("%PDF-1.7 /Encrypt 5 0 R"),
				looksEncrypted,
			})
		).toEqual({ eligible: false, reason: "pdf_encrypted" })
	})

	it("accepts a plain sealed QuickSign PDF", () => {
		expect(ctcEligibilityOf({ quicksignProjectId: "p1", bytes: plain, looksEncrypted })).toEqual({
			eligible: true,
		})
	})

	it("tells the principal what to do for every reason", () => {
		for (const message of Object.values(CTC_INELIGIBLE_MESSAGES)) {
			expect(message).toMatch(/contact your notary/i)
		}
	})
})
