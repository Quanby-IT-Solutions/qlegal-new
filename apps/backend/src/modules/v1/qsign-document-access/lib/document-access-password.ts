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
 * The per-document open-password for a qsign-sealed package.
 *
 * Same 12-character URL-safe style as the DocOnChain `document_password`, so a holder
 * sees one kind of password whichever provider sealed the document. It always gates our
 * own verification page.
 *
 * With QSIGN_ENCRYPT_NOTARIZED_PDF=true it is also the PDF's open password: the seal
 * generates it before composing, qpdf encrypts the package (AES-256) and only THEN are the
 * ENP and platform-seal PAdES signatures added, so both stay valid. Encrypting a file that
 * is already signed would invalidate its signatures, which is why packages sealed before
 * the flag was turned on stay unencrypted and are never rewritten.
 */
export function generateQsignDocumentPassword(): string {
	return generateDoconchainDocumentPassword()
}

/**
 * Whether a new seal should password-protect its PDF. Needs the flag AND a valid
 * DATA_ENCRYPTION_KEY: without the key the password cannot be shown again or emailed, and
 * an encrypted file nobody can open must never be produced. Never while the PDF/A trial
 * (QSIGN_PDFA_ENABLED) is on: PDF/A forbids encryption.
 */
export function shouldEncryptQsignNotarizedPdf(): boolean {
	return (
		env.QSIGN_PDFA_ENABLED !== "true" &&
		env.QSIGN_ENCRYPT_NOTARIZED_PDF === "true" &&
		isValidEnvelopeEncryptionKey(env.DATA_ENCRYPTION_KEY)
	)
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

/** Constant-time scrypt comparison; a malformed stored hash reads as a mismatch. */
export async function qsignDocumentPasswordMatches(
	passwordHash: string,
	candidate: string
): Promise<boolean> {
	const password = candidate.trim()
	if (!password || !passwordHash) return false
	try {
		return await verifyPassword({ hash: passwordHash, password })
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
