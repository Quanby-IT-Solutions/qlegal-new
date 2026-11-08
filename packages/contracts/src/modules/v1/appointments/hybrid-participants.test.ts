import { describe, expect, it } from "vitest"

import { EXPECTED_SESSION_SIGNER_COUNT_MAX } from "../shared/schemas"
import { estimateSessionTokenCharge } from "../tokens/session-token-charge-estimate"
import {
	alignSlotsWithParticipants,
	HYBRID_MODE_LABEL,
	MAX_HYBRID_PARTICIPANTS,
	newHybridParticipant,
	oppositeAppearance,
	participantSeatRoles,
	resolveQuotedSessionSignerSeats,
	syncParticipantsToClientMode,
	validateHybridParticipants,
} from "./hybrid-participants"

describe("hybrid participants", () => {
	it("defaults to the opposite of the client's mode", () => {
		expect(oppositeAppearance("in_person")).toBe("remote")
		expect(oppositeAppearance("remote")).toBe("in_person")
		const p = newHybridParticipant({ role: "witness", email: "A@x.com", clientMode: "in_person" })
		expect(p).toEqual({
			role: "witness",
			email: "a@x.com",
			appearanceMode: "remote",
			modeEdited: false,
		})
	})

	it("flips only unedited rows when the client mode changes", () => {
		const rows = [
			{
				role: "witness" as const,
				email: "a@x.com",
				appearanceMode: "remote" as const,
				modeEdited: false,
			},
			{
				role: "witness" as const,
				email: "b@x.com",
				appearanceMode: "remote" as const,
				modeEdited: true,
			},
		]
		const next = syncParticipantsToClientMode(rows, "remote")
		expect(next.map(r => r.appearanceMode)).toEqual(["in_person", "remote"])
	})

	it("rejects duplicates, reserved emails and more than the cap rows", () => {
		const row = (email: string) =>
			newHybridParticipant({ role: "witness", email, clientMode: "in_person" })
		expect(validateHybridParticipants([row("a@x.com"), row("A@x.com")])).toMatch(/more than once/)
		expect(validateHybridParticipants([row("c@x.com")], ["c@x.com"])).toMatch(/already/)
		expect(
			validateHybridParticipants(
				Array.from({ length: MAX_HYBRID_PARTICIPANTS + 1 }, (_, i) => row(`u${i}@x.com`))
			)
		).toMatch(new RegExp(`at most ${MAX_HYBRID_PARTICIPANTS}`))
		expect(validateHybridParticipants([row("ok@x.com")])).toBeNull()
	})

	it("aligns quote slots to participant seats, keeping existing times", () => {
		const slots = [
			{ role: "enp" as const, scheduledAt: "2026-11-01T01:00:00.000Z" },
			{ role: "principal" as const, scheduledAt: "2026-11-01T01:00:00.000Z" },
		]
		const participants = [
			newHybridParticipant({ role: "witness", email: "w@x.com", clientMode: "in_person" }),
			newHybridParticipant({ role: "principal", email: "p@x.com", clientMode: "in_person" }),
		]
		expect(participantSeatRoles(participants)).toEqual(["witness", "principal"])
		const aligned = alignSlotsWithParticipants(slots, participants, "2026-11-02T00:00:00.000Z")
		expect(aligned.map(s => s.role)).toEqual(["enp", "principal", "witness", "principal"])
		expect(aligned[2]?.scheduledAt).toBe("2026-11-02T00:00:00.000Z")
		expect(aligned[1]?.scheduledAt).toBe("2026-11-01T01:00:00.000Z")
	})

	it("max participants still fit the session signer cap", () => {
		const slots = [
			{ role: "enp" as const, scheduledAt: "2026-11-01T01:00:00.000Z" },
			{ role: "principal" as const, scheduledAt: "2026-11-01T01:00:00.000Z" },
		]
		const participants = Array.from({ length: MAX_HYBRID_PARTICIPANTS }, (_, i) =>
			newHybridParticipant({ role: "witness", email: `u${i}@x.com`, clientMode: "in_person" })
		)
		const aligned = alignSlotsWithParticipants(slots, participants, "2026-11-02T00:00:00.000Z")
		expect(aligned.length).toBeLessThanOrEqual(EXPECTED_SESSION_SIGNER_COUNT_MAX)
	})

	it("keeps doc2 at principal plus ENP while the session keeps doc1's two principals", () => {
		const at = "2026-11-02T00:00:00.000Z"
		const doc1 = [
			{ role: "enp" as const, scheduledAt: at },
			{ role: "principal" as const, scheduledAt: at },
			{ role: "principal" as const, scheduledAt: at },
		]
		const doc2 = [
			{ role: "enp" as const, scheduledAt: at },
			{ role: "principal" as const, scheduledAt: at },
		]
		const seats = resolveQuotedSessionSignerSeats({
			lines: [
				{ signingMode: "live", sessionSignerSlots: doc1 },
				{ signingMode: "live", sessionSignerSlots: doc2 },
			],
			participants: [
				newHybridParticipant({ role: "principal", email: "second@x.com", clientMode: "in_person" }),
			],
			fallbackScheduledAt: at,
		})

		expect(doc2).toHaveLength(2)
		expect(seats.roles).toEqual(["enp", "principal", "principal"])
		expect(seats.slots).toEqual(doc1)
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: seats.roles.length,
			sessionSignerRoles: seats.roles,
			documentCount: 2,
			sessionMode: "hybrid",
			enpUserId: "enp-1",
		})
		expect(estimate.totalTokens).toBe(3)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		])
	})

	it("adds a real hybrid witness to the session without inventing one on a 2-signer document", () => {
		const at = "2026-11-02T00:00:00.000Z"
		const doc = [
			{ role: "enp" as const, scheduledAt: at },
			{ role: "principal" as const, scheduledAt: at },
		]
		const seats = resolveQuotedSessionSignerSeats({
			lines: [
				{ signingMode: "live", sessionSignerSlots: doc },
				{ signingMode: "live", sessionSignerSlots: doc },
			],
			participants: [
				newHybridParticipant({ role: "witness", email: "w@x.com", clientMode: "in_person" }),
			],
			fallbackScheduledAt: at,
		})

		expect(seats.roles).toEqual(["enp", "principal", "witness"])
		expect(seats.slots).toHaveLength(3)
		expect(doc).toHaveLength(2)
	})

	it("appends an extra hybrid guest without replacing the second principal", () => {
		const at = "2026-11-02T00:00:00.000Z"
		const doc1 = [
			{ role: "enp" as const, scheduledAt: at },
			{ role: "principal" as const, scheduledAt: at },
			{ role: "principal" as const, scheduledAt: at },
		]
		const seats = resolveQuotedSessionSignerSeats({
			lines: [
				{ signingMode: "live", sessionSignerSlots: doc1 },
				{
					signingMode: "live",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: at },
						{ role: "principal", scheduledAt: at },
					],
				},
			],
			participants: [
				newHybridParticipant({ role: "principal", email: "second@x.com", clientMode: "in_person" }),
				newHybridParticipant({ role: "witness", email: "w@x.com", clientMode: "in_person" }),
			],
			fallbackScheduledAt: at,
		})

		expect(seats.roles).toEqual(["enp", "principal", "principal", "witness"])
		expect(seats.slots.slice(0, 3)).toEqual(doc1)
	})

	it("does not apply hybrid guests to remote or in-person quotes", () => {
		const at = "2026-11-02T00:00:00.000Z"
		const seats = resolveQuotedSessionSignerSeats({
			lines: [
				{
					signingMode: "live",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: at },
						{ role: "principal", scheduledAt: at },
					],
				},
			],
			participants: [
				newHybridParticipant({ role: "witness", email: "w@x.com", clientMode: "in_person" }),
			],
			fallbackScheduledAt: at,
			includeHybridParticipants: false,
		})
		expect(seats.roles).toEqual(["enp", "principal"])
	})

	it("labels modes", () => {
		expect(HYBRID_MODE_LABEL.remote).toBe("Hybrid - REN")
		expect(HYBRID_MODE_LABEL.in_person).toBe("Hybrid - IEN")
	})
})
