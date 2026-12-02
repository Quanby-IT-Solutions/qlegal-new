import { createHash } from "node:crypto"
import forge from "node-forge"

import { CertificateError, type CertificateSummary, type ParsedKeystore } from "./types.js"

/**
 * Largest keystore accepted, in bytes.
 *
 * A PNPKI p12 holding one RSA-2048 key and its certificate is ~8 KB; 64 KB
 * leaves generous room for a full chain while keeping an oversized upload from
 * reaching the ASN.1 parser at all. Checked before parsing on purpose — the
 * parser is the attack surface.
 */
export const MAX_KEYSTORE_BYTES = 64 * 1024

/** OID for the X.509 `keyUsage` extension's digitalSignature bit. */
const KEY_USAGE_EXTENSION = "keyUsage"

/**
 * forge types `pki.oids` as a loose record, so the well-known OIDs it ships
 * are read through these constants rather than indexed inline — an undefined
 * bag type would silently select nothing.
 */
const CERT_BAG = forge.pki.oids.certBag as string
const SHROUDED_KEY_BAG = forge.pki.oids.pkcs8ShroudedKeyBag as string
const KEY_BAG = forge.pki.oids.keyBag as string

function oidToName(oid: string): string {
	// forge exposes short names for the common attributes; fall back to the OID
	// itself so an unusual DN component is reported rather than dropped.
	const known: unknown = forge.pki.oids[oid]
	return typeof known === "string" ? known : oid
}

/** A DN as a readable, stable string: `CN=…, O=…, C=…`. */
function formatDistinguishedName(name: forge.pki.Certificate["subject"]): string {
	return name.attributes
		.map(attribute => {
			const label = attribute.shortName ?? oidToName(attribute.type ?? "")
			return `${label}=${String(attribute.value ?? "")}`
		})
		.join(", ")
}

function commonNameOf(name: forge.pki.Certificate["subject"]): string | null {
	const attribute = name.attributes.find(entry => entry.shortName === "CN")
	const value = attribute?.value
	return typeof value === "string" && value.length > 0 ? value : null
}

/** Key algorithm and size, e.g. `RSA-2048`, for display and policy checks. */
function describeKey(certificate: forge.pki.Certificate): string {
	const publicKey = certificate.publicKey as { n?: { bitLength(): number } } | undefined
	const bits = publicKey?.n?.bitLength()
	return bits ? `RSA-${bits}` : "unknown"
}

/** `id-ad-ocsp` — the AIA access method that marks an OCSP responder. */
const ID_AD_OCSP = "1.3.6.1.5.5.7.48.1"

/**
 * `GeneralName` CHOICE index for `uniformResourceIdentifier` (RFC 5280 4.2.1.6):
 * context-specific tag 6, primitive, holding an IA5String.
 */
const GENERAL_NAME_URI = 6

type Extension = forge.pki.Certificate["extensions"][number]

/** Parse an unhandled extension's raw DER, or null when it will not parse. */
function extensionAsn1(extension: Extension): forge.asn1.Asn1 | null {
	const value = (extension as Record<string, unknown>).value
	if (typeof value !== "string" || value.length === 0) return null
	try {
		return forge.asn1.fromDer(forge.util.createBuffer(value))
	} catch {
		// A malformed extension is a fact about one CA's certificate, not a reason
		// to refuse the whole keystore. These endpoints are advisory here; SC4
		// decides what to do when a certificate advertises none.
		return null
	}
}

/** Every `uniformResourceIdentifier` GeneralName under this node, in order. */
function collectUris(node: forge.asn1.Asn1, found: string[] = []): string[] {
	if (
		node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC &&
		node.type === GENERAL_NAME_URI &&
		typeof node.value === "string"
	) {
		found.push(node.value)
		return found
	}

	if (Array.isArray(node.value)) {
		for (const child of node.value) collectUris(child, found)
	}
	return found
}

/**
 * Revocation endpoints the certificate advertises.
 *
 * Read from the certificate rather than configured: hardcoding one CA's URLs
 * would make the package PNPKI-specific, and the whole point of reading AIA
 * and CDP is that any conformant CA works.
 *
 * ## Why this decodes ASN.1 instead of scanning the DER
 *
 * forge leaves both extensions as raw DER, and this used to pull the URLs out
 * with a regex over that string (`/https?:\/\/[^\s\x00-\x1f"']+/`). That
 * works only while the URI is the LAST thing in the extension. The byte after
 * it is the next element's tag, and a SEQUENCE tag is `0x30` — printable `0` —
 * followed by a length byte that is often printable too. So a certificate
 * advertising two CRL distribution points yielded
 * `http://crl1.example.gov.ph/a.crl0&` for the first and a clean URL for the
 * last; an AIA with two access descriptions did the same. Real PNPKI
 * certificates carry several of both.
 *
 * Nothing asserted the extracted values, so it stayed invisible: these feed
 * SC4's revocation check, where a URL with the next DER tag glued to its path
 * is a request that cannot succeed.
 *
 * Decoding is both correct and simpler — a `uniformResourceIdentifier`
 * GeneralName is context tag 6 and its value is exactly the URI, so there is
 * no guessing about where it ends.
 *
 * AIA is also filtered to `id-ad-ocsp`, which the scan could not do. The same
 * extension almost always carries `id-ad-caIssuers` as well (where to fetch
 * the issuer's own certificate), and reporting that as a responder would send
 * SC4 to POST an OCSP request at a `.p7c` file.
 */
function readRevocationUrls(certificate: forge.pki.Certificate): {
	ocspUrls: string[]
	crlUrls: string[]
} {
	const ocspUrls: string[] = []
	const crlUrls: string[] = []

	for (const extension of certificate.extensions) {
		if (extension.name === "authorityInfoAccess") {
			const parsed = extensionAsn1(extension)
			if (!parsed || !Array.isArray(parsed.value)) continue

			// AuthorityInfoAccessSyntax ::= SEQUENCE OF AccessDescription
			// AccessDescription ::= SEQUENCE { accessMethod OID, accessLocation GeneralName }
			for (const description of parsed.value) {
				if (!Array.isArray(description.value)) continue
				const [method, ...rest] = description.value
				if (!method || method.type !== forge.asn1.Type.OID) continue
				if (forge.asn1.derToOid(method.value as string) !== ID_AD_OCSP) continue
				for (const location of rest) ocspUrls.push(...collectUris(location))
			}
		}

		if (extension.name === "cRLDistributionPoints") {
			const parsed = extensionAsn1(extension)
			if (!parsed) continue
			// A DistributionPoint nests GeneralNames two context tags deep and its
			// other CHOICE arms carry no URI, so collecting every URI under the
			// extension is both correct and robust to that nesting.
			crlUrls.push(...collectUris(parsed))
		}
	}

	return { ocspUrls: [...new Set(ocspUrls)], crlUrls: [...new Set(crlUrls)] }
}

/** True when keyUsage is absent (unconstrained) or permits signing. */
function allowsDigitalSignature(certificate: forge.pki.Certificate): boolean {
	const extension = certificate.extensions.find(entry => entry.name === KEY_USAGE_EXTENSION) as
		| { digitalSignature?: boolean; nonRepudiation?: boolean }
		| undefined

	// An absent keyUsage places no restriction, which is what the RFC says and
	// what signing tools accept. Treating it as a refusal would reject valid
	// certificates for having fewer extensions.
	if (!extension) return true
	return Boolean(extension.digitalSignature || extension.nonRepudiation)
}

/** Facts for display and audit. Never includes key material. */
export function summarizeCertificate(certificate: forge.pki.Certificate): CertificateSummary {
	const der = forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes()
	const derBytes = Buffer.from(der, "binary")
	const { ocspUrls, crlUrls } = readRevocationUrls(certificate)

	return {
		subjectCommonName: commonNameOf(certificate.subject),
		subjectDistinguishedName: formatDistinguishedName(certificate.subject),
		issuerCommonName: commonNameOf(certificate.issuer),
		issuerDistinguishedName: formatDistinguishedName(certificate.issuer),
		serialNumber: certificate.serialNumber.toUpperCase(),
		validFrom: certificate.validity.notBefore,
		validTo: certificate.validity.notAfter,
		keyAlgorithm: describeKey(certificate),
		fingerprintSha256: createHash("sha256").update(derBytes).digest("hex").toUpperCase(),
		ocspUrls,
		crlUrls,
		allowsDigitalSignature: allowsDigitalSignature(certificate),
	}
}

/**
 * Parse a PKCS#12 keystore into its certificate, chain and private key.
 *
 * PNPKI issues p12 files with legacy SHA1/3DES password-based encryption,
 * which modern OpenSSL refuses without `-legacy` but node-forge reads
 * directly — that compatibility is the reason forge is the dependency here.
 *
 * A wrong password and malformed bytes are reported as DIFFERENT codes even
 * though forge raises a similar-looking error for both: a signer who mistyped
 * their passphrase needs to know that, and telling them "the file is corrupt"
 * sends them to re-download a keystore they can only download once.
 */
export function parseP12(bytes: Uint8Array, passphrase: string): ParsedKeystore {
	if (bytes.byteLength === 0) {
		throw new CertificateError("MALFORMED", "The keystore file is empty.")
	}
	if (bytes.byteLength > MAX_KEYSTORE_BYTES) {
		throw new CertificateError(
			"TOO_LARGE",
			`The keystore is larger than ${Math.floor(MAX_KEYSTORE_BYTES / 1024)} KB, which no PKCS#12 signing certificate should be.`
		)
	}

	let asn1: forge.asn1.Asn1
	try {
		asn1 = forge.asn1.fromDer(forge.util.createBuffer(Buffer.from(bytes).toString("binary")))
	} catch {
		throw new CertificateError(
			"MALFORMED",
			"This file is not a PKCS#12 keystore. Upload the .p12 file issued to you."
		)
	}

	let p12: forge.pkcs12.Pkcs12Pfx
	try {
		p12 = forge.pkcs12.pkcs12FromAsn1(asn1, passphrase)
	} catch (error) {
		// forge reports an authentication failure for a wrong password and a
		// parse failure for bad structure; the message is the only separator.
		const message = error instanceof Error ? error.message : ""
		if (/invalid password|mac could not be verified|authenticat/i.test(message)) {
			throw new CertificateError("WRONG_PASSWORD", "That password does not open this keystore.")
		}
		throw new CertificateError(
			"MALFORMED",
			"This keystore could not be read. Upload the .p12 file issued to you."
		)
	}

	const certBags: forge.pkcs12.Bag[] = p12.getBags({ bagType: CERT_BAG })[CERT_BAG] ?? []
	const certificates = certBags
		.map(bag => bag.cert)
		.filter((cert): cert is forge.pki.Certificate => Boolean(cert))

	if (certificates.length === 0) {
		throw new CertificateError("NO_CERTIFICATE", "This keystore contains no certificate.")
	}

	const keyBags: forge.pkcs12.Bag[] =
		p12.getBags({ bagType: SHROUDED_KEY_BAG })[SHROUDED_KEY_BAG] ??
		p12.getBags({ bagType: KEY_BAG })[KEY_BAG] ??
		[]
	const privateKey = keyBags.map(bag => bag.key).find(key => Boolean(key))

	if (!privateKey) {
		throw new CertificateError(
			"NO_PRIVATE_KEY",
			"This keystore contains no private key, so it cannot sign."
		)
	}

	// PKCS#12 signing in this package is RSA, matching `@signpdf/signer-p12`
	// and `signCades`. An EC or other key is a typed refusal, not a forge crash.
	let privateKeyPem: string
	try {
		privateKeyPem = forge.pki.privateKeyToPem(privateKey)
	} catch {
		throw new CertificateError(
			"UNSUPPORTED_KEY",
			"This keystore is not an RSA key. Qsign signs with RSA, which is what PKCS#12 signing accepts."
		)
	}

	// The leaf is the certificate whose subject is not any other's issuer: a
	// keystore may ship intermediates, and picking the first bag would
	// sometimes pick a CA certificate and sign as the authority.
	const issuers = new Set(certificates.map(cert => formatDistinguishedName(cert.issuer)))
	const leaf =
		certificates.find(cert => !issuers.has(formatDistinguishedName(cert.subject))) ??
		certificates[0]!
	const chain = certificates.filter(cert => cert !== leaf)

	const leafDer = forge.asn1.toDer(forge.pki.certificateToAsn1(leaf)).getBytes()

	return {
		certificatePem: forge.pki.certificateToPem(leaf),
		certificateDer: new Uint8Array(Buffer.from(leafDer, "binary")),
		privateKeyPem,
		chainPem: chain.map(cert => forge.pki.certificateToPem(cert)),
		summary: summarizeCertificate(leaf),
	}
}

/**
 * The private key and the leaf certificate are one pair.
 *
 * A keystore can hold the original certificate and a different private key.
 * The certificate fingerprint still matches, and that is not possession of
 * the signing key. RSA is the key this deployment signs with. Any other
 * shape fails closed.
 */
export function privateKeyMatchesLeaf(keystore: ParsedKeystore): boolean {
	type Integer = { compareTo(other: Integer): number }
	try {
		const key = forge.pki.privateKeyFromPem(keystore.privateKeyPem) as { n?: Integer; e?: Integer }
		const certificate = forge.pki.certificateFromPem(keystore.certificatePem)
		const pub = certificate.publicKey as { n?: Integer; e?: Integer }
		if (!key.n || !key.e || !pub.n || !pub.e) return false
		return key.n.compareTo(pub.n) === 0 && key.e.compareTo(pub.e) === 0
	} catch {
		// A non-RSA key is not a match. Callers refuse it; they must not crash.
		return false
	}
}
