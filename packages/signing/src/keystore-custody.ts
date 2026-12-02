import { parseP12 } from "./parse-p12.js"
import { type CertificateSource, type ParsedKeystore } from "./types.js"

/**
 * Overwrite a string's backing buffer as far as JavaScript permits.
 *
 * Strings are immutable in V8, so a PEM cannot truly be wiped the way a
 * `Buffer` can. What this does is drop the only reference the caller holds and
 * make that explicit at the call site, so the key is eligible for collection
 * immediately rather than living as long as whatever object captured it.
 *
 * The real protections are elsewhere and are not negotiable: key material is
 * never written to the database, never logged (the `@repo/observability`
 * deny-list covers `p12`, `p12Base64` and `passphrase`), and never returned
 * to a client. This function exists so a reviewer can see that the lifetime is
 * deliberate.
 */
export function releaseKeystore(keystore: ParsedKeystore): void {
	const mutable = keystore as unknown as Record<string, unknown>
	mutable.privateKeyPem = ""
	mutable.certificatePem = ""
	mutable.chainPem = []
}

/**
 * Run `use` with a keystore parsed from bytes, then release it.
 *
 * This is the only sanctioned way to touch signer key material: the keystore
 * exists for the duration of one callback and is released in a `finally`, so a
 * throw mid-signature cannot leave the key reachable. Flow B in TICKETS.md
 * describes the surrounding request handling.
 */
export async function withKeystore<T>(
	bytes: Uint8Array,
	passphrase: string,
	use: (keystore: ParsedKeystore) => Promise<T> | T
): Promise<T> {
	const keystore = parseP12(bytes, passphrase)
	try {
		return await use(keystore)
	} finally {
		releaseKeystore(keystore)
	}
}

/**
 * The organization's own seal, loaded from configuration.
 *
 * The second of the two {@link CertificateSource} implementations, and the one
 * that proves the custody seam is real: a session keystore lives for one
 * request, a seal lives for the process, and every consumer takes the
 * interface rather than either concrete class. A managed-custody source for
 * signer keys would be a third, additive implementation with no caller change.
 *
 * The keystore bytes arrive base64 from the environment (or whatever the
 * deployment's secret store populates it from) and are parsed on each call
 * rather than held parsed: a cached `ParsedKeystore` is a decrypted private key
 * sitting in memory for the lifetime of the process.
 */
export class EnvCertificateSource implements CertificateSource {
	readonly kind = "org-seal" as const

	constructor(
		private readonly p12Base64: string,
		private readonly passphrase: string
	) {}

	/**
	 * Whether a keystore was configured. Does not return key material.
	 *
	 * A present-but-empty value is not a seal: callers treat that as
	 * "unsealed" rather than failing every signature with a parse error.
	 */
	isConfigured(): boolean {
		return this.p12Base64.trim().length > 0
	}

	load(): Promise<ParsedKeystore> {
		const bytes = new Uint8Array(Buffer.from(this.p12Base64, "base64"))
		return Promise.resolve(parseP12(bytes, this.passphrase))
	}
}

/**
 * A signer-supplied keystore, valid for one request.
 *
 * The first of the two {@link CertificateSource} implementations the custody
 * model needs; the organization seal is the second (SC7). Callers that take a
 * `CertificateSource` work with either without knowing which, which is the
 * seam that lets managed custody arrive later as a third implementation
 * instead of a rewrite.
 */
export class SessionKeystoreSource implements CertificateSource {
	readonly kind = "session-keystore" as const

	constructor(
		private readonly bytes: Uint8Array,
		private readonly passphrase: string
	) {}

	load(): Promise<ParsedKeystore> {
		// Parsed per call and never cached: a cached keystore is a stored key.
		return Promise.resolve(parseP12(this.bytes, this.passphrase))
	}
}
