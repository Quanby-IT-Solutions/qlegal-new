import { describe, expect, it } from "vitest"

import { matchesDirectoryNameSearch } from "./directory-name-search"

describe("matchesDirectoryNameSearch", () => {
	it("matches an ENP whose surname is Labor", () => {
		expect(
			matchesDirectoryNameSearch({ firstName: "Juan", lastName: "Labor" }, "Labor")
		).toBe(true)
	})

	it("does not match practice text such as Labor Law on another ENP", () => {
		// Callers must not pass legalSpecializations into this helper — name fields only.
		expect(
			matchesDirectoryNameSearch({ firstName: "Maria", lastName: "Santos" }, "Labor")
		).toBe(false)
	})

	it("matches first name, last name, and empty query", () => {
		expect(
			matchesDirectoryNameSearch({ firstName: "Ana", lastName: "Reyes" }, "ana")
		).toBe(true)
		expect(
			matchesDirectoryNameSearch({ firstName: "Ana", lastName: "Reyes" }, "reyes")
		).toBe(true)
		expect(matchesDirectoryNameSearch({ firstName: "Ana", lastName: "Reyes" }, "  ")).toBe(
			true
		)
	})
})
