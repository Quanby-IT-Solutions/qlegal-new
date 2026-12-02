import { registryActHasSyncablePrincipal } from "./cancelled-act-parties"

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
