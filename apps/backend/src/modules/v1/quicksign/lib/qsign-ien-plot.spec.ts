import { qsignPlotFieldsComplete } from "./qsign-ien-plot"

// The completeness rule is pure; the DB client is only needed by the notary-row helper.
jest.mock("@/common/database/database.client", () => ({ db: {} }))

const signers = [
	{ id: "s-principal", role: "principal" as const, userId: "u-ada", signedAt: null },
	{ id: "s-witness", role: "witness" as const, userId: "u-wit", signedAt: null },
	{ id: "s-notary", role: "notary" as const, userId: "u-enp", signedAt: null },
]

function signature(quicksignSignerId: string, role: string, type = "signature") {
	return { type, signerUserId: null, quicksignSignerId, role }
}

describe("qsignPlotFieldsComplete (T-012 T4)", () => {
	it("passes when every signer and the ENP have a signature field", () => {
		expect(
			qsignPlotFieldsComplete("p1", signers, [
				signature("s-principal", "principal"),
				signature("s-witness", "witness"),
				signature("s-notary", "notary"),
			])
		).toBe(true)
	})

	it("rejects when a signer has no signature field", () => {
		expect(
			qsignPlotFieldsComplete("p1", signers, [
				signature("s-principal", "principal"),
				signature("s-notary", "notary"),
			])
		).toBe(false)
	})

	it("rejects initials or a date alone", () => {
		expect(
			qsignPlotFieldsComplete("p1", signers, [
				signature("s-principal", "principal"),
				signature("s-witness", "witness", "initials"),
				signature("s-notary", "notary"),
			])
		).toBe(false)
	})

	it("rejects when the ENP has no field, including when no notary row exists yet", () => {
		expect(
			qsignPlotFieldsComplete("p1", signers, [
				signature("s-principal", "principal"),
				signature("s-witness", "witness"),
			])
		).toBe(false)
		expect(
			qsignPlotFieldsComplete(
				"p1",
				signers.filter(signer => signer.role !== "notary"),
				[signature("s-principal", "principal"), signature("s-witness", "witness")]
			)
		).toBe(false)
	})

	it("does not require fields from a party who already signed", () => {
		expect(
			qsignPlotFieldsComplete(
				"p1",
				signers.map(signer =>
					signer.id === "s-witness" ? { ...signer, signedAt: new Date() } : signer
				),
				[signature("s-principal", "principal"), signature("s-notary", "notary")]
			)
		).toBe(true)
	})
})
