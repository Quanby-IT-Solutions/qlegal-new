import {
	allowsIenPresencePath,
	allowsIenSequentialInvites,
	defaultPresenceModeForSigner,
	isInPersonParticipant,
	isRemoteParticipant,
	isSequentialIenStyleSession,
	usesHybridMixedPresence,
	usesMeetingQuotePath,
} from "./hybrid-presence-mode"

describe("hybrid-presence-mode", () => {
	it("detects hybrid mixed presence and meeting quote path", () => {
		expect(usesHybridMixedPresence("hybrid")).toBe(true)
		expect(usesHybridMixedPresence("remote")).toBe(false)
		expect(usesMeetingQuotePath("remote")).toBe(true)
		expect(usesMeetingQuotePath("hybrid")).toBe(true)
		expect(usesMeetingQuotePath("in_person")).toBe(false)
	})

	it("defaults presence by session mode and role", () => {
		expect(
			defaultPresenceModeForSigner({ sessionMode: "remote", signerRole: "principal" })
		).toBe("remote")
		expect(
			defaultPresenceModeForSigner({ sessionMode: "in_person", signerRole: "witness" })
		).toBe("in_person")
		expect(
			defaultPresenceModeForSigner({ sessionMode: "hybrid", signerRole: "notary" })
		).toBe("in_person")
		expect(
			defaultPresenceModeForSigner({ sessionMode: "hybrid", signerRole: "principal" })
		).toBe("in_person")
		expect(
			defaultPresenceModeForSigner({ sessionMode: "hybrid", signerRole: "witness" })
		).toBe("remote")
		expect(
			defaultPresenceModeForSigner({
				sessionMode: "hybrid",
				signerRole: "witness",
				invitePresenceMode: "in_person",
			})
		).toBe("in_person")
	})

	it("gates IEN path for pure IEN or hybrid in_person parties", () => {
		expect(
			allowsIenPresencePath({
				sessionMode: "in_person",
				kind: "quicksign",
				presenceMode: "in_person",
			})
		).toBe(true)
		expect(
			allowsIenPresencePath({
				sessionMode: "hybrid",
				kind: "standard",
				presenceMode: "in_person",
			})
		).toBe(true)
		expect(
			allowsIenPresencePath({
				sessionMode: "hybrid",
				kind: "standard",
				presenceMode: "remote",
			})
		).toBe(false)
		expect(
			allowsIenPresencePath({
				sessionMode: "remote",
				kind: "standard",
				presenceMode: "remote",
			})
		).toBe(false)
		expect(isSequentialIenStyleSession({ sessionMode: "hybrid", kind: "standard" })).toBe(true)
		expect(allowsIenSequentialInvites({ sessionMode: "hybrid", kind: "standard" })).toBe(true)
		expect(allowsIenSequentialInvites({ sessionMode: "remote", kind: "standard" })).toBe(false)
		expect(isInPersonParticipant("in_person")).toBe(true)
		expect(isRemoteParticipant("remote")).toBe(true)
	})
})
