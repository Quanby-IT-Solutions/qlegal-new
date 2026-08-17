import { createHash } from "node:crypto"

import { hashSubOrgAdminInviteToken, newSubOrgAdminInviteToken } from "./invite-token"

describe("sub-org admin invite token", () => {
	it("hashes tokens with sha256 hex", () => {
		expect(hashSubOrgAdminInviteToken("abc")).toBe(
			createHash("sha256").update("abc", "utf8").digest("hex")
		)
	})

	it("returns a raw token and matching hash", () => {
		const { token, tokenHash } = newSubOrgAdminInviteToken()
		expect(token.length).toBeGreaterThanOrEqual(8)
		expect(tokenHash).toBe(hashSubOrgAdminInviteToken(token))
	})
})
