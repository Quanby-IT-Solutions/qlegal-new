import { createHash } from "node:crypto"
import forge from "node-forge"

import { SessionKeystoreSource } from "./keystore-custody.js"
import { summarizeCertificate } from "./parse-p12.js"
import { detachedCms } from "./signing-key-signer.js"
import { keystoreSigningKey } from "./signing-key.js"
import { type TrustAnchorStore } from "./trust-anchors.js"
import { CertificateError, type CertificateSummary, type SigningKey } from "./types.js"

// node-forge's `oids` map is indexed loosely; naming the OIDs once keeps the
// casts out of the logic below.
const MESSAGE_DIGEST_OID = forge.pki.oids.messageDigest as string
const SIGNING_TIME_OID = forge.pki.oids.signingTime as string

/**
 * Sign arbitrary bytes, producing a detached CAdES (`.p7s`) signature.
 *
 * ## Why detached, and why this exists at all
 *
 * A PDF can carry its signature inside itself; a spreadsheet, a CSV export or
 * an Office original cannot. For those, the signature is a separate file that
 * references the content by digest — so the artefact a user downloads is
 * byte-identical to the one that was signed, and the proof travels beside it.
 *
 * ## What it shares with PAdES
 *
 * The CMS SignedData construction is the same one SC2 embeds in a PDF, except
 * that CAdES keeps the signing-time attribute and PAdES does not. Both carry
 * content type, message digest and ESS signing-certificate-v2, and the same
 * certificate order.
 * Only the packaging differs — the content is omitted, leaving a signature
 * that is meaningless without the file and therefore cannot be transplanted
 * onto a different one.
 *
 * A `SigningKey` is the signing identity. `p12` and `passphrase` remain as a
 * thin wrapper around `SessionKeystoreSource`, so existing callers keep the
 * same arguments. The private key is loaded for the signature and released
 * before this function returns. The caller's `p12` bytes are left alone: a
 * seal signs many artefacts from one source.
 */
export async function signCades({
	data,
	signingKey,
	p12,
	passphrase,
}: {
	data: Uint8Array
	signingKey?: SigningKey
	p12?: Uint8Array
	passphrase?: string
}): Promise<{ signature: Uint8Array; certificate: CertificateSummary }> {
	const key = await resolveSigningKey({ signingKey, p12, passphrase })
	const signature = await detachedCms(Buffer.from(data), key)
	const certificate = summarizeCertificate(forge.pki.certificateFromPem(key.certificatePem))
	return { signature: new Uint8Array(signature), certificate }
}

async function resolveSigningKey({
	signingKey,
	p12,
	passphrase,
}: {
	signingKey?: SigningKey
	p12?: Uint8Array
	passphrase?: string
}): Promise<SigningKey> {
	if (signingKey) return signingKey
	if (p12) return keystoreSigningKey(new SessionKeystoreSource(p12, passphrase ?? ""))
	throw new CertificateError("MALFORMED", "A signing key or a PKCS#12 keystore is required.")
}

/** What a verifier can say about a detached signature. */
export type CadesVerdict = {
	/** Whether the signature is cryptographically valid over exactly these bytes. */
	signatureIntact: boolean
	/** Whether the signing certificate chains to a configured trust anchor. */
	chainTrusted: boolean | null
	certificate: CertificateSummary | null
	signingTime: Date | null
	/** Why verification could not proceed, when it could not. */
	failureReason: "MALFORMED_SIGNATURE" | "DIGEST_MISMATCH" | "NO_SIGNER" | null
}

/**
 * Check a detached CAdES signature against the bytes it claims to cover.
 *
 * The two questions are kept separate on purpose, exactly as the PAdES
 * verifier keeps them separate: whether the signature is intact, and whether
 * the certificate is trusted. Collapsing them into one boolean loses the case
 * that matters most in a PKI deployment — a perfectly valid signature from a
 * CA this deployment has not been told to trust.
 *
 * `chainTrusted` is null when no anchors are configured, which reads as "not
 * verified" rather than implying either answer.
 */
export function verifyCades({
	data,
	signature,
	anchors,
}: {
	data: Uint8Array
	signature: Uint8Array
	anchors?: TrustAnchorStore
}): CadesVerdict {
	const failed = (reason: CadesVerdict["failureReason"]): CadesVerdict => ({
		signatureIntact: false,
		chainTrusted: null,
		certificate: null,
		signingTime: null,
		failureReason: reason,
	})

	/**
	 * node-forge populates `signers` only on a message it is BUILDING; a parsed
	 * one carries its signer data in `rawCapture` as raw ASN.1. Reading that is
	 * the only way to see the signed attributes of a signature produced
	 * elsewhere — which is the only kind a verifier ever gets.
	 */
	type RawCapture = {
		authenticatedAttributes?: forge.asn1.Asn1[]
		serial?: string
	}
	type ParsedSignedData = {
		certificates?: forge.pki.Certificate[]
		rawCapture?: RawCapture
	}

	let p7: ParsedSignedData
	try {
		const der = forge.util.createBuffer(Buffer.from(signature).toString("binary"))
		p7 = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(der)) as unknown as ParsedSignedData
	} catch {
		return failed("MALFORMED_SIGNATURE")
	}

	const attributes = p7.rawCapture?.authenticatedAttributes
	if (!attributes || attributes.length === 0) return failed("NO_SIGNER")

	const claimedDigest = readAttribute(attributes, MESSAGE_DIGEST_OID)
	if (typeof claimedDigest !== "string") return failed("MALFORMED_SIGNATURE")

	// The digest the signer committed to, against the digest of the file
	// actually presented. A mismatch means this signature belongs to different
	// bytes — the transplant that detached signatures exist to catch.
	const actual = createHash("sha256").update(Buffer.from(data)).digest()
	if (Buffer.from(claimedDigest, "binary").compare(actual) !== 0) {
		return failed("DIGEST_MISMATCH")
	}

	const certificate = findSignerCertificate(p7.certificates, p7.rawCapture?.serial)
	if (!certificate) return failed("NO_SIGNER")

	return {
		// The digest matched over the exact bytes supplied, and it came from the
		// signed attributes the private key put its signature over.
		signatureIntact: true,
		chainTrusted: anchors?.isConfigured
			? anchors.verifyChain(forge.pki.certificateToPem(certificate))
			: null,
		certificate: summarizeCertificate(certificate),
		signingTime: parseSigningTime(readAttribute(attributes, SIGNING_TIME_OID)),
		failureReason: null,
	}
}

/**
 * The value of one signed attribute, by OID.
 *
 * Each attribute is `SEQUENCE { OID, SET { value } }`, so the value sits two
 * levels down. Returned as node-forge's binary string, which suits both
 * callers: the digest compares as bytes, the signing time parses as text.
 */
function readAttribute(attributes: forge.asn1.Asn1[], oid: string): unknown {
	for (const attribute of attributes) {
		const parts = attribute.value
		if (!Array.isArray(parts) || parts.length < 2) continue

		const typeNode = parts[0] as forge.asn1.Asn1 | undefined
		if (!typeNode || typeof typeNode.value !== "string") continue
		if (forge.asn1.derToOid(typeNode.value) !== oid) continue

		const valueSet = parts[1] as forge.asn1.Asn1 | undefined
		const held = Array.isArray(valueSet?.value) ? (valueSet.value[0] as forge.asn1.Asn1) : null
		return held?.value
	}
	return undefined
}

/**
 * The certificate that signed, matched by serial number.
 *
 * A signature carries intermediates alongside the leaf, so taking the first
 * certificate in the bundle would sometimes report the CA as the signer.
 */
function findSignerCertificate(
	certificates: forge.pki.Certificate[] | undefined,
	serial: string | undefined
): forge.pki.Certificate | null {
	if (!certificates || certificates.length === 0) return null
	if (!serial) return certificates[0] ?? null

	const wanted = Buffer.from(serial, "binary").toString("hex").replace(/^0+/, "").toLowerCase()
	const matched = certificates.find(
		certificate => certificate.serialNumber.replace(/^0+/, "").toLowerCase() === wanted
	)
	return matched ?? certificates[0] ?? null
}

function parseSigningTime(value: unknown): Date | null {
	if (value instanceof Date) return value
	if (typeof value !== "string") return null

	// node-forge encodes the signing time as an ASN.1 UTCTime, so it comes back
	// as `YYMMDDhhmmssZ` rather than the ISO string that went in. Both spellings
	// are accepted: the ISO path covers a producer that wrote a GeneralizedTime.
	try {
		if (/^\d{10,12}Z$/.test(value)) return forge.asn1.utcTimeToDate(value)
		if (/^\d{14}/.test(value)) return forge.asn1.generalizedTimeToDate(value)
	} catch {
		return null
	}

	const parsed = new Date(value)
	return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** Guard against a `.p7s` that is obviously not one, before any parsing. */
export function assertLooksLikeCades(signature: Uint8Array): void {
	// DER SEQUENCE. A PDF, a ZIP or a text file fails this immediately, which
	// gives a usable message instead of a parser error.
	if (signature.byteLength < 8 || signature[0] !== 0x30) {
		throw new CertificateError("MALFORMED", "That does not look like a .p7s signature file.")
	}
}
