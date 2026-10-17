import {
	assertHybridParticipantsEditable,
	assertHybridSetupConfirmed,
	normalizeCreateParticipants,
} from "./hybrid-participants"

describe("normalizeCreateParticipants", () => {
	it("returns [] for non-hybrid sessions", () => {
		expect(
			normalizeCreateParticipants({
				sessionMode: "remote",
				clientAppearanceMode: null,
				participants: [{ role: "witness", email: "a@x.com", appearanceMode: "remote", modeEdited: false }],
				reservedEmails: [],
			})
		).toEqual([])
	})

	it("keeps hybrid participants and lowercases emails", () => {
		const out = normalizeCreateParticipants({
			sessionMode: "hybrid",
			clientAppearanceMode: "in_person",
			participants: [{ role: "witness", email: "A@X.com", appearanceMode: "remote", modeEdited: false }],
			reservedEmails: [],
		})
		expect(out).toEqual([
			{ role: "witness", email: "a@x.com", appearanceMode: "remote", modeEdited: false },
		])
	})

	it("throws on reserved email", () => {
		expect(() =>
			normalizeCreateParticipants({
				sessionMode: "hybrid",
				clientAppearanceMode: "in_person",
				participants: [{ role: "witness", email: "me@x.com", appearanceMode: "remote", modeEdited: false }],
				reservedEmails: ["me@x.com"],
			})
		).toThrow(/already/)
	})
})

describe("assertHybridParticipantsEditable", () => {
	const base = { sessionMode: "hybrid" as const, status: "pending", hybridSetupLockedAt: null }
	it("allows pending and quote_sent", () => {
		expect(() => assertHybridParticipantsEditable(base, "client")).not.toThrow()
		expect(() => assertHybridParticipantsEditable({ ...base, status: "quote_sent" }, "enp")).not.toThrow()
	})
	it("rejects locked, non-hybrid and paid", () => {
		expect(() => assertHybridParticipantsEditable({ ...base, hybridSetupLockedAt: new Date() }, "client")).toThrow(/locked/)
		expect(() => assertHybridParticipantsEditable({ ...base, sessionMode: "remote" as never }, "client")).toThrow(/hybrid/)
		expect(() => assertHybridParticipantsEditable({ ...base, status: "approved" }, "client")).toThrow(/locked/)
	})
})

describe("assertHybridSetupConfirmed", () => {
	const row = { sessionMode: "hybrid" as const, hybridParticipants: [{}], hybridSetupConfirmedAt: null }
	it("requires the flag when participants exist", () => {
		expect(() => assertHybridSetupConfirmed(row, undefined)).toThrow(/confirm/i)
		expect(assertHybridSetupConfirmed(row, true)).toBe(true)
	})
	it("passes when already confirmed or no participants", () => {
		expect(assertHybridSetupConfirmed({ ...row, hybridSetupConfirmedAt: new Date() }, undefined)).toBe(false)
		expect(assertHybridSetupConfirmed({ ...row, hybridParticipants: [] }, undefined)).toBe(false)
	})
})
