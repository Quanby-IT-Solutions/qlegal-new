import {
	keepQsignPlotOnSignerSync,
	planQsignSignerReconcile,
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
