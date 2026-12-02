import { createHash } from "node:crypto"
import forge from "node-forge"

import { isDssOnlyUpdate } from "./dss.js"
import { summarizeCertificate } from "./parse-p12.js"
import {
	genTimeOfTimestampToken,
	imprintOfTimestampToken,
	TIMESTAMP_TOKEN_OID,
} from "./timestamp.js"
import { type TrustAnchorStore } from "./trust-anchors.js"
import { type CertificateSummary } from "./types.js"

/** Where the claimed signing time was read. A timestamp's genTime, when present, is preferred as `signingTime`. */
export type SigningTimeSource = "PDF_M" | "CMS_ATTRIBUTE"

/** One signature found in a PDF, with everything a verifier needs to judge it. */
export type PadesSignatureVerdict = {
	/** 1-based position in the document, oldest revision first. */
	index: number
	certificate: CertificateSummary | null
	/** Did the CMS verify against the bytes the ByteRange covers? */
	signatureIntact: boolean
	/** Does the signature's chain reach a configured anchor? */
	chainTrusted: boolean
	/** Does the ByteRange cover the whole file, or only an earlier revision? */
	coversWholeDocument: boolean
	/**
	 * When a later revision exists, whether it added ONLY long-term validation
	 * data.
	 *
	 * The distinction a reader needs: "a later revision added archival
	 * validation data" is a normal part of PAdES B-LT, while "a later revision
	 * changed the content" is the incremental-update attack. Collapsing the two
	 * into `coversWholeDocument: false` would make every archived document look
	 * tampered with. Null when the signature covers the whole file, so there is
	 * no later revision to describe.
	 */
	laterRevisionIsValidationDataOnly: boolean | null
	/**
	 * The time a reader should show. A signature timestamp's genTime when one
	 * is embedded; otherwise the claimed time from `/M` or, for a signature
	 * produced before PAdES dropped the CMS attribute, from that attribute.
	 */
	signingTime: Date | null
	/** Where the claimed time came from. Null when neither source was present. */
	signingTimeSource: SigningTimeSource | null
	/** True when an RFC 3161 timestamp token is embedded (B-T and above). */
	hasTimestamp: boolean
	/**
	 * True when this entry is a PAdES archival document timestamp
	 * (`/Type /DocTimeStamp`) rather than somebody's signature.
	 *
	 * The distinction is not cosmetic. A document timestamp's CMS is a
	 * TimeStampToken: its signed attributes digest the token's own TSTInfo, not
	 * the PDF. Verifying it as a detached signature therefore always fails, and
	 * a B-LTA file would report a broken signature it does not have. For these
	 * entries `signatureIntact` means "the token's imprint matches the bytes it
	 * covers", and `certificate` is the TSA's, not a signer's.
	 */
	isDocumentTimestamp: boolean
	/** Why verification failed, when it did. */
	failureReason: string | null
}

export type PadesVerificationResult = {
	/** False when the PDF carries no signature dictionary at all. */
	hasSignatures: boolean
	signatures: PadesSignatureVerdict[]
}

/** Every `/ByteRange [a b c d]` in the file, with the `/Contents` between b and c. */
function findSignatureRanges(
	pdf: Buffer
): Array<{ byteRange: number[]; contentsHex: string; isDocumentTimestamp: boolean }> {
	const text = pdf.toString("latin1")
	const found: Array<{
		byteRange: number[]
		contentsHex: string
		isDocumentTimestamp: boolean
	}> = []
	const pattern = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g

	for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
		const byteRange = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])]
		// `/Contents` is the hex string sitting in the gap the ByteRange skips.
		const gapStart = byteRange[0]! + byteRange[1]!
		const gapEnd = byteRange[2]!
		if (gapEnd <= gapStart) continue

		const gap = text.slice(gapStart, gapEnd)
		const hex = /<([0-9A-Fa-f]+)>/.exec(gap)?.[1]
		if (!hex) continue

		// `/Type` sits in the same dictionary, ahead of `/ByteRange`. Read back
		// only as far as the enclosing `obj` so a neighbouring dictionary cannot
		// lend this one its type.
		const objectStart = text.lastIndexOf("obj", match.index)
		const dictionary = objectStart === -1 ? "" : text.slice(objectStart, match.index)

		found.push({
			byteRange,
			contentsHex: hex,
			isDocumentTimestamp: /\/Type\s*\/DocTimeStamp/.test(dictionary),
		})
	}

	return found
}

/** The bytes a signature actually covers: everything outside the /Contents gap. */
function signedBytesFor(pdf: Buffer, byteRange: number[]): Buffer {
	const [startA, lengthA, startB, lengthB] = byteRange as [number, number, number, number]
	return Buffer.concat([
		pdf.subarray(startA, startA + lengthA),
		pdf.subarray(startB, startB + lengthB),
	])
}

/**
 * Verify every PAdES signature in a PDF.
 *
 * Read-only and offline: the CMS is checked against the bytes its ByteRange
 * covers, and the chain against whatever anchors the deployment configured.
 * Nothing here contacts an OCSP responder or a TSA — revocation at signing
 * time is SC4's job, and deep LTA re-validation is deliberately out of scope
 * (the presence of a timestamp token is reported, not re-verified).
 *
 * Each verdict separates four questions that are genuinely different:
 *
 *  - `signatureIntact` — the cryptography checks out over what it signed.
 *  - `coversWholeDocument` — it signed the whole file, not an earlier revision.
 *    A valid signature over an earlier revision is the classic
 *    incremental-update attack, and collapsing it into "valid" would hide it.
 *  - `chainTrusted` — the issuer is one this deployment trusts.
 *  - `hasTimestamp` — whether the signing time is evidence or a claim.
 */
export function verifyPadesSignatures(
	pdfBytes: Uint8Array,
	options: { anchors: TrustAnchorStore }
): PadesVerificationResult {
	const pdf = Buffer.from(pdfBytes)
	const ranges = findSignatureRanges(pdf)

	if (ranges.length === 0) {
		return { hasSignatures: false, signatures: [] }
	}

	const signatures = ranges.map((range, position) => {
		const [startA, lengthA, startB, lengthB] = range.byteRange as [number, number, number, number]
		const validRange =
			range.byteRange.every(Number.isSafeInteger) &&
			startA === 0 &&
			lengthA > 0 &&
			startB > lengthA &&
			lengthB >= 0 &&
			startB + lengthB <= pdf.length &&
			/^<[0-9A-Fa-f]+>$/.test(pdf.subarray(lengthA, startB).toString("latin1"))
		const verdict: PadesSignatureVerdict = {
			index: position + 1,
			certificate: null,
			signatureIntact: false,
			chainTrusted: false,
			// The last byte the range covers should be the last byte of the file.
			coversWholeDocument: validRange && startB + lengthB === pdf.length,
			laterRevisionIsValidationDataOnly: null,
			signingTime: null,
			signingTimeSource: null,
			hasTimestamp: false,
			isDocumentTimestamp: range.isDocumentTimestamp,
			failureReason: null,
		}

		try {
			if (!validRange) throw new Error("Invalid signature ByteRange or Contents gap.")
			const der = Buffer.from(range.contentsHex, "hex")
			// Trailing zero padding fills the reserved /Contents space.
			const trimmed = der.subarray(0, findDerEnd(der))
			const covered = signedBytesFor(pdf, range.byteRange)

			if (range.isDocumentTimestamp) {
				// Judged WITHOUT forge's PKCS#7 reader. The token ties itself to the
				// file through its TSTInfo messageImprint, which is readable straight
				// out of the DER — and forge refuses several content types a real
				// authority may legitimately use, which would otherwise turn a good
				// archival timestamp into "this signature could not be read".
				// `signingTimeSource` stays null: a TSA's genTime is evidence, not a
				// claim read off `/M`.
				verdict.hasTimestamp = true
				verdict.signingTime = genTimeOfTimestampToken(trimmed)
				const imprint = imprintOfTimestampToken(trimmed)
				const expected = createHash("sha256").update(covered).digest()
				verdict.signatureIntact = Boolean(imprint && Buffer.from(imprint).equals(expected))
				verdict.certificate = timestampCertificate(trimmed)
			} else {
				const asn1 = forge.asn1.fromDer(forge.util.createBuffer(trimmed.toString("binary")))
				const message = forge.pkcs7.messageFromAsn1(asn1) as forge.pkcs7.PkcsSignedData & {
					rawCapture?: { signature?: string; authenticatedAttributes?: unknown[] }
					certificates?: forge.pki.Certificate[]
				}

				const signerCertificate = message.certificates?.[0]
				if (signerCertificate) {
					verdict.certificate = summarizeCertificate(signerCertificate)
					verdict.chainTrusted = options.anchors.verifyChain(
						forge.pki.certificateToPem(signerCertificate),
						(message.certificates ?? []).slice(1).map(cert => forge.pki.certificateToPem(cert))
					)
				}

				verdict.signatureIntact = verifySignedData(message, covered)
				const claimed = claimedSigningTime(message, pdf, range.byteRange)
				verdict.signingTimeSource = claimed.source
				verdict.hasTimestamp = hasTimestampToken(trimmed)
				const genTime = verdict.hasTimestamp ? timestampGenTime(trimmed) : null
				verdict.signingTime = genTime ?? claimed.time
			}

			if (!verdict.coversWholeDocument) {
				// Say WHAT the later revision did, rather than leaving "the document
				// changed" hanging over an ordinary archival augmentation.
				verdict.laterRevisionIsValidationDataOnly = isDssOnlyUpdate(
					pdfBytes,
					range.byteRange[2]! + range.byteRange[3]!
				)
			}

			if (!verdict.signatureIntact) {
				verdict.failureReason = range.isDocumentTimestamp
					? "The document timestamp does not cover the bytes it sits in."
					: "The signature does not match the bytes it covers."
			}
		} catch (error) {
			verdict.failureReason = `This signature could not be read: ${
				error instanceof Error ? error.message : "unknown error"
			}`
		}

		return verdict
	})

	return { hasSignatures: true, signatures }
}

/**
 * The authority's own certificate out of a timestamp token, best effort.
 *
 * Best effort because it is a nicety, not the verdict: the token is judged by
 * its imprint, and an authority that did not ship its certificate (no
 * `certReq`) still produced a valid timestamp. Walked structurally rather than
 * through forge's PKCS#7 reader, which rejects the token's inner content type.
 */
function timestampCertificate(tokenDer: Buffer): CertificateSummary | null {
	try {
		const root = forge.asn1.fromDer(forge.util.createBuffer(tokenDer.toString("binary")))
		// ContentInfo { contentType, [0] { SignedData } }
		const signedData = ((root.value as forge.asn1.Asn1[])[1]?.value as forge.asn1.Asn1[])?.[0]
		if (!signedData) return null

		// SignedData's certificates are its `[0] IMPLICIT` element.
		const certificates = (signedData.value as forge.asn1.Asn1[]).find(
			node => node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node.type === 0
		)
		const first = (certificates?.value as forge.asn1.Asn1[] | undefined)?.[0]
		return first ? summarizeCertificate(forge.pki.certificateFromAsn1(first)) : null
	} catch {
		return null
	}
}

/** Length of the DER structure at the head of a zero-padded buffer. */
function findDerEnd(der: Buffer): number {
	// SEQUENCE (0x30) + long-form length: 0x80 | n, then n length bytes.
	if (der.length < 2 || der[0] !== 0x30) return der.length
	const lengthByte = der[1]!
	if (lengthByte < 0x80) return 2 + lengthByte

	const lengthBytes = lengthByte & 0x7f
	if (lengthBytes === 0 || der.length < 2 + lengthBytes) return der.length

	let length = 0
	for (let index = 0; index < lengthBytes; index++) {
		length = (length << 8) | der[2 + index]!
	}
	return 2 + lengthBytes + length
}

/**
 * Verify the CMS SignedData over the covered bytes.
 *
 * forge's `pkcs7` verifies a message whose content is embedded; a PDF
 * signature is DETACHED, so the covered bytes are supplied as the content
 * before verifying. The digest in the signed attributes is what actually ties
 * the signature to the document, so it is compared explicitly.
 */
function verifySignedData(
	message: forge.pkcs7.PkcsSignedData & {
		rawCapture?: { signature?: string; authenticatedAttributes?: unknown[] }
		certificates?: forge.pki.Certificate[]
	},
	covered: Buffer
): boolean {
	const capture = message.rawCapture
	const certificate = message.certificates?.[0]
	if (!capture?.signature || !certificate) return false

	const attributes = capture.authenticatedAttributes
	if (!Array.isArray(attributes) || attributes.length === 0) return false

	// The messageDigest attribute must equal the digest of the covered bytes.
	const expectedDigest = createHash("sha256").update(covered).digest("hex")
	const attributeSet = forge.asn1.create(
		forge.asn1.Class.UNIVERSAL,
		forge.asn1.Type.SET,
		true,
		attributes as forge.asn1.Asn1[]
	)
	const attributeDer = forge.asn1.toDer(attributeSet).getBytes()

	let messageDigestHex: string | null = null
	for (const attribute of attributes as Array<{ value?: unknown }>) {
		const value = attribute.value as Array<{ value?: unknown }> | undefined
		const oid = value?.[0]?.value
		if (typeof oid !== "string") continue
		if (forge.asn1.derToOid(oid) !== forge.pki.oids.messageDigest) continue

		const digestSet = value?.[1]?.value as Array<{ value?: unknown }> | undefined
		const digest = digestSet?.[0]?.value
		if (typeof digest === "string") {
			messageDigestHex = forge.util.bytesToHex(digest)
		}
	}

	if (messageDigestHex !== expectedDigest) return false

	// And the signature must verify over the signed attributes.
	const digest = forge.md.sha256.create()
	digest.update(attributeDer)
	try {
		const publicKey = certificate.publicKey as forge.pki.rsa.PublicKey
		return publicKey.verify(digest.digest().bytes(), capture.signature)
	} catch {
		return false
	}
}

/**
 * Claimed signing time.
 *
 * A current PAdES signature has no CMS signing-time; `/M` in the signature
 * dictionary is the claim. A signature produced before that change still
 * carries the attribute, and that value wins so those documents keep their
 * time. UTCTime and GeneralizedTime are both accepted.
 */
function claimedSigningTime(
	message: forge.pkcs7.PkcsSignedData & {
		rawCapture?: { authenticatedAttributes?: unknown[] }
	},
	pdf: Buffer,
	byteRange: number[]
): { time: Date | null; source: SigningTimeSource | null } {
	const fromCms = readCmsSigningTime(message)
	if (fromCms) return { time: fromCms, source: "CMS_ATTRIBUTE" }
	const fromPdf = readPdfSigningTime(pdf, byteRange)
	if (fromPdf) return { time: fromPdf, source: "PDF_M" }
	return { time: null, source: null }
}

function readCmsSigningTime(
	message: forge.pkcs7.PkcsSignedData & {
		rawCapture?: { authenticatedAttributes?: unknown[] }
	}
): Date | null {
	const attributes = message.rawCapture?.authenticatedAttributes
	if (!Array.isArray(attributes)) return null

	for (const attribute of attributes as Array<{ value?: unknown }>) {
		const value = attribute.value as Array<{ value?: unknown }> | undefined
		const oid = value?.[0]?.value
		if (typeof oid !== "string") continue
		if (forge.asn1.derToOid(oid) !== forge.pki.oids.signingTime) continue

		const timeSet = value?.[1]?.value as Array<{ value?: unknown }> | undefined
		const raw = timeSet?.[0]?.value
		if (typeof raw !== "string") continue
		const parsed = parseCmsTime(raw)
		if (parsed) return parsed
	}

	return null
}

/** UTCTime (`YYMMDDHHMMSSZ`) inside 1950–2049, GeneralizedTime outside it. */
function parseCmsTime(raw: string): Date | null {
	try {
		const parsed = /^\d{14}/.test(raw)
			? forge.asn1.generalizedTimeToDate(raw)
			: forge.asn1.utcTimeToDate(raw)
		return parsed instanceof Date && !Number.isNaN(parsed.getTime()) ? parsed : null
	} catch {
		return null
	}
}

/**
 * `/M (D:YYYYMMDDHHmmSSZ)` from the signature dictionary around this ByteRange.
 *
 * `@signpdf` writes `/M` after `/Contents`, so the value sits just past the
 * gap the range skips. A dictionary that put `/M` first is covered by the
 * window before the gap.
 */
function readPdfSigningTime(pdf: Buffer, byteRange: number[]): Date | null {
	const text = pdf.toString("latin1")
	const gapStart = byteRange[0]! + byteRange[1]!
	const gapEnd = byteRange[2] ?? gapStart
	const before = text.slice(Math.max(0, gapStart - 800), gapStart)
	const after = text.slice(gapEnd, Math.min(text.length, gapEnd + 800))
	const match = /\/M\s*\(D:(\d{14})Z\)/.exec(after) ?? /\/M\s*\(D:(\d{14})Z\)/.exec(before)
	if (!match?.[1]) return null
	const raw = match[1]
	const iso = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(8, 10)}:${raw.slice(10, 12)}:${raw.slice(12, 14)}Z`
	const date = new Date(iso)
	return Number.isNaN(date.getTime()) ? null : date
}

/** genTime of an embedded signature-timestamp token, when the CMS carries one. */
function timestampGenTime(cms: Buffer): Date | null {
	try {
		const root = forge.asn1.fromDer(forge.util.createBuffer(cms.toString("binary")))
		const signedData = nodes(nodes(root)[1])[0]
		if (!signedData) return null
		const signerInfos = [...nodes(signedData)]
			.reverse()
			.find(node => node.type === forge.asn1.Type.SET)
		const signerInfo = nodes(signerInfos)[0]
		const unsigned = nodes(signerInfo).find(
			node => node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node.type === 1
		)
		if (!unsigned) return null
		for (const attribute of nodes(unsigned)) {
			const [type, values] = nodes(attribute)
			if (!type || typeof type.value !== "string") continue
			if (forge.asn1.derToOid(type.value) !== TIMESTAMP_TOKEN_OID) continue
			const token = nodes(values)[0]
			if (!token) return null
			const der = Buffer.from(forge.asn1.toDer(token).getBytes(), "binary")
			return genTimeOfTimestampToken(der)
		}
	} catch {
		return null
	}
	return null
}

function nodes(node: forge.asn1.Asn1 | undefined): forge.asn1.Asn1[] {
	return node && Array.isArray(node.value) ? (node.value as forge.asn1.Asn1[]) : []
}

/**
 * Whether an RFC 3161 signature-timestamp token is present.
 *
 * Detected by its unsigned-attribute OID (1.2.840.113549.1.9.16.2.14) rather
 * than parsed: SC3 writes it and SC9 only needs to report that the signing
 * time is evidence rather than a claim.
 */
function hasTimestampToken(der: Buffer): boolean {
	// DER encoding of the signatureTimeStampToken OID.
	const oidBytes = Buffer.from([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x09, 0x10, 0x02, 0x0e])
	return der.includes(oidBytes)
}
