import { randomBytes } from "node:crypto"

/** PDF-open-friendly password for DocOnChain `document_password` (12 chars, no spaces). */
export function generateDoconchainDocumentPassword(): string {
	return randomBytes(9).toString("base64url").slice(0, 12)
}

/** Always resolve a non-empty DocOnChain open-password for sealed PDFs. */
export function resolveDoconchainDocumentPassword(explicit?: string | null): string {
	const fromArg = explicit?.trim()
	if (fromArg) return fromArg
	const fromEnv = process.env.DOCONCHAIN_DOCUMENT_PASSWORD?.trim()
	if (fromEnv) return fromEnv
	return generateDoconchainDocumentPassword()
}
