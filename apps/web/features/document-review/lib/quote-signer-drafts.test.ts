import { describe, expect, it } from "vitest"

import {
	createQuoteSignerDraft,
	quoteSignerCount,
	quoteSignersAsParties,
	quoteSignersChanged,
	quoteSignersError,
	quoteSigningPartiesPayload,
	realignQuotePartySigningStatuses,
	seedQuoteSignerDrafts,
} from "./quote-signer-drafts"

const client = { name: "Juan Dela Cruz", email: "juan@example.com" }

function storedParties() {
	return {
		parties: [
			{
				partyIndex: 0,
				name: "Juan Dela Cruz",
				email: "juan@example.com",
				signedAt: null,
				signedLocation: null,
			},
			{
				partyIndex: 1,
				name: "Maria Santos",
				email: "maria@example.com",
				role: "client" as const,
				signingStatus: "to_sign" as const,
				signedAt: null,
				signedLocation: null,
			},
		],
	}
}

describe("seedQuoteSignerDrafts", () => {
	it("starts from the client's signers with the uploader first", () => {
		const rows = seedQuoteSignerDrafts(storedParties(), client)
		expect(rows.map(row => [row.sourcePartyIndex, row.isUploader, row.name])).toEqual([
			[0, true, "Juan Dela Cruz"],
			[1, false, "Maria Santos"],
		])
		expect(quoteSignerCount(rows)).toBe(2)
	})

	it("falls back to the booking client for an upload without signers", () => {
		const rows = seedQuoteSignerDrafts(null, client)
		expect(rows).toHaveLength(1)
		expect(rows[0]).toMatchObject({
			isUploader: true,
			sourcePartyIndex: null,
			name: "Juan Dela Cruz",
			email: "juan@example.com",
		})
	})

	it("keeps a requester-only uploader out of the signer count", () => {
		const details = storedParties()
		const parties = details.parties.map((party, index) =>
			index === 0 ? { ...party, requesterOnly: true } : party
		)
		const rows = seedQuoteSignerDrafts({ parties }, client)
		expect(rows[0]?.requesterOnly).toBe(true)
		expect(quoteSignerCount(rows)).toBe(1)
		expect(quoteSignersAsParties(rows)[0]).toMatchObject({ requesterOnly: true })
	})
})

describe("quote signer edits", () => {
	it("detects added signers and builds the payload", () => {
		const seeded = seedQuoteSignerDrafts(storedParties(), client)
		expect(quoteSignersChanged(seeded, seeded)).toBe(false)
		const added = { ...createQuoteSignerDraft(), name: "Pedro Reyes", email: "PEDRO@example.com " }
		const next = [...seeded, added]
		expect(quoteSignersChanged(next, seeded)).toBe(true)
		expect(quoteSigningPartiesPayload(next)).toEqual([
			{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
			{ sourcePartyIndex: 1, name: "Maria Santos", email: "maria@example.com", role: "client" },
			{ sourcePartyIndex: null, name: "Pedro Reyes", email: "pedro@example.com", role: "client" },
		])
		expect(quoteSignersError(next, { clientEmail: client.email })).toBeNull()
	})

	it("reports missing details, duplicates and the client's own email", () => {
		const seeded = seedQuoteSignerDrafts(storedParties(), client)
		const blank = [...seeded, createQuoteSignerDraft()]
		expect(quoteSignersError(blank)).toMatch(/^Signer 3:/)
		const duplicate = [
			...seeded,
			{ ...createQuoteSignerDraft(), name: "Pedro Reyes", email: "maria@example.com" },
		]
		expect(quoteSignersError(duplicate)).toBe(
			"Signer 3: that email is already used for another signer."
		)
		const clientEmail = [
			...seeded,
			{ ...createQuoteSignerDraft(), name: "Pedro Reyes", email: "juan@example.com" },
		]
		expect(quoteSignersError(clientEmail, { clientEmail: client.email })).toBe(
			"Signer 3: use the signer's own email, not the client's."
		)
	})

	it("needs at least one signer", () => {
		const rows = seedQuoteSignerDrafts(null, client).map(row => ({ ...row, requesterOnly: true }))
		expect(quoteSignersError(rows)).toBe("Add at least one signer for this document.")
	})

	it("moves per-party status overrides with their rows", () => {
		const seeded = seedQuoteSignerDrafts(storedParties(), client)
		const statuses = [
			{ signingStatus: "pre_signed" as const, signedAt: "2026-12-01", signedLocation: "Manila" },
			{ signingStatus: "to_sign" as const, signedAt: null, signedLocation: null },
		]
		expect(realignQuotePartySigningStatuses(seeded, [], seeded)).toEqual([])
		const withoutSecond = [seeded[0]!]
		expect(realignQuotePartySigningStatuses(seeded, statuses, withoutSecond)).toEqual([statuses[0]])
		const added = [...seeded, createQuoteSignerDraft()]
		expect(realignQuotePartySigningStatuses(seeded, statuses, added)[2]).toEqual({
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})
	})
})
