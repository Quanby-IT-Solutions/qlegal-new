import { randomBytes } from "node:crypto"

/** PDF-open-friendly password for DocOnChain `document_password` (12 chars, no spaces). */
export function generateDoconchainDocumentPassword(): string {
	return randomBytes(9).toString("base64url").slice(0, 12)
}
