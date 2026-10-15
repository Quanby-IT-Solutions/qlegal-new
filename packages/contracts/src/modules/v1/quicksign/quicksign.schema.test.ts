import { describe, expect, it } from "vitest"

import { DocumentSigningDetailsSchema } from "./quicksign.schema"

const liveParty = { partyIndex: 0, name: "Juan Dela Cruz", signedAt: null, signedLocation: null }

describe("DocumentSigningDetailsSchema", () => {
	it("accepts live individual and multiple-party details without historical signing facts", () => {
		expect(
			DocumentSigningDetailsSchema.parse({
				mode: "live",
				partyStructure: "individual",
				parties: [liveParty],
			})
		).toEqual({ mode: "live", partyStructure: "individual", parties: [liveParty] })

		const multiple = DocumentSigningDetailsSchema.parse(
			DocumentSigningDetailsSchema.parse({
				mode: "live",
				partyStructure: "multiple",
				parties: [liveParty, { ...liveParty, partyIndex: 1, name: "Maria Santos" }],
			})
		)
		expect(multiple.parties).toHaveLength(2)
	})

	it("requires signed date and location for every pre-signed party", () => {
		const valid = {
			mode: "pre_signed" as const,
			partyStructure: "multiple" as const,
			parties: [
				{
					partyIndex: 0,
					name: "Juan Dela Cruz",
					signedAt: "2026-10-15",
					signedLocation: "Legazpi City",
				},
				{
					partyIndex: 1,
					name: "Maria Santos",
					signedAt: "2026-10-16",
					signedLocation: "Manila",
				},
			],
		}
		expect(DocumentSigningDetailsSchema.parse(valid)).toEqual(valid)
		expect(() =>
			DocumentSigningDetailsSchema.parse({
				...valid,
				parties: [{ ...valid.parties[0], signedLocation: "" }, valid.parties[1]],
			})
		).toThrow(/signedLocation/)
	})
})
