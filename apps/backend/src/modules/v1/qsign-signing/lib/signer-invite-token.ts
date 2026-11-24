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
 *
 * **This is not an access grant, and must not become one by accident.** A
 * signer reaches a ceremony by signing in to the account whose address is on
 * the slot; that is what ties a notarial signature to a KYC-verified identity,
 * and a bearer link that let an unauthenticated visitor sign would give that
 * away. What revokes the old recipient is the correction itself — the address
 * changes and `user_id` is cleared, so neither of `resolveCaller`'s two
 * matches can succeed any more (see `reassignSignerEmail`).
 *
 * The token is therefore a freshness marker on the invite link: it records
 * which generation an emailed link belongs to. If link-based entry is ever
 * wanted, verification must only ever *deny* — a stale token refuses a signer
 * who would otherwise be let in, never the reverse.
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
	const parts = [
		binding.recipientId,
		binding.projectId,
		binding.email,
		String(binding.accessGeneration),
		token,
	]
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
