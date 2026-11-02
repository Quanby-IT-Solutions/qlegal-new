import { describe, expect, it } from "vitest"

import { notarialBookDocumentStatusLines } from "./document-signing-status"

describe("notarialBookDocumentStatusLines", () => {
	it("prints Pre-signed with each party's signing date and place", () => {
		expect(
			notarialBookDocumentStatusLines({
				signingMode: "pre_signed",
				preSignedFacts: [
					{ signedAt: "2026-10-21", signedLocation: "Quezon City" },
					{ signedAt: "2026-10-22", signedLocation: "Makati" },
				],
			})
		).toEqual([
			"Pre-signed",
			"Signed 21 October 2026, Quezon City",
			"Signed 22 October 2026, Makati",
		])
	})

	it("prints a shared date and place once", () => {
		const fact = { signedAt: "2026-10-21", signedLocation: "Quezon City" }
		expect(
			notarialBookDocumentStatusLines({ signingMode: "pre_signed", preSignedFacts: [fact, fact] })
		).toEqual(["Pre-signed", "Signed 21 October 2026, Quezon City"])
	})

	it("prints only For Signature for a live or unknown mode, even with stray facts", () => {
		const preSignedFacts = [{ signedAt: "2026-10-21", signedLocation: "Quezon City" }]
		expect(notarialBookDocumentStatusLines({ signingMode: "live", preSignedFacts })).toEqual([
			"For Signature",
		])
		expect(notarialBookDocumentStatusLines({ signingMode: null })).toEqual(["For Signature"])
	})

	it("says which part is missing for a pre-signed entry", () => {
		expect(
			notarialBookDocumentStatusLines({
				signingMode: "pre_signed",
				preSignedFacts: [
					{ signedAt: null, signedLocation: "Quezon City" },
					{ signedAt: "2026-10-21", signedLocation: "  " },
				],
			})
		).toEqual([
			"Pre-signed",
			"Signed date not recorded, Quezon City",
			"Signed 21 October 2026, place not recorded",
		])
		expect(
			notarialBookDocumentStatusLines({ signingMode: "pre_signed", preSignedFacts: [] })
		).toEqual(["Pre-signed", "Signed date not recorded, place not recorded"])
	})

	it("keeps a date it cannot parse as typed", () => {
		expect(
			notarialBookDocumentStatusLines({
				signingMode: "pre_signed",
				preSignedFacts: [{ signedAt: "Oct 21", signedLocation: "Pasay" }],
			})
		).toEqual(["Pre-signed", "Signed Oct 21, Pasay"])
	})
})
