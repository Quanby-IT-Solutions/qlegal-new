import { readFileSync } from "node:fs"
import { join } from "node:path"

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

	it("passes when clients have fields even without an ENP body field", () => {
		expect(
			qsignPlotFieldsComplete("p1", signers, [
				signature("s-principal", "principal"),
				signature("s-witness", "witness"),
			])
		).toBe(true)
		expect(
			qsignPlotFieldsComplete(
				"p1",
				signers.filter(signer => signer.role !== "notary"),
				[signature("s-principal", "principal"), signature("s-witness", "witness")]
			)
		).toBe(true)
	})

	it("does not require fields from a party who already signed", () => {
		expect(
			qsignPlotFieldsComplete(
				"p1",
				signers.map(signer =>
					signer.id === "s-witness" ? { ...signer, signedAt: new Date() } : signer
				),
				[signature("s-principal", "principal")]
			)
		).toBe(true)
	})
})

describe("markPlotComplete (T-012 LOW 6)", () => {
	const source = readFileSync(join(__dirname, "../quicksign.service.ts"), "utf8")
	const start = source.indexOf("async markPlotComplete(")
	const qsignBranch = source.slice(
		start,
		source.indexOf("Plot confirmation is only available", start)
	)

	it("copies the plot to meeting scope and sets plotCompletedAt in one transaction", () => {
		const tx = qsignBranch.indexOf("await db.transaction(async tx => {")
		const copy = qsignBranch.indexOf("await materializeQsignFieldsToMeetingScope(", tx)
		const mark = qsignBranch.indexOf(".set({ plotCompletedAt: now", tx)
		expect(tx).toBeGreaterThan(0)
		expect(copy).toBeGreaterThan(tx)
		expect(qsignBranch.slice(copy, mark)).toMatch(/\},\s*tx\s*\)/)
		expect(mark).toBeGreaterThan(copy)
		expect(qsignBranch.slice(tx, mark)).toContain("await tx")
		// No plot write outside that transaction.
		expect(qsignBranch.slice(0, tx)).not.toContain("plotCompletedAt: now")
	})
})

describe("IEN-only gates in quicksign.service (T-012, Ken)", () => {
	const source = readFileSync(join(__dirname, "../quicksign.service.ts"), "utf8")
	const method = (name: string) => {
		const start = source.indexOf(`async ${name}(`)
		return source.slice(start, source.indexOf("\n\tasync ", start + 1))
	}

	it("creates the ENP row on load for IEN only", () => {
		const getOne = source.slice(source.indexOf("await ensureQsignNotarySignerRow(row.id") - 200)
		expect(getOne.slice(0, 260)).toContain("if (await this.isIenSinglePlot(row)) {")
	})

	it("locks addSigner and setQuoteSigners after Send for IEN only", () => {
		expect(method("addSigner")).toContain("const liveQsign = await this.isIenSinglePlot(row)")
		expect(method("setQuoteSignersInternal")).toContain(
			"const liveQsign = !isPreSigned && (await this.isIenSinglePlot(row))"
		)
	})

	it("runs the full-plot check for all QSign modes; meeting copy stays IEN-only", () => {
		const mark = method("markPlotComplete")
		expect(mark).toContain("await this.assertQsignPlotComplete(row.id)")
		expect(mark).not.toContain("if (ienFieldPlot) await this.assertQsignPlotComplete(")
		expect(mark).toContain("if (ienFieldPlot && appointmentId) {")
	})

	it("gates every finalize re-check on the appointment being linked", () => {
		const calls = source.split("await this.assertQsignPlotKeptAndMaterialized(").slice(1)
		const guards = source
			.split("await this.assertQsignPlotKeptAndMaterialized(")
			.slice(0, -1)
			.map(before => before.slice(-120))
		expect(calls).toHaveLength(3)
		for (const guard of guards) {
			expect(guard).toMatch(
				/if \(await this\.isQsignIenFieldPlot\(row, [\w.]+\)\) \{\s*$/
			)
		}
	})
})
