import { describe, expect, it } from "vitest"

import {
	createQuoteSignerDraft,
	quoteSignerCount,
	quoteSignerDisplayNumber,
	quoteSignersAsParties,
	quoteSignersAwaitNotary,
	quoteSignersChanged,
	quoteSignersError,
	quoteSignersMustBeSent,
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

describe("seedQuoteSignerDrafts: client gave only the number of signers", () => {
	function countOnly(requesterOnly: boolean, clientPartyCount: number) {
		return {
			clientPartyCount,
			signersPendingNotary: true,
			parties: [
				{
					partyIndex: 0,
					name: "Juan Dela Cruz",
					...(requesterOnly ? { requesterOnly: true } : {}),
					signingStatus: requesterOnly ? null : ("to_sign" as const),
					signedAt: null,
					signedLocation: null,
				},
			],
		}
	}

	it("puts the uploader first and adds a blank row for every other signer", () => {
		const rows = seedQuoteSignerDrafts(countOnly(false, 3), client)
		expect(rows.map(row => [row.isUploader, row.name, row.email, row.fromClientCount ?? false])).toEqual([
			[true, "Juan Dela Cruz", "juan@example.com", false],
			[false, "", "", true],
			[false, "", "", true],
		])
		expect(quoteSignerCount(rows)).toBe(3)
		expect(rows.map((_, i) => quoteSignerDisplayNumber(rows, i))).toEqual([1, 2, 3])
		expect(quoteSignersAwaitNotary(rows)).toBe(true)
		// The list must go out with the quote even before the ENP edits a row.
		expect(quoteSignersChanged(rows, rows)).toBe(false)
		expect(quoteSignersMustBeSent(rows, rows)).toBe(true)
		expect(quoteSignersError(rows)).toMatch(/^Signer 2: /)
	})

	it("leaves a requester-only uploader out and seeds one blank row per signer", () => {
		const rows = seedQuoteSignerDrafts(countOnly(true, 2), client)
		expect(rows).toHaveLength(3)
		expect(rows[0]).toMatchObject({ isUploader: true, requesterOnly: true })
		expect(quoteSignerCount(rows)).toBe(2)
		// The uploader is not numbered, so the first blank row is Signer 1.
		expect(rows.map((_, i) => quoteSignerDisplayNumber(rows, i))).toEqual([null, 1, 2])
		expect(quoteSignersError(rows)).toMatch(/^Signer 1: /)
	})

	it("is valid once the ENP fills in each name and email", () => {
		const rows = seedQuoteSignerDrafts(countOnly(true, 1), client)
		const filled = rows.map(row =>
			row.isUploader ? row : { ...row, name: "Maria Santos", email: "maria@example.com" }
		)
		expect(quoteSignersError(filled, { clientEmail: client.email })).toBeNull()
		expect(quoteSigningPartiesPayload(filled)).toEqual([
			{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
			{ sourcePartyIndex: null, name: "Maria Santos", email: "maria@example.com", role: "client" },
		])
	})

	it("does not pad once the quote named the signers (no pending marker)", () => {
		const { signersPendingNotary: _pending, ...quoted } = countOnly(false, 3)
		void _pending
		expect(seedQuoteSignerDrafts(quoted, client)).toHaveLength(1)
	})
})


describe("quote signers: the three client signer cases", () => {
	function stored(requesterOnly: boolean, clientPartyCount: number, pending: boolean) {
		return {
			clientPartyCount,
			...(pending ? { signersPendingNotary: true } : {}),
			parties: [
				{
					partyIndex: 0,
					name: "Juan Dela Cruz",
					...(requesterOnly ? { requesterOnly: true } : {}),
					signingStatus: requesterOnly ? null : ("to_sign" as const),
					signedAt: null,
					signedLocation: null,
				},
			],
		}
	}

	it("Case 1: the uploader is the only signer; nothing blank, valid, no marker to send", () => {
		// Even a stored marker (older request) adds no blank row.
		const rows = seedQuoteSignerDrafts(stored(false, 1, true), client)
		expect(rows).toHaveLength(1)
		expect(quoteSignersAwaitNotary(rows)).toBe(false)
		expect(quoteSignersError(rows, { clientEmail: client.email })).toBeNull()
		expect(quoteSignersMustBeSent(rows, rows)).toBe(false)
		// With the marker still stored, the dialog sends the confirmed list so it is cleared.
		expect(quoteSignersMustBeSent(rows, rows, true)).toBe(true)
		expect(quoteSigningPartiesPayload(rows)).toEqual([{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }])
	})

	it("Case 2: the uploader signs plus extras; blank rows, then trimmed to just the uploader", () => {
		const rows = seedQuoteSignerDrafts(stored(false, 3, true), client)
		expect(rows.map(row => row.isUploader)).toEqual([true, false, false])
		expect(quoteSignersError(rows)).toMatch(/^Signer 2: /)
		const trimmed = rows.slice(0, 1)
		expect(quoteSignersError(trimmed, { clientEmail: client.email })).toBeNull()
		expect(quoteSignersMustBeSent(trimmed, rows)).toBe(true)
	})

	it("Case 3: the uploader is shown as Requester and the blank signers are Signer 1..N", () => {
		const rows = seedQuoteSignerDrafts(stored(true, 2, true), client)
		expect(rows.map((_, i) => quoteSignerDisplayNumber(rows, i))).toEqual([null, 1, 2])
		expect(quoteSignerCount(rows)).toBe(2)
		expect(quoteSignersError(rows)).toMatch(/^Signer 1: Enter the full legal name/)
		const first = rows.map((row, i) =>
			i === 1 ? { ...row, name: "Maria Santos", email: "maria@example.com" } : row
		)
		expect(quoteSignersError(first)).toMatch(/^Signer 2: /)
		const filled = first.map((row, i) =>
			i === 2 ? { ...row, name: "Pedro Reyes", email: "pedro@example.com" } : row
		)
		expect(quoteSignersError(filled, { clientEmail: client.email })).toBeNull()
		expect(quoteSigningPartiesPayload(filled)).toEqual([
			{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
			{ sourcePartyIndex: null, name: "Maria Santos", email: "maria@example.com", role: "client" },
			{ sourcePartyIndex: null, name: "Pedro Reyes", email: "pedro@example.com", role: "client" },
		])
		expect(quoteSignersAsParties(filled)[0]).toMatchObject({ requesterOnly: true })
		// Removing every signer leaves only the requester.
		expect(quoteSignersError(filled.slice(0, 1))).toBe("Add at least one signer for this document.")
	})

	it("Case 3 with a blank signer row after the ENP removes one: still numbered from 1", () => {
		const rows = seedQuoteSignerDrafts(stored(true, 2, true), client)
		const one = rows.slice(0, 2)
		expect(quoteSignersError(one)).toMatch(/^Signer 1: Enter the full legal name/)
	})
})