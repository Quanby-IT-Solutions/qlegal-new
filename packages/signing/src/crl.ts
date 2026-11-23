import forge from "node-forge"

const asn1 = forge.asn1

/** sha256WithRSAEncryption. The only algorithm the Quanby Signing CA signs with. */
const SHA256_WITH_RSA = "1.2.840.113549.1.1.11"
const OID_AUTHORITY_KEY_IDENTIFIER = "2.5.29.35"
const OID_CRL_NUMBER = "2.5.29.20"

export type RevokedCertificate = {
	/** Hex serial exactly as printed on the certificate. */
	serialNumber: string
	revokedAt: Date
}

export type BuildCrlInput = {
	issuingCertPem: string
	/** Encrypted PKCS#8 or traditional PEM, as `SIGNING_CA_ISSUING_KEY_PEM` holds it. */
	encryptedIssuingKeyPem: string
	keyPassphrase: string
	revoked: readonly RevokedCertificate[]
	/** `thisUpdate` is one minute before this, to absorb clock skew. */
	now?: Date
	/** How long relying parties may cache the list. Default 24 hours. */
	validForMs?: number
}

export type BuiltCrl = {
	der: Uint8Array
	thisUpdate: Date
	nextUpdate: Date
	crlNumber: number
}

/**
 * Build a DER X.509 v2 CRL signed by the issuing CA (RFC 5280 section 5).
 *
 * node-forge cannot write CRLs, so the ASN.1 is assembled by hand. The CA
 * key is decrypted for this one signature and not retained. `cRLNumber` is the
 * `thisUpdate` second count, so it only ever rises.
 */
export function buildCrl(input: BuildCrlInput): BuiltCrl {
	if (!input.keyPassphrase) {
		throw new Error("The issuing CA key passphrase is required")
	}
	const issuing = forge.pki.certificateFromPem(input.issuingCertPem)
	let key: forge.pki.rsa.PrivateKey | null
	try {
		key = forge.pki.decryptRsaPrivateKey(input.encryptedIssuingKeyPem, input.keyPassphrase)
	} catch {
		// A wrong passphrase can pass the padding check and then throw
		// "Unparsed DER bytes remain after ASN.1 parsing." The cause is omitted:
		// it would put the forge text, and possibly key material, back on the error.
		throw new Error("The issuing CA key could not be decrypted")
	}
	if (!key) {
		throw new Error("The issuing CA key could not be decrypted")
	}

	const now = input.now ?? new Date()
	const thisUpdate = new Date(now.getTime() - 60_000)
	const nextUpdate = new Date(now.getTime() + (input.validForMs ?? 24 * 60 * 60 * 1000))
	const crlNumber = Math.floor(now.getTime() / 1000)

	const sequence = (value: forge.asn1.Asn1[]) =>
		asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, value)
	const oid = (value: string) =>
		asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OID, false, asn1.oidToDer(value).getBytes())
	const integer = (bytes: string) =>
		asn1.create(asn1.Class.UNIVERSAL, asn1.Type.INTEGER, false, bytes)
	const octets = (bytes: string) =>
		asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OCTETSTRING, false, bytes)
	const time = (date: Date) =>
		date.getUTCFullYear() < 2050
			? asn1.create(asn1.Class.UNIVERSAL, asn1.Type.UTCTIME, false, asn1.dateToUtcTime(date))
			: asn1.create(
					asn1.Class.UNIVERSAL,
					asn1.Type.GENERALIZEDTIME,
					false,
					asn1.dateToGeneralizedTime(date)
				)
	const algorithm = () =>
		sequence([oid(SHA256_WITH_RSA), asn1.create(0, asn1.Type.NULL, false, "")])

	const extensions: forge.asn1.Asn1[] = []
	const keyIdentifier = issuing.getExtension("subjectKeyIdentifier") as {
		subjectKeyIdentifier?: string
	} | null
	if (keyIdentifier?.subjectKeyIdentifier) {
		const aki = sequence([
			asn1.create(
				asn1.Class.CONTEXT_SPECIFIC,
				0,
				false,
				forge.util.hexToBytes(keyIdentifier.subjectKeyIdentifier)
			),
		])
		extensions.push(
			sequence([oid(OID_AUTHORITY_KEY_IDENTIFIER), octets(asn1.toDer(aki).getBytes())])
		)
	}
	extensions.push(
		sequence([
			oid(OID_CRL_NUMBER),
			octets(asn1.toDer(integer(forge.util.hexToBytes(numberToEvenHex(crlNumber)))).getBytes()),
		])
	)

	const tbs: forge.asn1.Asn1[] = [
		integer(String.fromCharCode(1)), // version v2
		algorithm(),
		forge.pki.distinguishedNameToAsn1(issuing.subject),
		time(thisUpdate),
		time(nextUpdate),
	]
	if (input.revoked.length > 0) {
		tbs.push(
			sequence(
				input.revoked.map(entry =>
					sequence([
						integer(forge.util.hexToBytes(serialHex(entry.serialNumber))),
						time(entry.revokedAt),
					])
				)
			)
		)
	}
	tbs.push(asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [sequence(extensions)]))
	const tbsCertList = sequence(tbs)

	const digest = forge.md.sha256.create()
	digest.update(asn1.toDer(tbsCertList).getBytes())
	const signature = key.sign(digest)

	const crl = sequence([
		tbsCertList,
		algorithm(),
		asn1.create(asn1.Class.UNIVERSAL, asn1.Type.BITSTRING, false, `\u0000${signature}`),
	])
	return {
		der: Buffer.from(asn1.toDer(crl).getBytes(), "binary"),
		thisUpdate,
		nextUpdate,
		crlNumber,
	}
}

/** The serial's bytes as the certificate carries them, padded to whole bytes. */
function serialHex(serial: string): string {
	const hex = serial.trim().toLowerCase()
	if (!/^[0-9a-f]+$/.test(hex)) {
		throw new Error("A revoked certificate serial is not hexadecimal")
	}
	return hex.length % 2 === 0 ? hex : `0${hex}`
}

/** Non-negative integer as DER content bytes (a leading 00 keeps it positive). */
function numberToEvenHex(value: number): string {
	let hex = value.toString(16)
	if (hex.length % 2 === 1) hex = `0${hex}`
	if (Number.parseInt(hex.slice(0, 2), 16) >= 0x80) hex = `00${hex}`
	return hex
}
