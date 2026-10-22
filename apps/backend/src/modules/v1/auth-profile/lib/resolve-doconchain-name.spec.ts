import { resolveDoconchainName, resolveSealName } from "./resolve-doconchain-name"

const name = (firstName: string, lastName: string) => ({
	firstName,
	middleName: "",
	lastName,
	suffix: null,
})

describe("resolveDoconchainName", () => {
	it("prefers the structured ENP name over malformed users.name", () => {
		expect(
			resolveDoconchainName({ userName: "Maria Cruz", enp: name("Maria", "De La Cruz") })
		).toEqual({ firstName: "Maria", lastName: "De La Cruz" })
	})

	it("uses canonical structured identity before client fallback", () => {
		expect(
			resolveDoconchainName({ userName: "Wrong Name", canonical: name("Juan", "Santos") })
		).toEqual({ firstName: "Juan", lastName: "Santos" })
	})
})

describe("resolveSealName", () => {
	it("uses the explicit seal name first", () => {
		expect(resolveSealName("Atty. Maria De La Cruz", name("Maria", "Wrong"), null)).toBe(
			"Atty. Maria De La Cruz"
		)
	})

	it("formats structured ENP identity when no override exists", () => {
		expect(resolveSealName(null, { ...name("Maria", "De La Cruz"), suffix: "Jr." }, null)).toBe(
			"Maria De La Cruz Jr."
		)
	})
})
