import forge from "node-forge"

import { TIMESTAMP_TOKEN_OID, type TimestampAuthority } from "./timestamp.js"
import { CertificateError } from "./types.js"

/**
 * Add a signature timestamp to an already-signed PDF, raising it to B-T.
 *
 * ## What actually changes
 *
 * Only the CMS inside `/Contents`. The signature itself, its `/ByteRange`, and
 * every byte of the document stay exactly as they were — a signature timestamp
 * is an UNSIGNED attribute, which is precisely why it can be added after the
 * fact without invalidating what it timestamps.
 *
 * That also means the reserved `/Contents` space has to absorb it. The
 * placeholder reserves 16 KB against a ~3 KB signature, so a 4–6 KB token
 * fits; if it ever did not, the right answer is a bigger reservation at
 * signing time, not a silently dropped timestamp — hence the explicit check.
 *
 * ## Why the document is not re-saved
 *
 * Re-serializing would change bytes the signature covers. The hex string in
 * `/Contents` is overwritten IN PLACE, padded back to the identical length, so
 * the file's length and every offset in its cross-reference table are
 * unchanged.
 */
export async function addSignatureTimestamp(
	pdfBytes: Uint8Array,
	tsa: TimestampAuthority
): Promise<{ bytes: Uint8Array; genTime: Date | null }> {
	const pdf = Buffer.from(pdfBytes)
	const slot = findContentsSlot(pdf)

	if (!slot) {
		throw new CertificateError("MALFORMED", "This document carries no signature to timestamp.")
	}

	const signedDataDer = Buffer.from(slot.hex, "hex").subarray(
		0,
		derLength(Buffer.from(slot.hex, "hex"))
	)
	const signature = readSignatureValue(signedDataDer)

	if (!signature) {
		throw new CertificateError(
			"MALFORMED",
			"The signature's CMS could not be read, so it cannot be timestamped."
		)
	}

	// A signature timestamp covers the SIGNATURE bytes — not the document, and
	// not the signed attributes. Timestamping the wrong thing produces a token
	// that validates against nothing.
	const { digestForTimestamp } = await import("./timestamp.js")
	const token = await tsa.stamp(digestForTimestamp(signature))

	const updated = withTimestampAttribute(signedDataDer, token.der)
	const updatedHex = updated.toString("hex").toUpperCase()

	if (updatedHex.length > slot.hex.length) {
		throw new CertificateError(
			"MALFORMED",
			"The timestamped signature no longer fits the space reserved for it. " +
				"Increase the signature reservation and sign again."
		)
	}

	// Padded back to the EXACT reserved length: the file's byte offsets must not
	// move, or the ByteRange the signature covers stops describing the file.
	const padded = updatedHex.padEnd(slot.hex.length, "0")
	const out = Buffer.from(pdf)
	out.write(padded, slot.start, "latin1")

	return { bytes: new Uint8Array(out), genTime: token.genTime }
}

/** The hex payload of the last `/Contents <...>` in the file, and where it starts. */
function findContentsSlot(pdf: Buffer): { start: number; hex: string } | null {
	const text = pdf.toString("latin1")
	const pattern = /\/Contents\s*<([0-9A-Fa-f]+)>/g
	let last: RegExpExecArray | null = null
	for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
		last = match
	}
	if (!last || !last[1]) return null
	return { start: last.index + last[0].indexOf("<") + 1, hex: last[1] }
}

/** Length of the DER structure at the head of a zero-padded buffer. */
function derLength(der: Buffer): number {
	if (der.length < 2) return der.length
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

/** `SignerInfo.signature` — the bytes a signature timestamp covers. */
function readSignatureValue(signedDataDer: Buffer): Uint8Array | null {
	try {
		const asn1 = forge.asn1.fromDer(forge.util.createBuffer(signedDataDer.toString("binary")))
		const message = forge.pkcs7.messageFromAsn1(asn1) as {
			rawCapture?: { signature?: string }
		}
		const signature = message.rawCapture?.signature
		return typeof signature === "string" ? new Uint8Array(Buffer.from(signature, "binary")) : null
	} catch {
		return null
	}
}

/**
 * Re-encode a SignedData with the timestamp token added to the signer's
 * unsigned attributes.
 *
 * Walked structurally rather than rebuilt: the signed attributes and the
 * signature must survive byte-identical, so only the `[1] IMPLICIT`
 * unsignedAttrs slot is touched.
 */
function withTimestampAttribute(signedDataDer: Buffer, tokenDer: Uint8Array): Buffer {
	const root = forge.asn1.fromDer(forge.util.createBuffer(signedDataDer.toString("binary")))

	// ContentInfo { contentType, [0] { SignedData } }
	const signedData = ((root.value as forge.asn1.Asn1[])[1]?.value as forge.asn1.Asn1[])?.[0]
	if (!signedData) throw new CertificateError("MALFORMED", "Unreadable CMS structure.")

	// SignerInfos is the last SET in SignedData.
	const children = signedData.value as forge.asn1.Asn1[]
	const signerInfos = [...children].reverse().find(node => node.type === forge.asn1.Type.SET)
	const signerInfo = (signerInfos?.value as forge.asn1.Asn1[])?.[0]
	if (!signerInfo) throw new CertificateError("MALFORMED", "The CMS carries no signer.")

	const attribute = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SEQUENCE, true, [
		forge.asn1.create(
			forge.asn1.Class.UNIVERSAL,
			forge.asn1.Type.OID,
			false,
			forge.asn1.oidToDer(TIMESTAMP_TOKEN_OID).getBytes()
		),
		forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, [
			forge.asn1.fromDer(forge.util.createBuffer(Buffer.from(tokenDer).toString("binary"))),
		]),
	])

	const fields = signerInfo.value as forge.asn1.Asn1[]
	// unsignedAttrs is `[1] IMPLICIT` and, when present, is the final element.
	const existing = fields.find(
		node => node.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && node.type === 1
	)

	if (existing) {
		;(existing.value as forge.asn1.Asn1[]).push(attribute)
	} else {
		fields.push(forge.asn1.create(forge.asn1.Class.CONTEXT_SPECIFIC, 1, true, [attribute]))
	}

	return Buffer.from(forge.asn1.toDer(root).getBytes(), "binary")
}
