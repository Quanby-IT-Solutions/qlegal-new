import { buildLmsUpsertInput, composeLmsCanonicalName } from "./build-lms-upsert-input"

const baseEnp = {
	firstName: "",
	middleName: "",
	lastName: "",
	phoneE164: null as string | null,
	notaryAddress: null as string | null,
	homeStreet: null as string | null,
	barangay: null as string | null,
	cityProvince: null as string | null,
	identityStatus: "verified" as const,
	identityVerifiedAt: new Date("2026-03-16T08:15:30.000Z"),
}

describe("composeLmsCanonicalName", () => {
	it("joins first middle last skipping blanks", () => {
		expect(
			composeLmsCanonicalName({
				firstName: "Juan",
				middleName: "Santos",
				lastName: "Dela Cruz",
			})
		).toBe("Juan Santos Dela Cruz")
		expect(composeLmsCanonicalName({ firstName: "Juan", middleName: "", lastName: "Cruz" })).toBe(
			"Juan Cruz"
		)
	})
})

describe("buildLmsUpsertInput", () => {
	it("sends canonical name + middleName for QLearn certificates", () => {
		const body = buildLmsUpsertInput(
			{ id: "usr_9f8a7c6b", email: "juan.delacruz@example.com", name: "Juan Santos Dela Cruz" },
			{
				...baseEnp,
				firstName: "Juan",
				middleName: "Santos",
				lastName: "Dela Cruz",
				phoneE164: "+639171234567",
				homeStreet: "123 Mabini St",
				barangay: "Barangay 123",
				cityProvince: "Manila, Metro Manila",
				notaryAddress: "123 Mabini St, Brgy 123, Manila",
			}
		)

		expect(body).toMatchObject({
			id: "usr_9f8a7c6b",
			email: "juan.delacruz@example.com",
			name: "Juan Santos Dela Cruz",
			firstName: "Juan",
			middleName: "Santos",
			lastName: "Dela Cruz",
			phoneNumber: "+639171234567",
			role: "PRINCIPAL",
			kycStatus: "VERIFIED",
			kycVerifiedAt: "2026-03-16T08:15:30.000Z",
		})
	})

	it("falls back to splitting users.name when enp parts are empty", () => {
		const body = buildLmsUpsertInput(
			{ id: "u1", email: "enp@example.com", name: "CLARENCE BALLERAS VEGA" },
			baseEnp
		)
		expect(body.name).toBe("CLARENCE BALLERAS VEGA")
		expect(body.firstName).toBe("CLARENCE")
		expect(body.middleName).toBe("BALLERAS")
		expect(body.lastName).toBe("VEGA")
	})
})
