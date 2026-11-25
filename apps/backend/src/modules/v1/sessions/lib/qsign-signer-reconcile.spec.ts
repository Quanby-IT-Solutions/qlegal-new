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
				sync: "reconcile",
				hadPlotted: true,
				preservePlottedProject: true,
				rosterChanged: false,
			})
		).toBe(true)
	})

	it("clears it on a real roster change or a plain re-assign", () => {
		expect(
			keepQsignPlotOnSignerSync({
				sync: "reconcile",
				hadPlotted: true,
				preservePlottedProject: true,
				rosterChanged: true,
			})
		).toBe(false)
		expect(
			keepQsignPlotOnSignerSync({
				sync: "reconcile",
				hadPlotted: true,
				preservePlottedProject: undefined,
				rosterChanged: false,
			})
		).toBe(false)
		expect(
			keepQsignPlotOnSignerSync({
				sync: "reconcile",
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
				sync: "reconcile",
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
				sync: "reconcile",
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

describe("qsignSignerRowsSync scope (QSign IEN)", () => {
	const ien = { signingProvider: "qsign", isPreSigned: false, sessionMode: "in_person" }

	it("IEN QSign projects, including pre-signed, reconcile rows and keep an unchanged plot", () => {
		const sync = qsignSignerRowsSync(ien)
		expect(sync).toBe("reconcile")
		expect(qsignSignerRowsSync({ ...ien, isPreSigned: true })).toBe("reconcile")
		expect(
			keepQsignPlotOnSignerSync({
				sync,
				hadPlotted: true,
				preservePlottedProject: true,
				rosterChanged: false,
				linksSent: true,
			})
		).toBe(true)
	})

	// Each case runs the real session mode through both decisions: the sync path and whether the
	// plot survives, with the inputs that keep an IEN plot (Prepare/Send, unchanged, links sent).
	it.each([
		["REN (remote) on QSign", { ...ien, sessionMode: "remote" }],
		["hybrid on QSign", { ...ien, sessionMode: "hybrid" }],
		["QSign with no known session", { ...ien, sessionMode: null }],
		["DocOnChain IEN", { ...ien, signingProvider: "doconchain" }],
		["DocOnChain pre-signed", { ...ien, signingProvider: "doconchain", isPreSigned: true }],
		["no provider yet", { ...ien, signingProvider: null }],
	])("%s keeps the old delete-and-replace and plot reset", (_label, input) => {
		const sync = qsignSignerRowsSync(input)
		expect(sync).toBe("replace")
		expect(
			keepQsignPlotOnSignerSync({
				sync,
				hadPlotted: true,
				preservePlottedProject: true,
				rosterChanged: false,
				linksSent: true,
			})
		).toBe(false)
		expect(qsignRosterLockedAfterSend({ sync, linksSent: true, rosterChanged: true })).toBe(false)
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

	it("gates the in-place reconcile, the plot keep and the lock on the appointment's session mode", () => {
		expect(method).toContain('if (signerRowsSync === "reconcile") {')
		expect(method).toMatch(
			/qsignSignerRowsSync\(\{\s*signingProvider: quicksignProject\.signingProvider,\s*isPreSigned,\s*sessionMode: apt\.sessionMode,\s*\}\)/
		)
		expect(method).toMatch(/keepQsignPlotOnSignerSync\(\{\s*sync: signerRowsSync,/)
		expect(method).toContain('if (signerRowsSync === "reconcile" && qsignLinksSent) {')
	})

	it("restart-after-decline goes through the same locked path", () => {
		const restart = source.slice(source.indexOf("async restartMeetingDocumentSigning("), start)
		expect(restart).toContain("this.setMeetingDocumentSigners(")
	})
})
