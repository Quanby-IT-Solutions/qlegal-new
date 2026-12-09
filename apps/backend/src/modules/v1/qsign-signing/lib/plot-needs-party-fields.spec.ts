import { qsignPlotNeedsPartyFields } from "./plot-needs-party-fields"

describe("qsignPlotNeedsPartyFields", () => {
	it("needs party fields while a principal still signs (live document)", () => {
		expect(
			qsignPlotNeedsPartyFields([
				{ role: "principal", signedAt: null },
				{ role: "notary", signedAt: null },
			])
		).toBe(true)
	})

	it("needs party fields for a witness added later to a pre-signed document", () => {
		expect(
			qsignPlotNeedsPartyFields([
				{ role: "principal", signedAt: new Date("2026-12-08T02:00:00Z") },
				{ role: "witness", signedAt: null },
				{ role: "notary", signedAt: null },
			])
		).toBe(true)
	})

	it("needs none when every party signed the uploaded PDF (pre-signed, ENP only)", () => {
		expect(
			qsignPlotNeedsPartyFields([
				{ role: "principal", signedAt: "2026-12-08T02:00:00.000Z" },
				{ role: "notary", signedAt: null },
			])
		).toBe(false)
	})

	it("mixed: one presigned principal plus one unsigned principal keeps the party fields", () => {
		expect(
			qsignPlotNeedsPartyFields([
				{ role: "principal", signedAt: "2026-12-08T02:00:00.000Z" },
				{ role: "principal", signedAt: null },
				{ role: "notary", signedAt: null },
			])
		).toBe(true)
	})

	it("all presigned: several principals signed on upload need no party field", () => {
		expect(
			qsignPlotNeedsPartyFields([
				{ role: "principal", signedAt: "2026-12-08T02:00:00.000Z" },
				{ role: "principal", signedAt: new Date("2026-12-08T02:00:00Z") },
				{ role: "notary", signedAt: null },
			])
		).toBe(false)
	})

	it("needs none when only the ENP is on the roster", () => {
		expect(qsignPlotNeedsPartyFields([{ role: "notary", signedAt: null }])).toBe(false)
	})
})
