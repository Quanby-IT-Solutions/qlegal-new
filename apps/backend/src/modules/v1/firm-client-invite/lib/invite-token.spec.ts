import { createHash } from "node:crypto"

import { hashFirmClientInviteToken, newFirmClientInviteToken } from "./invite-token"

describe("firm client invite token", () => {
	it("hashes tokens with sha256 hex", () => {
		expect(hashFirmClientInviteToken("abc")).toBe(
			createHash("sha256").update("abc", "utf8").digest("hex")
		)
	})

	it("returns a raw token and matching hash", () => {
		const { token, tokenHash } = newFirmClientInviteToken()
		expect(token.length).toBeGreaterThanOrEqual(8)
		expect(tokenHash).toBe(hashFirmClientInviteToken(token))
	})
})
