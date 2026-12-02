import { loadCeremonySignatures } from "./qsign-notarize-package"

jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))

/** Just enough of a transaction for `select().from().where()`. */
function txReturning(rows: Record<string, unknown>[]) {
	return {
		select: () => ({
			from: () => ({
				where: async () => rows,
			}),
		}),
	} as never
}

function row(overrides: Record<string, unknown> = {}) {
	return {
		id: "field-1",
		role: "principal",
		type: "signature",
		purpose: null,
		page: 1,
		x: 72,
		y: 140,
		width: 160,
		height: 40,
		rotation: 0,
		signatureValue: "Ada Lovelace",
		signatureType: "typed",
		...overrides,
	}
}

const scope = { kind: "quicksign" as const, quicksignProjectId: "project-1" }

describe("loadCeremonySignatures rotation (AD4)", () => {
	it("hands the signer's stored rotation to the merge", async () => {
		const signatures = await loadCeremonySignatures(
			txReturning([
				row({ id: "upright" }),
				row({ id: "quarter", rotation: 90 }),
				row({ id: "half", rotation: 180 }),
				row({ id: "three-quarter", type: "initials", rotation: 270 }),
			]),
			scope
		)
		expect(signatures.map(signature => [signature.id, signature.rotation])).toEqual([
			["upright", 0],
			["quarter", 90],
			["half", 180],
			["three-quarter", 270],
		])
	})

	it("treats an unsupported stored angle as upright", async () => {
		const [signature] = await loadCeremonySignatures(txReturning([row({ rotation: 45 })]), scope)
		expect(signature?.rotation).toBe(0)
	})

	it("leaves the locked certificate slot to the certificate renderer", async () => {
		const signatures = await loadCeremonySignatures(
			txReturning([
				row({ id: "cert", role: "notary", purpose: "notary_certificate_signature", rotation: 90 }),
				row({ id: "mine", rotation: 90 }),
			]),
			scope
		)
		expect(signatures.map(signature => signature.id)).toEqual(["mine"])
	})

	it("prints filled text and date fields when includeTextFields is on", async () => {
		const signatures = await loadCeremonySignatures(
			txReturning([
				row({ id: "sig", type: "signature" }),
				row({
					id: "text-1",
					type: "text",
					signatureType: "typed",
					signatureValue: "Affidavit of support",
				}),
				row({
					id: "date-1",
					type: "date",
					signatureType: "typed",
					signatureValue: "December 1, 2026",
				}),
			]),
			scope,
			{ includeTextFields: true }
		)
		expect(signatures.map(signature => [signature.id, signature.signatureValue, signature.signatureType])).toEqual([
			["sig", "Ada Lovelace", "typed"],
			["text-1", "Affidavit of support", "typed"],
			["date-1", "December 1, 2026", "typed"],
		])
	})

	it("skips text and date fields when includeTextFields is off", async () => {
		const signatures = await loadCeremonySignatures(
			txReturning([
				row({ id: "sig", type: "signature" }),
				row({ id: "text-1", type: "text", signatureType: "typed", signatureValue: "Hidden" }),
				row({ id: "date-1", type: "date", signatureType: "typed", signatureValue: "Hidden" }),
			]),
			scope
		)
		expect(signatures.map(signature => signature.id)).toEqual(["sig"])
	})
})
