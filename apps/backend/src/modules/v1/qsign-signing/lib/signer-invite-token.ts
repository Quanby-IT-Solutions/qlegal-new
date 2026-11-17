import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

/**
 * Per-recipient invite secrets for a QSIGN ceremony slot (QUA-711).
 *
 * Only a hash is ever stored, and the hash binds the four facts that make the
 * secret meaningful: the recipient slot, the project, the address it was issued
 * to, and the slot's access generation. A correction bumps the generation and
 * replaces the hash, so an invite that was mailed to the mistyped address can
 * never verify again — even if the raw secret itself leaks, and even if the old
 * address is later re-added to the same project.
 *
 * The raw secret is returned once, to the caller that mints it, and must never
 * be logged or persisted.
 */

const SECRET_BYTES = 32

export type SignerInviteBinding = {
	recipientId: string
	projectId: string
	/** Already normalized (trimmed, lowercased) by the caller. */
	email: string
	accessGeneration: number
}

export type MintedSignerInvite = {
	/** Hand to the recipient once. Never store or log this. */
	token: string
	hash: string
	issuedAt: Date
}

function bindingDigest(binding: SignerInviteBinding, token: string): string {
	// Length-prefixed so no field can impersonate another by containing the separator.
	const parts = [binding.recipientId, binding.projectId, binding.email, String(binding.accessGeneration), token]
	const canonical = parts.map(part => `${part.length}:${part}`).join("|")
	return createHash("sha256").update(canonical, "utf8").digest("hex")
}

/** The stored hash for a raw token under one binding. */
export function hashSignerInviteToken(binding: SignerInviteBinding, token: string): string {
	return bindingDigest(binding, token)
}

/** A fresh secret plus the hash to store. `issuedAt` is passed in so callers stay deterministic. */
export function mintSignerInviteToken(
	binding: SignerInviteBinding,
	issuedAt: Date
): MintedSignerInvite {
	const token = randomBytes(SECRET_BYTES).toString("base64url")
	return { token, hash: bindingDigest(binding, token), issuedAt }
}

/**
 * Whether a presented token is the slot's current invite.
 *
 * Returns false rather than throwing for an absent or malformed stored hash, so
 * a slot that was never issued a token simply has no token-based access.
 */
export function signerInviteTokenMatches(
	binding: SignerInviteBinding,
	token: string | null | undefined,
	storedHash: string | null | undefined
): boolean {
	if (!token || !storedHash) return false
	const expected = Buffer.from(bindingDigest(binding, token), "utf8")
	const actual = Buffer.from(storedHash, "utf8")
	if (expected.length !== actual.length) return false
	return timingSafeEqual(expected, actual)
}
