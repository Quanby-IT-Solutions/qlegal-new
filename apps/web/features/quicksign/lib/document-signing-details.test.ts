import { describe, expect, it } from "vitest"

import {
	createEmptyParty,
	normalizeSigningDetails,
	switchSigningMode,
	validateSigningDetails,
} from "./document-signing-details"

describe("document signing details", () => {
	it("creates ordered empty parties", () => {
		expect(createEmptyParty(2)).toEqual({
			partyIndex: 2,
			name: "",
			signedAt: null,
			signedLocation: null,
		})
	})

	it("clears historical facts when switching to live signing", () => {
		const next = switchSigningMode(
			{
				mode: "pre_signed",
				partyStructure: "multiple",
				parties: [{ partyIndex: 4, name: "A", signedAt: "2026-10-01", signedLocation: "Manila" }],
			},
			"live"
		)
		expect(next).toMatchObject({
			mode: "live",
			parties: [{ signedAt: null, signedLocation: null }],
		})
	})

	it("preserves party order and validates every pre-signed row", () => {
		const normalized = normalizeSigningDetails({
			mode: "pre_signed",
			partyStructure: "multiple",
			parties: [
				{ partyIndex: 9, name: "Second", signedAt: "2026-10-02", signedLocation: "B" },
				{ partyIndex: 2, name: "First", signedAt: "", signedLocation: "" },
			],
		})
		expect(normalized.parties.map(p => p.partyIndex)).toEqual([0, 1])
		expect(normalized.parties.map(p => p.name)).toEqual(["Second", "First"])
		expect(validateSigningDetails(normalized)).toEqual({
			valid: false,
			errors: ["Party 2: enter the name, signing date, and signing location."],
		})
	})
})
