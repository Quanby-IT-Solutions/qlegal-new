import { describe, expect, it } from "vitest"

import {
	formatSigningPartyDate,
	partySigningStatusLabel,
	signingPartiesForDisplay,
	signingPartyCountForDisplay,
	signingPartyHasStatus,
	signingPartyStatusLine,
} from "./signing-party-status"

describe("signing party status", () => {
	it("labels Pre-signed and Unsigned, and ignores a legacy enp role", () => {
		expect(partySigningStatusLabel("pre_signed")).toBe("Pre-signed")
		expect(partySigningStatusLabel("to_sign")).toBe("Unsigned")
		expect(partySigningStatusLabel("enp")).toBeNull()
		expect(partySigningStatusLabel(null)).toBeNull()
	})

	it("includes the date and place for a pre-signed principal and omits the date for Unsigned", () => {
		const signedOn = formatSigningPartyDate("2026-10-01")
		expect(
			signingPartyStatusLine(
				{
					name: "clients Testing",
					role: "enp",
					signingStatus: "pre_signed",
					signedAt: "2026-10-01",
					signedLocation: "Manila",
				},
				0,
				"pre_signed"
			)
		).toBe(`clients Testing — Principal — Manila — ${signedOn}`)

		expect(
			signingPartyStatusLine(
				{
					name: "Ana Reyes",
					role: "enp",
					signingStatus: "to_sign",
					signedAt: "2026-10-02",
					signedLocation: "Quezon City",
				},
				1,
				"pre_signed"
			)
		).toBe("Ana Reyes — Witness — Quezon City")
	})

	it("detects when any party has a status", () => {
		expect(signingPartyHasStatus([{ name: "A" }])).toBe(false)
		expect(signingPartyHasStatus([{ name: "A", signingStatus: "to_sign" }])).toBe(true)
	})

	it("excludes a requester-only uploader from the display signing list", () => {
		const parties = [
			{ name: "Uploader", requesterOnly: true },
			{ name: "Sean Palacay", role: "client" },
		]
		expect(signingPartyCountForDisplay(parties)).toBe(1)
		expect(signingPartiesForDisplay(parties)).toEqual([
			{ party: parties[1], originalIndex: 1, displayIndex: 0 },
		])
	})
})
