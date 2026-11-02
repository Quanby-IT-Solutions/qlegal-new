import { describe, expect, it } from "vitest"

import { EXPECTED_SESSION_SIGNER_COUNT_MAX } from "../shared/schemas"
import {
	alignSlotsWithParticipants,
	HYBRID_MODE_LABEL,
	MAX_HYBRID_PARTICIPANTS,
	newHybridParticipant,
	oppositeAppearance,
	participantSeatRoles,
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

	it("labels modes", () => {
		expect(HYBRID_MODE_LABEL.remote).toBe("Hybrid - REN")
		expect(HYBRID_MODE_LABEL.in_person).toBe("Hybrid - IEN")
	})
})
