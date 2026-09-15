import { createHash, randomBytes } from "node:crypto"

export const SUB_ORG_ADMIN_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

export function hashSubOrgAdminInviteToken(token: string): string {
	return createHash("sha256").update(token, "utf8").digest("hex")
}

export function newSubOrgAdminInviteToken(): { token: string; tokenHash: string } {
	const token = randomBytes(24).toString("base64url")
	return { token, tokenHash: hashSubOrgAdminInviteToken(token) }
}
