import {
	joinPrincipalNames,
	resolveAttestationPlaceholders,
} from "./resolve-attestation-placeholders"

describe("joinPrincipalNames", () => {
	it("joins principals for one {{PRINCIPAL_NAME}}", () => {
		expect(joinPrincipalNames(["Ana Cruz"])).toBe("Ana Cruz")
		expect(joinPrincipalNames(["Ana Cruz", "Ben Reyes"])).toBe("Ana Cruz and Ben Reyes")
		expect(joinPrincipalNames(["Ana Cruz", "Ben Reyes", "Carla Lim"])).toBe(
			"Ana Cruz, Ben Reyes and Carla Lim"
		)
	})

	it("drops blanks and repeats", () => {
		expect(joinPrincipalNames([])).toBe("")
		expect(joinPrincipalNames(["Ana Cruz", " ", "Ana Cruz", "Ben Reyes"])).toBe(
			"Ana Cruz and Ben Reyes"
		)
	})

	it("fills a saved template's {{PRINCIPAL_NAME}} with the joined names", () => {
		expect(
			resolveAttestationPlaceholders("personally appeared {{PRINCIPAL_NAME}}, who", {
				notarizationDate: "November 19, 2026",
				principalName: joinPrincipalNames(["QA ClientOne", "QA ClientTwo"]),
				enpName: "Atty. Elena Reyes",
				idUsedForVerification: "passport",
				enpSigningDate: "November 19, 2026",
			})
		).toBe("personally appeared QA ClientOne and QA ClientTwo, who")
	})
})
