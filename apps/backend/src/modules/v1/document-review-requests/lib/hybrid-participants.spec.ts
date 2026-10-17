import { normalizeCreateParticipants } from "./hybrid-participants"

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
