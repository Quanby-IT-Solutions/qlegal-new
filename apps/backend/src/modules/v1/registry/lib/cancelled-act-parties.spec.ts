import {
	registryActHasSyncablePrincipal,
	shouldSkipScSyncForIncompleteAct,
} from "./cancelled-act-parties"

describe("registryActHasSyncablePrincipal", () => {
	it("rejects empty or pending parties", () => {
		expect(registryActHasSyncablePrincipal([])).toBe(false)
		expect(registryActHasSyncablePrincipal(null)).toBe(false)
		expect(registryActHasSyncablePrincipal([{ name: "Pending", role: "Principal" }])).toBe(
			false
		)
	})

	it("accepts a real principal name", () => {
		expect(
			registryActHasSyncablePrincipal([{ name: "Juan Dela Cruz", role: "Principal" }])
		).toBe(true)
		expect(
			registryActHasSyncablePrincipal([{ name: "Juan Dela Cruz", role: "principal" }])
		).toBe(true)
	})

	it("ignores notary-only parties", () => {
		expect(registryActHasSyncablePrincipal([{ name: "Atty. Reyes", role: "Notary" }])).toBe(
			false
		)
	})
})

describe("shouldSkipScSyncForIncompleteAct", () => {
	it("skips an incomplete act with no syncable principal, including empty parties", () => {
		expect(shouldSkipScSyncForIncompleteAct({ completionStatus: "incomplete", parties: [] })).toBe(
			true
		)
		expect(shouldSkipScSyncForIncompleteAct({ completionStatus: "incomplete", parties: null })).toBe(
			true
		)
		expect(
			shouldSkipScSyncForIncompleteAct({
				completionStatus: "incomplete",
				parties: [{ name: "Pending", role: "Principal" }],
			})
		).toBe(true)
		expect(
			shouldSkipScSyncForIncompleteAct({
				completionStatus: "incomplete",
				parties: [{ name: "Atty. Reyes", role: "Notary" }],
			})
		).toBe(true)
	})

	it("does not skip an incomplete act that already has a principal name", () => {
		expect(
			shouldSkipScSyncForIncompleteAct({
				completionStatus: "incomplete",
				parties: [{ name: "Rikki Calupig", role: "Principal" }],
			})
		).toBe(false)
	})

	it("does not skip completed acts, even when parties are empty", () => {
		expect(shouldSkipScSyncForIncompleteAct({ completionStatus: "completed", parties: [] })).toBe(
			false
		)
		expect(
			shouldSkipScSyncForIncompleteAct({
				completionStatus: "completed",
				parties: [{ name: "Rikki Calupig", role: "Principal" }],
			})
		).toBe(false)
	})
})
