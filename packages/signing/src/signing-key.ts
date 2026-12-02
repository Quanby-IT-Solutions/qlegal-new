import forge from "node-forge"

import { releaseKeystore } from "./keystore-custody.js"
import {
	CertificateError,
	type CertificateSource,
	type ParsedKeystore,
	type SigningKey,
} from "./types.js"

/** SHA-256 digest length. `SigningKey.sign` covers that digest and nothing else. */
const SHA256_DIGEST_LENGTH = 32

const UNSUPPORTED_KEY_MESSAGE =
	"This keystore is not an RSA key. Qsign signs with RSA, which is what PKCS#12 signing accepts."

/**
 * RSA PKCS#1 v1.5 signature over a SHA-256 digest.
 *
 * The DigestInfo (algorithm OID plus the raw digest) is applied here, inside
 * the keystore implementation, matching what `@signpdf/signer-p12` and
 * `signCades` ask node-forge to do. Callers pass the 32-byte digest of the
 * CMS authenticated attributes.
 */
export function rsaSignSha256Digest(privateKeyPem: string, digest: Uint8Array): Uint8Array {
	if (digest.byteLength !== SHA256_DIGEST_LENGTH) {
		throw new CertificateError(
			"MALFORMED",
			"SigningKey.sign expects the 32-byte SHA-256 digest of the CMS authenticated attributes."
		)
	}

	let privateKey: forge.pki.rsa.PrivateKey
	try {
		privateKey = forge.pki.privateKeyFromPem(privateKeyPem) as forge.pki.rsa.PrivateKey
	} catch {
		throw new CertificateError("UNSUPPORTED_KEY", UNSUPPORTED_KEY_MESSAGE)
	}
	if (!privateKey.n || !privateKey.e) {
		throw new CertificateError("UNSUPPORTED_KEY", UNSUPPORTED_KEY_MESSAGE)
	}

	const md = {
		algorithm: forge.md.sha256.create().algorithm,
		digest: () => forge.util.createBuffer(Buffer.from(digest).toString("binary")),
	}
	const signature = privateKey.sign(md as forge.md.MessageDigest, "RSASSA-PKCS1-V1_5")
	return new Uint8Array(Buffer.from(signature, "binary"))
}

async function useKeystore<T>(
	source: CertificateSource,
	use: (keystore: ParsedKeystore) => Promise<T> | T
): Promise<T> {
	const keystore = await source.load()
	try {
		return await use(keystore)
	} finally {
		releaseKeystore(keystore)
	}
}

/**
 * A {@link SigningKey} backed by a {@link CertificateSource}.
 *
 * Public material is copied once, inside this function's `load` / `finally`.
 * Those copies are strings, so releasing the keystore object does not wipe
 * them. The private key is not retained: every {@link SigningKey.sign} loads
 * the source again, signs, and releases in `finally`.
 */
export async function keystoreSigningKey(source: CertificateSource): Promise<SigningKey> {
	const material = await useKeystore(source, keystore => ({
		certificatePem: keystore.certificatePem,
		chainPem: [...keystore.chainPem],
		algorithm: keystore.summary.keyAlgorithm,
	}))

	return {
		certificatePem: material.certificatePem,
		chainPem: material.chainPem,
		algorithm: material.algorithm,
		sign(digest: Uint8Array): Promise<Uint8Array> {
			return useKeystore(source, keystore => rsaSignSha256Digest(keystore.privateKeyPem, digest))
		},
	}
}
