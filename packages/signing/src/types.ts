/**
 * The signing core's public vocabulary.
 *
 * Deliberately free of any framework type: this package takes bytes and
 * injected interfaces and returns plain data, so the backend, a future worker,
 * or another product can all drive it. Nothing here imports NestJS, Drizzle,
 * Supabase or oRPC — that constraint is what makes the package reusable, and
 * it is enforced by review rather than by tooling.
 */

/** Facts read off an X.509 certificate. Never includes key material. */
export type CertificateSummary = {
	/** Subject common name — the signer's name as the CA issued it. */
	subjectCommonName: string | null
	/** Full subject distinguished name, as a readable string. */
	subjectDistinguishedName: string
	/** Issuer common name, e.g. the PNPKI Government Signing CA. */
	issuerCommonName: string | null
	issuerDistinguishedName: string
	/** Hex serial, uppercase, no separators. */
	serialNumber: string
	validFrom: Date
	validTo: Date
	/** Key algorithm and size, e.g. `RSA-2048`. */
	keyAlgorithm: string
	/** SHA-256 of the DER certificate, uppercase hex — a stable identity. */
	fingerprintSha256: string
	/**
	 * Revocation endpoints the certificate itself advertises.
	 *
	 * Read from AIA (OCSP) and CDP (CRL) rather than configured: a deployment
	 * must never hardcode one CA's URLs, and SC4 consumes exactly these.
	 */
	ocspUrls: string[]
	crlUrls: string[]
	/** True when the key usage permits digital signatures. */
	allowsDigitalSignature: boolean
}

/** Why a certificate cannot be used to sign. Order mirrors the check order. */
export type CertificateRejectionCode =
	| "WRONG_PASSWORD"
	| "MALFORMED"
	| "TOO_LARGE"
	| "NO_CERTIFICATE"
	| "NO_PRIVATE_KEY"
	| "KEY_DOES_NOT_MATCH"
	| "NOT_YET_VALID"
	| "EXPIRED"
	| "UNTRUSTED_CHAIN"
	| "WRONG_KEY_USAGE"
	| "UNSUPPORTED_KEY"

/** A validation refusal: a stable code plus a message safe to show a signer. */
export class CertificateError extends Error {
	constructor(
		public readonly code: CertificateRejectionCode,
		message: string
	) {
		super(message)
		this.name = "CertificateError"
	}
}

/**
 * A parsed keystore, held in memory for one request only.
 *
 * `privateKeyPem` is the reason this type never leaves the process: it is the
 * signer's identity. Callers must zeroize it (see `withKeystore`) rather than
 * letting it fall out of scope at an unknown time.
 */
export type ParsedKeystore = {
	certificatePem: string
	/** Certificate DER bytes, for fingerprinting and CMS construction. */
	certificateDer: Uint8Array
	privateKeyPem: string
	/** Any intermediates the keystore shipped with, leaf-first. */
	chainPem: string[]
	summary: CertificateSummary
}

/**
 * Where a signing identity comes from.
 *
 * Two implementations exist by design, and the seam between them is the whole
 * key-custody decision: a signer-supplied keystore that lives for one request
 * (SC1/SC2) and the organization's own seal, loaded from configuration at boot
 * (SC7). A managed-custody implementation would be a third, additive, with no
 * change to any caller.
 */
export interface CertificateSource {
	/** A short label for logs and audit payloads. Never the key itself. */
	readonly kind: "session-keystore" | "org-seal"
	/** Resolve the keystore. Implementations must not cache the private key. */
	load(): Promise<ParsedKeystore>
}

/**
 * A signing identity that produces an RSA PKCS#1 v1.5 signature.
 *
 * `sign` covers the SHA-256 digest of the CMS authenticated attributes. The
 * PKCS#12 implementation applies the DigestInfo encoding inside `sign`, so a
 * verifier checking that digest accepts the signature.
 *
 * Certificate, chain and algorithm are public and may be kept. The private
 * key is not a field of this object: each `sign` loads it, uses it, and
 * releases it.
 */
export interface SigningKey {
	readonly certificatePem: string
	readonly chainPem: readonly string[]
	/** Key algorithm and size, e.g. `RSA-2048`, read from the certificate. */
	readonly algorithm: string
	sign(digest: Uint8Array): Promise<Uint8Array>
}
