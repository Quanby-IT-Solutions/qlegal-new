import {
	assertHybridParticipantsEditable,
	assertHybridSetupConfirmed,
	hybridSetupAwaitingConfirmation,
	nextHybridSetupConfirmedAt,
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

describe("hybridSetupAwaitingConfirmation", () => {
	const row = {
		sessionMode: "hybrid",
		hybridParticipants: [{}],
		hybridSetupConfirmedAt: null,
		hybridSetupLockedAt: null,
	}
	it("is true for an unconfirmed hybrid review with participants", () => {
		expect(hybridSetupAwaitingConfirmation(row)).toBe(true)
	})
	it("is false once confirmed or locked (paid)", () => {
		expect(hybridSetupAwaitingConfirmation({ ...row, hybridSetupConfirmedAt: new Date() })).toBe(false)
		expect(hybridSetupAwaitingConfirmation({ ...row, hybridSetupLockedAt: new Date() })).toBe(false)
	})
	it("is false without participants or outside hybrid", () => {
		expect(hybridSetupAwaitingConfirmation({ ...row, hybridParticipants: [] })).toBe(false)
		expect(hybridSetupAwaitingConfirmation({ ...row, hybridParticipants: null })).toBe(false)
		expect(hybridSetupAwaitingConfirmation({ ...row, sessionMode: "remote" })).toBe(false)
	})
})

describe("nextHybridSetupConfirmedAt", () => {
	const now = new Date("2026-10-16T10:00:00Z")
	const previous = new Date("2026-10-15T10:00:00Z")
	it("stamps now when the client saves with confirm", () => {
		expect(
			nextHybridSetupConfirmedAt({ isClient: true, confirm: true, changed: true, previous, now })
		).toBe(now)
	})
	it("ignores confirm from the ENP and clears on change", () => {
		expect(
			nextHybridSetupConfirmedAt({ isClient: false, confirm: true, changed: true, previous, now })
		).toBeNull()
	})
	it("clears a previous confirmation when the setup changed without confirm", () => {
		expect(
			nextHybridSetupConfirmedAt({ isClient: true, confirm: false, changed: true, previous, now })
		).toBeNull()
	})
	it("keeps the previous confirmation when nothing changed", () => {
		expect(
			nextHybridSetupConfirmedAt({ isClient: false, confirm: undefined, changed: false, previous, now })
		).toBe(previous)
		expect(
			nextHybridSetupConfirmedAt({ isClient: true, confirm: false, changed: false, previous: null, now })
		).toBeNull()
	})
})
