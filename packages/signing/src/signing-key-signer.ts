import { createHash } from "node:crypto"
import { Signer } from "@signpdf/utils"
import forge from "node-forge"

import { CertificateError, type SigningKey } from "./types.js"

type Attribute = { type: string; value?: Date | string | forge.util.ByteBuffer }

/** `id-aa-signingCertificateV2` (RFC 5035). SHA-256 is the DEFAULT hash. */
const SIGNING_CERTIFICATE_V2_OID = "1.2.840.113549.1.9.16.2.47"

const SHA256_OID = forge.pki.oids.sha256 as string
const RSA_OID = forge.pki.oids.rsaEncryption as string
const DATA_OID = forge.pki.oids.data as string

const ATTRIBUTE_DIGEST_MISMATCH =
	"The CMS authenticated-attribute digest did not match the digest passed to the signing key."

/**
 * `@signpdf`'s Signer, driven by a {@link SigningKey}.
 *
 * node-forge's `pkcs7.sign` is synchronous and calls `key.sign` itself, so
 * the async signing key cannot run inside that call. The attribute digest is
 * computed first, the key signs it, and the stored SignerInfo is checked
 * against that same digest before the CMS is emitted.
 */
export class SigningKeySigner extends Signer {
	constructor(private readonly signingKey: SigningKey) {
		super()
	}

	override async sign(pdfBuffer: Buffer, signingTime?: Date): Promise<Buffer> {
		if (!Buffer.isBuffer(pdfBuffer)) {
			throw new CertificateError("MALFORMED", "PDF expected as Buffer.")
		}
		// PAdES baseline forbids the CMS signing-time attribute. The claimed
		// time is the signature dictionary's `/M`, written by the placeholder.
		return detachedCms(pdfBuffer, this.signingKey, signingTime ?? new Date(), "pades")
	}
}

/**
 * Detached CMS SignedData over `content`.
 *
 * SHA-256, RSA PKCS#1 v1.5. Signed attributes are contentType (`id-data`),
 * messageDigest, and ESS signing-certificate-v2. CAdES also includes
 * signingTime (EN 319 122-1). PAdES does not (EN 319 142-1 Table 1); the
 * claimed time lives in the PDF signature dictionary `/M`. The signer
 * certificate is first in the CMS, then every certificate in
 * `signingKey.chainPem` in that array's order.
 *
 * node-forge's `p7.addSigner` cannot encode signing-certificate-v2
 * (`_attributeToAsn1` only knows the three PKCS#9 attributes). The SignedData
 * shell — digest algorithms, the detached `id-data` ContentInfo, and the
 * certificate bag — stays forge's. The SignerInfo is built with `forge.asn1`
 * and spliced in.
 */
/** PAdES omits CMS signing-time. CAdES baseline requires it. */
export type DetachedCmsProfile = "pades" | "cades"

export async function detachedCms(
	content: Buffer,
	signingKey: SigningKey,
	signingTime: Date = new Date(),
	profile: DetachedCmsProfile = "cades"
): Promise<Buffer> {
	const identity = certificateIdentity(signingKey.certificatePem)
	const contentDigest = forge.util.createBuffer(createHash("sha256").update(content).digest())
	const attributes = derSorted([
		attributeToAsn1({ type: forge.pki.oids.contentType as string, value: DATA_OID }),
		// CAdES-B-B requires signing-time. PAdES baseline forbids it.
		...(profile === "cades"
			? [attributeToAsn1({ type: forge.pki.oids.signingTime as string, value: signingTime })]
			: []),
		attributeToAsn1({ type: forge.pki.oids.messageDigest as string, value: contentDigest }),
		signingCertificateV2Attribute(identity),
	])
	const attributeSet = forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.SET,
		true,
		attributes
	)
	// The signature covers the SET (tag 0x31). The stored form is the same
	// content under `[0] IMPLICIT` (tag 0xA0).
	const attributeDigest = createHash("sha256").update(derBytes(attributeSet)).digest()
	const signature = await signingKey.sign(new Uint8Array(attributeDigest))
	const signedAttrs = forge.asn1.create(forge.asn1.Class.CONTEXT_SPECIFIC, 0, true, attributes)
	assertCmsAttributeDigest(new Uint8Array(attributeDigest), signedAttrs)

	const shell = forge.pkcs7.createSignedData() as unknown as SignedDataShell
	// Signer first, then the chain as `SigningKey` already holds it. Bag order
	// inside the PKCS#12 is not reapplied here.
	shell.addCertificate(signingKey.certificatePem)
	for (const intermediate of signingKey.chainPem) shell.addCertificate(intermediate)
	shell.contentInfo = forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.SEQUENCE,
		true,
		[oid(DATA_OID)]
	)
	shell.digestAlgorithmIdentifiers = [algorithmIdentifier(SHA256_OID)]
	shell.signerInfos = [
		signerInfo({
			issuer: identity.issuer,
			serial: identity.serial,
			signedAttrs,
			signature,
		}),
	]

	return derBytes(shell.toAsn1())
}

/**
 * The digest passed to the key is the SHA-256 of these signed attributes.
 *
 * Rebuilt as a SET from the stored `[0]` content, so a SignerInfo whose
 * attributes are not the bytes that were signed is refused before it is
 * emitted. `SigningKey.sign` separately refuses a digest that is not 32 bytes.
 */
export function assertCmsAttributeDigest(
	digest: Uint8Array,
	signedAttributes: forge.asn1.Asn1
): void {
	const attributeSet = forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.SET,
		true,
		nodesOf(signedAttributes)
	)
	const actual = createHash("sha256").update(derBytes(attributeSet)).digest()
	if (digest.byteLength !== actual.byteLength || !actual.equals(Buffer.from(digest))) {
		throw new CertificateError("MALFORMED", ATTRIBUTE_DIGEST_MISMATCH)
	}
}

type SignedDataShell = {
	addCertificate(certificate: string): void
	contentInfo: forge.asn1.Asn1 | null
	digestAlgorithmIdentifiers: forge.asn1.Asn1[]
	signerInfos: forge.asn1.Asn1[]
	toAsn1(): forge.asn1.Asn1
}

/** Issuer Name and serial, taken from the certificate's own ASN.1. */
function certificateIdentity(pem: string): {
	certificateDer: Buffer
	issuer: forge.asn1.Asn1
	serial: forge.asn1.Asn1
} {
	const certificateDer = Buffer.from(forge.pki.pemToDer(pem).getBytes(), "binary")
	const certificate = forge.asn1.fromDer(certificateDer.toString("binary"))
	const tbs = nodesOf(certificate)[0]
	const fields = tbs ? nodesOf(tbs) : []
	const versionPresent = fields[0]?.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC
	const serial = fields[versionPresent ? 1 : 0]
	const issuer = fields[versionPresent ? 3 : 2]
	if (!serial || !issuer) {
		throw new CertificateError("MALFORMED", "The signing certificate could not be read.")
	}
	return { certificateDer, issuer, serial }
}

/**
 * ESS signing-certificate-v2 (RFC 5035).
 *
 * `hashAlgorithm` is omitted: SHA-256 is the DEFAULT, and DER does not encode
 * defaults. `certHash` is the SHA-256 of the signer certificate DER.
 * `issuerSerial.issuer` is a GeneralNames directoryName holding the
 * certificate's issuer Name unchanged.
 */
function signingCertificateV2Attribute(identity: {
	certificateDer: Buffer
	issuer: forge.asn1.Asn1
	serial: forge.asn1.Asn1
}): forge.asn1.Asn1 {
	const certHash = createHash("sha256").update(identity.certificateDer).digest()
	const essCertId = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.OCTETSTRING,
			false,
			certHash.toString("binary")
		),
		forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
			forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
				// directoryName [4] EXPLICIT Name
				forge.asn1.create(forge.asn1.Class.CONTEXT_SPECIFIC, 4, true, [identity.issuer]),
			]),
			identity.serial,
		]),
	])
	const signingCertificate = forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.SEQUENCE,
		true,
		[forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [essCertId])]
	)
	return attributeSequence(SIGNING_CERTIFICATE_V2_OID, signingCertificate)
}

function signerInfo(input: {
	issuer: forge.asn1.Asn1
	serial: forge.asn1.Asn1
	signedAttrs: forge.asn1.Asn1
	signature: Uint8Array
}): forge.asn1.Asn1 {
	return forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
		integer(1),
		forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
			input.issuer,
			input.serial,
		]),
		algorithmIdentifier(SHA256_OID),
		input.signedAttrs,
		algorithmIdentifier(RSA_OID),
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.OCTETSTRING,
			false,
			Buffer.from(input.signature).toString("binary")
		),
	])
}

/** SET OF, ordered by each element's DER encoding. */
function derSorted(nodes: forge.asn1.Asn1[]): forge.asn1.Asn1[] {
	return [...nodes].sort((left, right) => derBytes(left).compare(derBytes(right)))
}

function attributeSequence(oidValue: string, value: forge.asn1.Asn1): forge.asn1.Asn1 {
	return forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
		oid(oidValue),
		forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, [value]),
	])
}

/**
 * One PKCS#9 attribute.
 *
 * The digest of the SET of these is what `SigningKey.sign` covers. signingTime
 * uses UTCTime from 1950 through 2049 and GeneralizedTime outside that window.
 */
function attributeToAsn1(attr: Attribute): forge.asn1.Asn1 {
	let value: forge.asn1.Asn1
	if (attr.type === forge.pki.oids.contentType) {
		value = oid(attr.value as string)
	} else if (attr.type === forge.pki.oids.messageDigest) {
		value = forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.OCTETSTRING,
			false,
			(attr.value as forge.util.ByteBuffer).bytes()
		)
	} else if (attr.type === forge.pki.oids.signingTime) {
		const date = attr.value as Date
		const utc = date >= new Date("1950-01-01T00:00:00Z") && date < new Date("2050-01-01T00:00:00Z")
		value = utc
			? forge.asn1.create(
					forge.asn1.Class.UNIVERSAL,
					forge.asn1.Type.UTCTIME,
					false,
					forge.asn1.dateToUtcTime(date)
				)
			: forge.asn1.create(
					forge.asn1.Class.UNIVERSAL,
					forge.asn1.Type.GENERALIZEDTIME,
					false,
					forge.asn1.dateToGeneralizedTime(date)
				)
	} else {
		throw new CertificateError("MALFORMED", "Unsupported CMS authenticated attribute.")
	}

	return attributeSequence(attr.type, value)
}

function algorithmIdentifier(oidValue: string): forge.asn1.Asn1 {
	return forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
		oid(oidValue),
		forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.NULL, false, ""),
	])
}

function oid(value: string): forge.asn1.Asn1 {
	return forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.OID,
		false,
		forge.asn1.oidToDer(value).getBytes()
	)
}

function integer(value: number): forge.asn1.Asn1 {
	return forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.INTEGER,
		false,
		forge.asn1.integerToDer(value).getBytes()
	)
}

function nodesOf(node: forge.asn1.Asn1): forge.asn1.Asn1[] {
	return Array.isArray(node.value) ? (node.value as forge.asn1.Asn1[]) : []
}

function derBytes(node: forge.asn1.Asn1): Buffer {
	return Buffer.from(forge.asn1.toDer(node).getBytes(), "binary")
}
