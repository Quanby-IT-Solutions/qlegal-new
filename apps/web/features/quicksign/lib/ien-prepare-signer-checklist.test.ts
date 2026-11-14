import { describe, expect, it } from "vitest"

import {
	IEN_PREPARE_SAVE_SIGNERS_HINT,
	buildIenPrepareChecklistRows,
	defaultSelectedIenPrepareEmails,
	ienPrepareSignerCap,
	quoteSignersFromChecklistSelection,
	shouldDisableIenPreparePlot,
	shouldShowIenPrepareChecklist,
} from "./ien-prepare-signer-checklist"

const mixedParties = [
	{
		partyIndex: 0,
		name: "chano montesor",
		email: "chano@example.com",
		role: "client" as const,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 1,
		name: "Invited Live",
		firstName: "Invited",
		lastName: "Live",
		email: "ben@example.com",
		role: "client" as const,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 2,
		name: "Ana Viewer",
		email: "ana@example.com",
		role: "client" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-11-01",
		signedLocation: "Quezon City",
	},
	{
		partyIndex: 3,
		name: "Liza Witness",
		email: "liza@example.com",
		role: "witness" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-10-31",
		signedLocation: "Cebu",
	},
]

describe("ien-prepare-signer-checklist helpers", () => {
	it("shows the checklist only for pre_signed documents with upload parties", () => {
		expect(shouldShowIenPrepareChecklist({ signingMode: "pre_signed", uploadPartyCount: 4 })).toBe(
			true
		)
		expect(shouldShowIenPrepareChecklist({ signingMode: "live", uploadPartyCount: 4 })).toBe(false)
		expect(shouldShowIenPrepareChecklist({ signingMode: "pre_signed", uploadPartyCount: 0 })).toBe(
			false
		)
	})

	it("disables Plot until the checklist is saved, and leaves live IEN ungated", () => {
		expect(
			shouldDisableIenPreparePlot({
				signingMode: "pre_signed",
				uploadPartyCount: 4,
				signersConfirmed: false,
			})
		).toBe(true)
		expect(
			shouldDisableIenPreparePlot({
				signingMode: "pre_signed",
				uploadPartyCount: 4,
				signersConfirmed: true,
				dirty: true,
			})
		).toBe(true)
		expect(
			shouldDisableIenPreparePlot({
				signingMode: "pre_signed",
				uploadPartyCount: 4,
				signersConfirmed: true,
			})
		).toBe(false)
		expect(
			shouldDisableIenPreparePlot({
				signingMode: "live",
				uploadPartyCount: 2,
				signersConfirmed: false,
			})
		).toBe(false)
		expect(IEN_PREPARE_SAVE_SIGNERS_HINT).toBe("Save signers first")
	})

	it("defaults to_sign parties selected and keeps presigned parties as viewers", () => {
		const selected = defaultSelectedIenPrepareEmails(mixedParties, "pre_signed")
		expect(selected).toEqual(["chano@example.com", "ben@example.com"])
		const rows = buildIenPrepareChecklistRows({
			parties: mixedParties,
			signingMode: "pre_signed",
			sessionEnp: { firstName: "Christian", lastName: "ENP", email: "enp@example.com" },
			selectedEmails: selected,
		})
		expect(rows[0]?.kind).toBe("enp")
		expect(rows[0]?.checked).toBe(true)
		expect(rows[0]?.disabled).toBe(true)
		const ana = rows.find(row => row.email === "ana@example.com")
		expect(ana?.kind).toBe("presigned")
		expect(ana?.badge?.label).toBe("Presigned")
		expect(ana?.selectable).toBe(false)
		const payload = quoteSignersFromChecklistSelection(rows)
		expect(payload.additionalPrincipals.map(s => s.email)).toEqual([
			"chano@example.com",
			"ben@example.com",
		])
		expect(ienPrepareSignerCap({ storedCap: 1, parties: mixedParties, signingMode: "pre_signed" })).toBe(
			3
		)
	})
})
