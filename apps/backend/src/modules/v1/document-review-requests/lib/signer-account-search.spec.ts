import {
	dedupeSignerAccountMatches,
	signerAccountSearchMatchesNames,
	signerAccountSearchTerm,
	toSignerAccountMatch,
} from "./signer-account-search"

describe("signer account search helpers (QUA-762)", () => {
	describe("signerAccountSearchTerm", () => {
		it("needs at least the minimum length after trimming", () => {
			expect(signerAccountSearchTerm("  an ", 3)).toBeNull()
			expect(signerAccountSearchTerm("ana", 3)).toBe("ana")
		})

		it("strips LIKE wildcards so a query cannot list everyone", () => {
			expect(signerAccountSearchTerm("%%%", 3)).toBeNull()
			expect(signerAccountSearchTerm("a_n%a\\", 3)).toBe("ana")
		})

		it("lowercases and collapses spaces", () => {
			expect(signerAccountSearchTerm("  Ana   Reyes ", 3)).toBe("ana reyes")
		})
	})

	it("matches names only when the query is not an email", () => {
		expect(signerAccountSearchMatchesNames("ana")).toBe(true)
		expect(signerAccountSearchMatchesNames("ana@ex")).toBe(false)
	})

	describe("toSignerAccountMatch", () => {
		it("returns email plus every name part the account has", () => {
			expect(
				toSignerAccountMatch({
					email: " Ana@Example.com ",
					canonical: { firstName: "Ana", middleName: "Cruz", lastName: "Reyes", suffix: "Jr." },
					client: null,
					enp: null,
				})
			).toEqual({
				email: "ana@example.com",
				firstName: "Ana",
				middleName: "Cruz",
				lastName: "Reyes",
				suffix: "Jr.",
			})
		})

		it("omits a missing middle name and suffix instead of inventing them", () => {
			expect(
				toSignerAccountMatch({
					email: "ben@example.com",
					canonical: { firstName: "Ben", middleName: "", lastName: "Santos", suffix: null },
					client: null,
					enp: null,
				})
			).toEqual({ email: "ben@example.com", firstName: "Ben", lastName: "Santos" })
		})

		it("prefers the canonical name, then the ENP profile, then the client profile", () => {
			const enp = { firstName: "Enp", lastName: "Name", suffix: "III" }
			const client = { firstName: "Client", middleName: "M", lastName: "Name" }
			expect(
				toSignerAccountMatch({
					email: "a@b.co",
					canonical: { firstName: "", lastName: "" },
					enp,
					client,
				})
			).toEqual({ email: "a@b.co", firstName: "Enp", lastName: "Name", suffix: "III" })
			expect(toSignerAccountMatch({ email: "a@b.co", canonical: null, enp: null, client })).toEqual(
				{ email: "a@b.co", firstName: "Client", middleName: "M", lastName: "Name" }
			)
		})

		it("returns only the email when the account has no structured name", () => {
			expect(
				toSignerAccountMatch({ email: "x@y.co", canonical: null, client: null, enp: null })
			).toEqual({ email: "x@y.co" })
		})

		it("skips rows without an email", () => {
			expect(
				toSignerAccountMatch({ email: "  ", canonical: null, client: null, enp: null })
			).toBeNull()
		})
	})

	it("dedupes by email and caps the result list", () => {
		const rows = ["a@x.co", "A@x.co", "b@x.co", "c@x.co"].map(email => ({
			email,
			canonical: null,
			client: null,
			enp: null,
		}))
		expect(dedupeSignerAccountMatches(rows, 2)).toEqual([{ email: "a@x.co" }, { email: "b@x.co" }])
	})
})
