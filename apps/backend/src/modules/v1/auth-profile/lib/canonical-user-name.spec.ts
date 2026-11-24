import {
	canonicalNameToDocOnchainParts,
	composeCanonicalDisplayName,
	normalizeCanonicalUserName,
	parseLegacyDisplayName,
} from "./canonical-user-name"

describe("canonical user names", () => {
	it("normalizes structured fields without changing their meaning", () => {
		const name = normalizeCanonicalUserName({
			firstName: "  Maria  ",
			middleName: "  Santos   Cruz ",
			lastName: "  Dela Cruz ",
			suffix: " Jr. ",
		})

		expect(name).toEqual({
			firstName: "Maria",
			middleName: "Santos Cruz",
			lastName: "Dela Cruz",
			suffix: "Jr.",
		})
		expect(composeCanonicalDisplayName(name)).toBe("Maria Santos Cruz Dela Cruz Jr.")
	})

	it("preserves the structured surname for DocOnChain", () => {
		const name = normalizeCanonicalUserName({
			firstName: "Juan",
			lastName: "De La Cruz",
			suffix: "III",
		})
		expect(canonicalNameToDocOnchainParts(name)).toEqual({
			firstName: "Juan",
			lastName: "De La Cruz III",
		})
	})

	it("keeps legacy parsing isolated to the compatibility helper", () => {
		expect(parseLegacyDisplayName("Juan De La Cruz")).toEqual({
			firstName: "Juan",
			middleName: "De La",
			lastName: "Cruz",
			suffix: null,
		})
	})
})
