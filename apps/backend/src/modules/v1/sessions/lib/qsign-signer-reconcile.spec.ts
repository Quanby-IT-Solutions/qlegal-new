import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	keepQsignPlotOnSignerSync,
	planQsignSignerReconcile,
	qsignRosterLockedAfterSend,
	qsignSignerRowsSync,
	type DesiredQsignSignerRow,
	type ExistingQsignSignerRow,
} from "./qsign-signer-reconcile"

const existing: ExistingQsignSignerRow[] = [
	{
		id: "s-principal",
		role: "principal",
		email: "Ada@Example.com",
		userId: null,
		sequenceOrder: 1,
	},
	{ id: "s-witness", role: "witness", email: "wit@example.com", userId: "u-wit", sequenceOrder: 2 },
	{ id: "s-notary", role: "notary", email: "enp@example.com", userId: "u-enp", sequenceOrder: 3 },
]

function desired(
	role: DesiredQsignSignerRow["role"],
	email: string,
	userId: string | null,
	sequenceOrder = 0
): DesiredQsignSignerRow {
	return { firstName: "F", lastName: "L", email, role, sequenceOrder, signedAt: null, userId }
}

describe("planQsignSignerReconcile (T-012)", () => {
	it("keeps every signer id when Prepare/Send syncs the same roster (T1)", () => {
		const plan = planQsignSignerReconcile(existing, [
			desired("principal", "ada@example.com", "u-ada"),
			desired("witness", "WIT@example.com ", "u-wit"),
			desired("notary", "enp@example.com", "u-enp"),
		])
		expect(plan.rosterChanged).toBe(false)
		expect(plan.inserts).toEqual([])
		expect(plan.deleteIds).toEqual([])
		expect(plan.updates.map(update => update.id)).toEqual(["s-principal", "s-witness", "s-notary"])
		// The roster sync links the principal's platform user without changing the row id.
		expect(plan.updates[0]!.row.userId).toBe("u-ada")
		expect(plan.updates.map(update => update.sequenceOrder)).toEqual([1, 2, 3])
	})

	it("matches a corrected email by the platform user link, not as a new signer", () => {
		const plan = planQsignSignerReconcile(existing, [
			desired("principal", "ada@example.com", null),
			desired("witness", "new-address@example.com", "u-wit"),
			desired("notary", "enp@example.com", "u-enp"),
		])
		expect(plan.rosterChanged).toBe(false)
		expect(plan.updates.find(update => update.id === "s-witness")?.row.email).toBe(
			"new-address@example.com"
		)
	})

	it("reports a roster change when a signer is added or removed (T3)", () => {
		const removed = planQsignSignerReconcile(existing, [
			desired("principal", "ada@example.com", null),
			desired("notary", "enp@example.com", "u-enp"),
		])
		expect(removed.rosterChanged).toBe(true)
		expect(removed.deleteIds).toEqual(["s-witness"])

		const added = planQsignSignerReconcile(existing, [
			...existing.map(row => desired(row.role, row.email, row.userId)),
			desired("witness", "second@example.com", "u-second"),
		])
		expect(added.rosterChanged).toBe(true)
		expect(added.inserts).toHaveLength(1)
		expect(added.deleteIds).toEqual([])
	})

	it("does not match the same email across roles", () => {
		const plan = planQsignSignerReconcile(
			[{ id: "a", role: "witness", email: "x@example.com", userId: null, sequenceOrder: 1 }],
			[desired("principal", "x@example.com", null)]
		)
		expect(plan.rosterChanged).toBe(true)
		expect(plan.deleteIds).toEqual(["a"])
	})
})

describe("keepQsignPlotOnSignerSync (T-012)", () => {
	it("keeps the plot on Prepare/Send with an unchanged roster (Issue 2/3)", () => {
		expect(
			keepQsignPlotOnSignerSync({
				hadPlotted: true,
				preservePlottedProject: true,
				rosterChanged: false,
			})
		).toBe(true)
	})

	it("clears it on a real roster change or a plain re-assign", () => {
		expect(
			keepQsignPlotOnSignerSync({
				hadPlotted: true,
				preservePlottedProject: true,
				rosterChanged: true,
			})
		).toBe(false)
		expect(
			keepQsignPlotOnSignerSync({
				hadPlotted: true,
				preservePlottedProject: undefined,
				rosterChanged: false,
			})
		).toBe(false)
		expect(
			keepQsignPlotOnSignerSync({
				hadPlotted: false,
				preservePlottedProject: true,
				rosterChanged: false,
			})
		).toBe(false)
	})
})

describe("keepQsignPlotOnSignerSync after Send (T-012 MED 2)", () => {
	it("keeps the plot on any sync of an unchanged roster once links are sent", () => {
		expect(
			keepQsignPlotOnSignerSync({
				hadPlotted: true,
				preservePlottedProject: undefined,
				rosterChanged: false,
				linksSent: true,
			})
		).toBe(true)
	})

	it("never treats a roster change as keepable, sent or not", () => {
		expect(
			keepQsignPlotOnSignerSync({
				hadPlotted: true,
				preservePlottedProject: true,
				rosterChanged: true,
				linksSent: true,
			})
		).toBe(false)
	})
})

describe("qsignRosterLockedAfterSend (T-012 MED 2)", () => {
	it("refuses an add or remove on a live QSign roster after Send", () => {
		expect(
			qsignRosterLockedAfterSend({ sync: "reconcile", linksSent: true, rosterChanged: true })
		).toBe(true)
	})

	it.each([
		["the same people after Send", { sync: "reconcile", linksSent: true, rosterChanged: false }],
		["a change before Send", { sync: "reconcile", linksSent: false, rosterChanged: true }],
		[
			"DocOnChain and pre-signed (replace)",
			{ sync: "replace", linksSent: true, rosterChanged: true },
		],
	] as const)("allows %s", (_label, input) => {
		expect(qsignRosterLockedAfterSend(input)).toBe(false)
	})
})

describe("qsignSignerRowsSync scope (T-012 MED 3, tech lead)", () => {
	// Session mode is not an input: IEN, REN and hybrid QSign documents all take the same path.
	it.each(["in_person (IEN)", "remote (REN)", "hybrid"])(
		"a live QSign %s project reconciles its rows and keeps an unchanged plot",
		() => {
			const sync = qsignSignerRowsSync({ signingProvider: "qsign", isPreSigned: false })
			expect(sync).toBe("reconcile")
			expect(
				keepQsignPlotOnSignerSync({
					hadPlotted: true,
					preservePlottedProject: true,
					rosterChanged: false,
				})
			).toBe(true)
		}
	)

	it.each([
		["DocOnChain", { signingProvider: "doconchain", isPreSigned: false }],
		["DocOnChain pre-signed", { signingProvider: "doconchain", isPreSigned: true }],
		["QSign pre-signed", { signingProvider: "qsign", isPreSigned: true }],
		["no provider yet", { signingProvider: null, isPreSigned: false }],
	])("%s keeps the old delete-and-replace", (_label, input) => {
		expect(qsignSignerRowsSync(input)).toBe("replace")
	})
})

describe("setMeetingDocumentSigners wiring (T-012 MED 2/3)", () => {
	const source = readFileSync(join(__dirname, "../meeting-signers.service.ts"), "utf8")
	const start = source.indexOf("async setMeetingDocumentSigners(")
	const method = source.slice(start, source.indexOf("\n\tasync ", start + 1))

	it("checks the post-Send lock before deleting meeting rows or reconciling signer rows", () => {
		const lock = method.indexOf("qsignRosterLockedAfterSend(")
		expect(lock).toBeGreaterThan(0)
		expect(lock).toBeLessThan(method.indexOf(".delete(meetingSignatureRequests)"))
		expect(lock).toBeLessThan(method.indexOf("applyQsignSignerReconcile("))
	})

	it("gates the in-place reconcile on the provider decision only, with no session-mode gate", () => {
		expect(method).toContain('if (signerRowsSync === "reconcile") {')
		expect(method).toMatch(
			/qsignSignerRowsSync\(\{\s*signingProvider: quicksignProject\.signingProvider,\s*isPreSigned,\s*\}\)/
		)
	})

	it("restart-after-decline goes through the same locked path", () => {
		const restart = source.slice(source.indexOf("async restartMeetingDocumentSigning("), start)
		expect(restart).toContain("this.setMeetingDocumentSigners(")
	})
})
