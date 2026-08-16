import {
	DOCONCHAIN_INVITE_TTL_MS,
	inviteTokenMatchesHash,
	mintDoconchainInvite,
	sha256Hex,
} from "./invite-token"

describe("invite token security", () => {
	it("mints a random plaintext token but exposes only its SHA-256 digest for storage", () => {
		const now = new Date("2026-08-16T00:00:00.000Z")
		const invite = mintDoconchainInvite(now)

		expect(invite.token).toMatch(/^[A-Za-z0-9_-]{32}$/)
		expect(invite.tokenHash).toBe(sha256Hex(invite.token))
		expect(invite.tokenHash).toMatch(/^[a-f0-9]{64}$/)
		expect(invite.expiresAt.getTime()).toBe(now.getTime() + DOCONCHAIN_INVITE_TTL_MS)
	})

	it("compares SHA-256 digests with timingSafeEqual", () => {
		const token = "invite-token-value"

		expect(inviteTokenMatchesHash(token, sha256Hex(token))).toBe(true)
		expect(inviteTokenMatchesHash("different-token", sha256Hex(token))).toBe(false)
	})

	it("length-checks malformed stored digests before timingSafeEqual", () => {
		expect(inviteTokenMatchesHash("invite-token-value", "00")).toBe(false)
	})
})
