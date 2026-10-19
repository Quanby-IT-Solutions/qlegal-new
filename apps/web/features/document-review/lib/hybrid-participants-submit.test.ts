import { describe, expect, it } from "vitest"

import { prepareHybridParticipantsForSubmit } from "./hybrid-participants-submit"

const row = (email: string, extra: Partial<{ modeEdited: boolean }> = {}) => ({
	role: "witness" as const,
	email,
	appearanceMode: "remote" as const,
	modeEdited: false,
	...extra,
})

describe("prepareHybridParticipantsForSubmit", () => {
	it("drops rows with an empty email and normalizes the rest", () => {
		expect(prepareHybridParticipantsForSubmit([row("  "), row(" A@X.com ")])).toEqual({
			ok: true,
			participants: [row("a@x.com")],
		})
	})

	it("rejects an invalid email", () => {
		const result = prepareHybridParticipantsForSubmit([row("not-an-email")])
		expect(result.ok).toBe(false)
		if (!result.ok) expect(result.message).toMatch(/not-an-email/)
	})

	it("rejects duplicates (case-insensitive)", () => {
		const result = prepareHybridParticipantsForSubmit([row("a@x.com"), row("A@x.com")])
		expect(result.ok).toBe(false)
		if (!result.ok) expect(result.message).toMatch(/more than once/)
	})

	it("rejects the client's own email", () => {
		const result = prepareHybridParticipantsForSubmit([row("me@x.com")], ["Me@x.com"])
		expect(result.ok).toBe(false)
		if (!result.ok) expect(result.message).toMatch(/already/)
	})

	it("keeps modeEdited", () => {
		expect(prepareHybridParticipantsForSubmit([row("a@x.com", { modeEdited: true })])).toEqual({
			ok: true,
			participants: [row("a@x.com", { modeEdited: true })],
		})
	})
})
