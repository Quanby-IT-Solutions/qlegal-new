import { describe, expect, it } from "vitest"

import {
	createDefaultSigningDetails,
	createEmptyParty,
	effectiveDocumentNotarizationMode,
	normalizeSigningDetails,
	switchSigningMode,
	validateSigningDetails,
} from "./document-signing-details"

describe("document signing details", () => {
	it("clears historical facts when switching a pre-signed document to live signing", () => {
		const next = switchSigningMode(
			{
				mode: "pre_signed",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [
					{
						partyIndex: 0,
						name: "Maria Santos",
						signedAt: "2026-10-01",
						signedLocation: "Manila",
					},
				],
			},
			"live"
		)

		expect(next.parties[0]).toMatchObject({ signedAt: null, signedLocation: null })
	})

	it("requires representative capacity to be selected explicitly", () => {
		const details = {
			mode: "live" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [{ ...createEmptyParty(0), name: "Maria Santos", signedLocation: "Manila" }],
		}

		expect(validateSigningDetails(details).valid).toBe(true)
		expect({ ...details, principalCapacity: "representative" }).toMatchObject({
			principalCapacity: "representative",
		})
	})

	it("requires a unique witness email that is not the client's", () => {
		const details = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{ ...createEmptyParty(0), name: "Maria Santos", signedLocation: "Manila" },
				{
					...createEmptyParty(1),
					firstName: "Ana",
					lastName: "Cruz",
					email: "",
					signedLocation: "Quezon City",
				},
				{
					...createEmptyParty(2),
					firstName: "Juan",
					lastName: "Cruz",
					email: "not-an-email",
					signedLocation: "Makati",
				},
			],
		}

		expect(validateSigningDetails(details).errors).toEqual([
			"Party 2: enter the witness email.",
			"Party 3: enter a valid witness email.",
		])

		expect(
			validateSigningDetails(
				{
					...details,
					parties: [
						details.parties[0]!,
						{
							...createEmptyParty(1),
							firstName: "Ana",
							lastName: "Cruz",
							email: "Client@Example.com",
							signedLocation: "Quezon City",
						},
					],
				},
				{ clientEmail: "client@example.com" }
			).errors[0]
		).toMatch(/not yours/)

		expect(
			validateSigningDetails({
				...details,
				parties: [
					details.parties[0]!,
					{
						...createEmptyParty(1),
						firstName: "Ana",
						lastName: "Cruz",
						email: "ana@example.com",
						signedLocation: "Quezon City",
					},
					{
						...createEmptyParty(2),
						firstName: "Juan",
						lastName: "Cruz",
						email: "Ana@Example.com",
						signedLocation: "Makati",
					},
				],
			}).errors[0]
		).toMatch(/already used/)
	})

	it("normalizes a legacy ENP party to witness and keeps the name and email", () => {
		const normalized = normalizeSigningDetails({
			mode: "live",
			partyStructure: "multiple",
			principalCapacity: "individual",
			parties: [
				{ ...createEmptyParty(0), name: "Maria Santos" },
				{
					...createEmptyParty(1),
					name: "Atty. Ana Reyes",
					role: "enp" as never,
					email: "Ana@Example.com",
				},
			],
		})

		expect(normalized.parties[1]).toMatchObject({
			name: "Atty. Ana Reyes",
			role: "witness",
			email: "ana@example.com",
		})
		expect(validateSigningDetails(normalized).valid).toBe(true)
	})

	it("requires a full name on an added party and keeps a legacy composed name", () => {
		const base = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{ ...createEmptyParty(0), name: "Maria Santos" },
				{
					...createEmptyParty(1),
					name: "JD",
					role: "witness" as const,
					email: "jd@example.com",
				},
			],
		}

		expect(validateSigningDetails(base).errors).toContain(
			"Party 2: Enter the full legal name as it appears on the ID."
		)
		expect(
			validateSigningDetails({
				...base,
				parties: [base.parties[0]!, { ...base.parties[1]!, name: "Juan Dela Cruz Jr." }],
			}).valid
		).toBe(true)

		expect(
			validateSigningDetails({
				...base,
				parties: [
					base.parties[0]!,
					{
						...createEmptyParty(1),
						name: "",
						role: "client",
						email: "",
					},
				],
			}).errors
		).toEqual([
			"Party 2: Enter the full legal name as it appears on the ID.",
			"Party 2: enter the client email.",
		])
	})

	it("rejects an additional party named JD or John alone and composes a full name", () => {
		const base = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{ ...createEmptyParty(0), name: "Maria Santos", signedLocation: "Manila" },
				{
					...createEmptyParty(1),
					firstName: "JD",
					email: "jd@example.com",
					signedLocation: "Quezon City",
				},
			],
		}

		expect(validateSigningDetails(base).errors).toContain(
			"Party 2: Enter the full legal name as it appears on the ID."
		)
		expect(
			validateSigningDetails({
				...base,
				parties: [base.parties[0]!, { ...base.parties[1]!, firstName: "John", lastName: "" }],
			}).errors
		).toContain("Party 2: Enter the full legal name as it appears on the ID.")

		const saved = normalizeSigningDetails({
			...base,
			parties: [
				base.parties[0]!,
				{
					...createEmptyParty(1),
					firstName: "Juan",
					middleName: "Dela",
					lastName: "Cruz",
					suffix: "Jr.",
					email: "juan@example.com",
					signedLocation: "Quezon City",
				},
			],
		})
		expect(saved.parties[1]?.name).toBe("Juan Dela Cruz Jr.")
		expect(validateSigningDetails(saved).valid).toBe(true)
		expect(saved.parties[0]?.name).toBe("Maria Santos")
	})

	it("does not require a place of signing on a live document", () => {
		expect(
			validateSigningDetails({
				mode: "live",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [{ ...createEmptyParty(0), name: "Maria Santos" }],
			}).valid
		).toBe(true)
	})

	it("requires a place of signing for every party on a pre-signed document", () => {
		const details = {
			mode: "pre_signed" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [{ ...createEmptyParty(0), name: "Maria Santos", signedAt: "2026-10-01" }],
		}

		expect(validateSigningDetails(details).valid).toBe(false)
		expect(validateSigningDetails(details).errors).toContain(
			"Party 1: Place of signing is required."
		)
		expect(
			validateSigningDetails({
				...details,
				parties: [{ ...details.parties[0]!, signedLocation: "Quezon City" }],
			}).valid
		).toBe(true)
	})

	it("requires a signing status only for a pre-signed document with multiple parties", () => {
		const details = {
			mode: "pre_signed" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{ ...createEmptyParty(0), name: "Maria Santos" },
				{
					...createEmptyParty(1),
					name: "Ana Reyes",
					email: "ana@example.com",
				},
			],
		}

		expect(validateSigningDetails(details).errors).toEqual([
			"Party 1: choose whether this party already signed or will sign during the session.",
			"Party 2: choose whether this party already signed or will sign during the session.",
		])

		expect(
			validateSigningDetails({
				...details,
				parties: [
					{
						...details.parties[0]!,
						signingStatus: "pre_signed",
						signedAt: "2026-10-01",
						signedLocation: "Manila",
					},
					{ ...details.parties[1]!, signingStatus: "to_sign", signedAt: "2026-10-02" },
				],
			}).valid
		).toBe(true)

		const saved = normalizeSigningDetails({
			...details,
			parties: [
				{
					...details.parties[0]!,
					signingStatus: "pre_signed",
					signedAt: "2026-10-01",
					signedLocation: "Manila",
				},
				{
					...details.parties[1]!,
					signingStatus: "to_sign",
					signedAt: "2026-10-02",
					signedLocation: "Makati",
				},
			],
		})
		expect(saved.parties[1]).toMatchObject({
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})

		expect(
			validateSigningDetails({
				mode: "live",
				partyStructure: "multiple",
				principalCapacity: "individual",
				parties: details.parties,
			}).errors.some(error => error.includes("signing"))
		).toBe(false)
		expect(
			validateSigningDetails({
				mode: "pre_signed",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [
					{
						...createEmptyParty(0),
						name: "Maria Santos",
						signedAt: "2026-10-01",
						signedLocation: "Manila",
					},
				],
			}).valid
		).toBe(true)
	})

	it("still requires the signing date only when the document is pre-signed", () => {
		const details = {
			mode: "pre_signed" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [{ ...createEmptyParty(0), name: "Maria Santos", signedLocation: "Manila" }],
		}

		expect(validateSigningDetails(details).errors).toContain("Party 1: enter the signing date.")
		expect(
			validateSigningDetails({
				...details,
				parties: [{ ...details.parties[0]!, signedAt: "2026-10-01" }],
			}).valid
		).toBe(true)
	})

	it("starts from the party structure chosen in the upload's first step", () => {
		const single = createDefaultSigningDetails("Ana Cruz", "individual")
		expect(single.partyStructure).toBe("individual")
		expect(single.parties).toHaveLength(1)
		expect(single.parties[0]!.name).toBe("Ana Cruz")

		const multiple = createDefaultSigningDetails("Ana Cruz", "multiple")
		expect(multiple.partyStructure).toBe("multiple")
		expect(multiple.parties.map(party => party.partyIndex)).toEqual([0, 1])
		expect(multiple.parties[0]!.name).toBe("Ana Cruz")
		expect(multiple.parties[1]!.name).toBe("")

		expect(createDefaultSigningDetails().partyStructure).toBe("individual")
	})
})

describe("per-document notarization mode", () => {
	function hybridDoc(secondMode: "in_person" | "remote" | null) {
		const base = createDefaultSigningDetails("Ana Cruz", "multiple", "hybrid")
		return {
			...base,
			parties: [
				{ ...base.parties[0]!, appearanceMode: "in_person" as const },
				{
					...base.parties[1]!,
					name: "Maria Santos",
					email: "maria@example.com",
					appearanceMode: secondMode,
				},
			],
		}
	}

	it("blocks a hybrid document until every signer has IEN or REN", () => {
		const missing = validateSigningDetails(hybridDoc(null))
		expect(missing.valid).toBe(false)
		expect(missing.errors).toContain("Party 2: Choose IEN or REN for this signer.")
		expect(validateSigningDetails(hybridDoc("remote")).valid).toBe(true)
	})

	it("clears signer modes when the document is not hybrid", () => {
		const remote = normalizeSigningDetails({ ...hybridDoc("remote"), notarizationMode: "remote" })
		expect(remote.parties.map(party => party.appearanceMode)).toEqual([null, null])
	})

	it("falls back to the upload's session mode", () => {
		expect(effectiveDocumentNotarizationMode({}, "remote")).toBe("remote")
		expect(effectiveDocumentNotarizationMode({ notarizationMode: "hybrid" }, "remote")).toBe(
			"hybrid"
		)
		expect(createDefaultSigningDetails("Ana").notarizationMode).toBeUndefined()
	})
})
