import forge from "node-forge"

import { type SigningKey } from "./types.js"

/** The only algorithm this SigningKey asks a KMS to produce. */
export const KMS_SIGN_ALGORITHM = "RSASSA-PKCS1-V1_5-SHA256"

/**
 * Cloud-neutral key custody.
 *
 * No vendor adapter ships with this interface. A later adapter implements
 * these two calls; nothing else in Qsign has to change.
 */
export interface KmsClient {
	sign(keyRef: string, digest: Uint8Array, alg: typeof KMS_SIGN_ALGORITHM): Promise<Uint8Array>
	getPublicKey(keyRef: string): Promise<Uint8Array>
}

/**
 * A {@link SigningKey} that never holds the private key.
 *
 * `sign` forwards the digest. The certificate and chain are the public
 * material already issued for that key.
 */
export function kmsSigningKey(input: {
	client: KmsClient
	keyRef: string
	certificatePem: string
	chainPem: readonly string[]
}): SigningKey {
	const certificate = forge.pki.certificateFromPem(input.certificatePem)
	const publicKey = certificate.publicKey as { n?: { bitLength(): number } }
	const bits = publicKey.n?.bitLength()
	return {
		certificatePem: input.certificatePem,
		chainPem: input.chainPem,
		algorithm: bits ? `RSA-${bits}` : "RSA",
		sign(digest: Uint8Array): Promise<Uint8Array> {
			return input.client.sign(input.keyRef, digest, KMS_SIGN_ALGORITHM)
		},
	}
}
