import { createHmac } from "node:crypto"

/**
 * DocOnChain `x-api-signature` for signature-setup iframe URL minting.
 * HMAC-SHA256(client_secret, user email) → hex digest.
 */
export function generateDoconchainApiSignature(clientSecret: string, userEmail: string): string {
	return createHmac("sha256", clientSecret).update(userEmail.trim()).digest("hex")
}
