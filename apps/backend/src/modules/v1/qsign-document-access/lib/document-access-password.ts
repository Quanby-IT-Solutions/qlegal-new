import { hashPassword, verifyPassword } from "better-auth/crypto"

import {
	decryptEnvelopeString,
	encryptEnvelopeString,
	isEnvelopeEncrypted,
	isValidEnvelopeEncryptionKey,
} from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"
import { generateDoconchainDocumentPassword } from "@/utils/generate-doconchain-document-password"

/**
 * The optional per-document verification-page password for a qsign-sealed package.
 *
 * Same 12-character URL-safe style as the DocOnChain `document_password`. New seals are
 * passwordless (no hash stored): parties/ENP use signed-in session; others use Tier 2
 * email OTP. This helper remains for tests and for corrections that reuse a legacy
 * password. It is NOT a PDF open password: new notarized PDFs are sealed without one.
 * Packages sealed earlier with the retired QSIGN_ENCRYPT_NOTARIZED_PDF used this value as
 * their PDF open password too; they are never rewritten and still open with it.
 */
export function generateQsignDocumentPassword(): string {
	return generateDoconchainDocumentPassword()
}

export type StoredQsignDocumentPassword = {
	/** better-auth scrypt hash; the only thing unlock compares against. */
	passwordHash: string
	/** AES-256-GCM envelope under DATA_ENCRYPTION_KEY, for ENB display and delivery emails. */
	passwordCiphertext: string | null
}

/**
 * Hash for verification plus an encrypted-at-rest copy for display.
 *
 * Production refuses to start without a valid DATA_ENCRYPTION_KEY (env.config), so the
 * ciphertext is only ever null on a local or test deployment without the key. There the
 * password still works on the verify page; it just cannot be shown again or emailed.
 */
export async function protectQsignDocumentPassword(
	password: string
): Promise<StoredQsignDocumentPassword> {
	const passwordHash = await hashPassword(password)
	const key = env.DATA_ENCRYPTION_KEY
	const passwordCiphertext = isValidEnvelopeEncryptionKey(key)
		? encryptEnvelopeString(password, key)
		: null
	return { passwordHash, passwordCiphertext }
}

/** Constant-time scrypt comparison; null/empty hash or candidate is a mismatch. */
export async function qsignDocumentPasswordMatches(
	passwordHash: string | null | undefined,
	candidate: string
): Promise<boolean> {
	const password = candidate.trim()
	const hash = passwordHash?.trim()
	if (!password || !hash) return false
	try {
		return await verifyPassword({ hash, password })
	} catch {
		return false
	}
}

/**
 * Plaintext for an authorized ENB user or the delivery email. Server-side only; null
 * when there is no copy or the key cannot open it (rotated or missing key).
 */
export function revealQsignDocumentPassword(ciphertext: string | null | undefined): string | null {
	if (!ciphertext || !isEnvelopeEncrypted(ciphertext)) return null
	const key = env.DATA_ENCRYPTION_KEY
	if (!isValidEnvelopeEncryptionKey(key)) return null
	try {
		return decryptEnvelopeString(ciphertext, key).trim() || null
	} catch {
		return null
	}
}
