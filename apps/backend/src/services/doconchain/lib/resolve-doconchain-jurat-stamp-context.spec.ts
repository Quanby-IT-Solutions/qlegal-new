import { readFileSync } from "node:fs"
import { join } from "node:path"

import { pickBestEdstReceipt, scoreEdstReceipt } from "./edst-receipt-pick"

describe("pickBestEdstReceipt", () => {
	const quoteOnly = {
		transactionNo: null,
		paidAt: null,
		amountCentavos: 3000,
		atcCode: "DST114",
	}
	const fullReceipt = {
		transactionNo: "1234565743",
		paidAt: new Date("2026-10-23T07:45:00.000Z"),
		amountCentavos: 3000,
		atcCode: "DST114",
	}

	it("scores a complete BIR receipt higher than quote-only amount/ATC", () => {
		expect(scoreEdstReceipt(fullReceipt)).toBeGreaterThan(scoreEdstReceipt(quoteOnly))
	})

	it("prefers the review upload receipt over an incomplete appointment copy", () => {
		expect(pickBestEdstReceipt(quoteOnly, fullReceipt)).toEqual(fullReceipt)
		expect(pickBestEdstReceipt(fullReceipt, quoteOnly)).toEqual(fullReceipt)
	})

	it("returns null when no candidate has eDST fields", () => {
		expect(pickBestEdstReceipt(null, undefined)).toBeNull()
	})
})

describe("resolve-doconchain-jurat-stamp-context IEN file fork", () => {
	const source = readFileSync(join(__dirname, "resolve-doconchain-jurat-stamp-context.ts"), "utf8")

	it("follows the QuickSign project link to the original review upload for eDST", () => {
		expect(source).toMatch(/quicksignProjectId, quicksign\.id/)
		expect(source).toMatch(/reviewViaQuicksign/)
		expect(source).toMatch(/pickBestEdstReceipt/)
		expect(source).toMatch(
			/apptDoc\?\.edstCount \?\? reviewDoc\?\.edstCount \?\? reviewViaQuicksign\?\.edstCount/
		)
	})

	it("loads per-stamp amount and ATC rows for the certificate", () => {
		expect(source).toMatch(/edstStamps: appointmentDocuments\.edstStamps/)
		expect(source).toMatch(/edstStamps: documentReviewRequestFiles\.edstStamps/)
		expect(source).toMatch(/resolveEdstStampsFromRow/)
		expect(source).toMatch(/stamps,/)
	})

	it("lists principals and witnesses on the certificate (not only affiants)", () => {
		expect(source).toMatch(
			/inArray\(meetingSignatureRequests\.signerRole, \["principal", "witness"\]\)/
		)
		expect(source).toMatch(/inArray\(quicksignSigners\.role, \["principal", "witness"\]\)/)
		expect(source).not.toMatch(/Affiants only — witnesses and the ENP are not listed/)
	})

	it("exports a party-count helper for the create-time certificate guard", () => {
		expect(source).toMatch(/export async function countDoconchainCertificatePartyCandidates/)
	})
})
