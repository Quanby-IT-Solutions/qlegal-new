import { chooseLegacyCanonicalName } from "./backfill-canonical-user-names"

describe("chooseLegacyCanonicalName", () => {
	it("prefers a verified ENP structured name", () => {
		expect(
			chooseLegacyCanonicalName({
				userName: "Wrong Legacy Name",
				enp: {
					firstName: "Maria",
					middleName: "Santos",
					lastName: "De La Cruz",
					identityStatus: "verified",
				},
				client: { firstName: "Old", lastName: "Client", identityStatus: "unverified" },
			}).name
		).toEqual({ firstName: "Maria", middleName: "Santos", lastName: "De La Cruz", suffix: null })
	})

	it("does not use the legacy display name when a structured profile exists", () => {
		expect(
			chooseLegacyCanonicalName({
				userName: "OCR Reversed",
				client: { firstName: "Correct", lastName: "Family" },
			}).name
		).toMatchObject({ firstName: "Correct", lastName: "Family" })
	})

	it("falls back deterministically for users with no profiles", () => {
		expect(chooseLegacyCanonicalName({ userName: "Juan Cruz" }).name).toEqual({
			firstName: "Juan",
			middleName: "",
			lastName: "Cruz",
			suffix: null,
		})
	})
})
