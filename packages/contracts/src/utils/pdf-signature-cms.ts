/**
 * Reads who signed a PDF signature's CMS (`/Contents`) without verifying it: the signer
 * certificate's subject and issuer, and the signed `signingTime` attribute when present.
 *
 * This is a record of what the file claims, for evidence. It is not a validation: nothing here
 * checks the signature value, the certificate chain or revocation.
 */

type Der = {
	tag: number
	constructed: boolean
	/** Offset of the tag byte. */
	start: number
	/** Offset of the first content byte. */
	contentStart: number
	/** Offset just past the last content byte (before the end-of-contents octets, if any). */
	contentEnd: number
	/** Offset just past this element. */
	end: number
	children: Der[]
}

const MAX_DEPTH = 40
const MAX_NODES = 50_000

class DerError extends Error {}

function parseDer(
	bytes: Uint8Array,
	start: number,
	limit: number,
	depth: number,
	budget: { nodes: number }
): Der {
	if (depth > MAX_DEPTH) throw new DerError("too deep")
	budget.nodes += 1
	if (budget.nodes > MAX_NODES) throw new DerError("too many nodes")
	let pos = start
	if (pos >= limit) throw new DerError("truncated")
	const first = bytes[pos++]!
	const tag = first
	if ((first & 0x1f) === 0x1f) {
		// high tag number: keep the first byte as the tag class marker, skip the number
		while (pos < limit && (bytes[pos]! & 0x80) !== 0) pos += 1
		pos += 1
	}
	const constructed = (first & 0x20) !== 0
	if (pos >= limit) throw new DerError("truncated length")
	const lenByte = bytes[pos++]!
	let length = -1
	if (lenByte < 0x80) {
		length = lenByte
	} else if (lenByte > 0x80) {
		const count = lenByte & 0x7f
		if (count > 4) throw new DerError("length too long")
		length = 0
		for (let i = 0; i < count; i += 1) {
			if (pos >= limit) throw new DerError("truncated length")
			length = length * 256 + bytes[pos++]!
		}
	}
	const contentStart = pos
	const children: Der[] = []
	if (length >= 0) {
		const contentEnd = contentStart + length
		if (contentEnd > limit) throw new DerError("content past end")
		if (constructed) {
			let at = contentStart
			while (at < contentEnd) {
				const child = parseDer(bytes, at, contentEnd, depth + 1, budget)
				children.push(child)
				at = child.end
			}
		}
		return { tag, constructed, start, contentStart, contentEnd, end: contentEnd, children }
	}
	// BER indefinite length: children until the end-of-contents octets 00 00.
	if (!constructed) throw new DerError("indefinite primitive")
	let at = contentStart
	for (;;) {
		if (at + 1 >= limit) throw new DerError("unterminated indefinite length")
		if (bytes[at] === 0 && bytes[at + 1] === 0) break
		const child = parseDer(bytes, at, limit, depth + 1, budget)
		children.push(child)
		at = child.end
	}
	return { tag, constructed, start, contentStart, contentEnd: at, end: at + 2, children }
}

function oidText(bytes: Uint8Array, node: Der): string {
	const parts: number[] = []
	let value = 0
	for (let i = node.contentStart; i < node.contentEnd; i += 1) {
		const b = bytes[i]!
		value = value * 128 + (b & 0x7f)
		if ((b & 0x80) === 0) {
			if (parts.length === 0) {
				const firstArc = value < 40 ? 0 : value < 80 ? 1 : 2
				parts.push(firstArc, value - firstArc * 40)
			} else {
				parts.push(value)
			}
			value = 0
		}
	}
	return parts.join(".")
}

/** Content bytes of a primitive, or the concatenated primitives inside a constructed string. */
function contentBytes(bytes: Uint8Array, node: Der): Uint8Array {
	if (!node.constructed) return bytes.subarray(node.contentStart, node.contentEnd)
	const parts = node.children.map(child => contentBytes(bytes, child))
	const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
	let at = 0
	for (const part of parts) {
		out.set(part, at)
		at += part.length
	}
	return out
}

function latin1(bytes: Uint8Array): string {
	let out = ""
	for (const b of bytes) out += String.fromCharCode(b)
	return out
}

function stringValue(bytes: Uint8Array, node: Der): string | null {
	const raw = contentBytes(bytes, node)
	switch (node.tag & 0x1f) {
		case 0x0c: // UTF8String
			return new TextDecoder("utf-8").decode(raw)
		case 0x1e: {
			// BMPString (UTF-16BE)
			let out = ""
			for (let i = 0; i + 1 < raw.length; i += 2)
				out += String.fromCharCode((raw[i]! << 8) | raw[i + 1]!)
			return out
		}
		case 0x13: // PrintableString
		case 0x14: // T61String
		case 0x16: // IA5String
		case 0x1a: // VisibleString
			return latin1(raw)
		default:
			return null
	}
}

function timeValue(bytes: Uint8Array, node: Der): string | null {
	const text = latin1(contentBytes(bytes, node))
	let match: RegExpExecArray | null
	if (node.tag === 0x17) {
		match = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(text)
		if (!match) return null
		const yy = Number(match[1])
		const year = yy >= 50 ? 1900 + yy : 2000 + yy
		return isoUtc(year, match[2]!, match[3]!, match[4]!, match[5]!, match[6] ?? "00")
	}
	if (node.tag === 0x18) {
		match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:[.,]\d+)?Z$/.exec(text)
		if (!match) return null
		return isoUtc(Number(match[1]), match[2]!, match[3]!, match[4]!, match[5]!, match[6] ?? "00")
	}
	return null
}

function isoUtc(
	year: number,
	mo: string,
	d: string,
	h: string,
	mi: string,
	s: string
): string | null {
	const date = new Date(Date.UTC(year, Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)))
	return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const OID = {
	signedData: "1.2.840.113549.1.7.2",
	commonName: "2.5.4.3",
	organization: "2.5.4.10",
	organizationalUnit: "2.5.4.11",
	country: "2.5.4.6",
	email: "1.2.840.113549.1.9.1",
	signingTime: "1.2.840.113549.1.9.5",
	subjectKeyIdentifier: "2.5.29.14",
} as const

export type CmsName = {
	commonName: string | null
	organization: string | null
	organizationalUnit: string | null
	country: string | null
}

export type CmsSignerSummary = {
	subject: CmsName
	issuer: CmsName
	/** The signed `signingTime` attribute (ISO 8601, UTC), when the signer included one. */
	signingTime: string | null
	/** Certificate serial number, hex. */
	serialNumberHex: string | null
}

function readName(bytes: Uint8Array, node: Der): CmsName {
	const name: CmsName = {
		commonName: null,
		organization: null,
		organizationalUnit: null,
		country: null,
	}
	for (const rdn of node.children) {
		for (const attr of rdn.children) {
			const [type, value] = attr.children
			if (!type || !value || type.tag !== 0x06) continue
			const text = stringValue(bytes, value)
			if (text === null) continue
			switch (oidText(bytes, type)) {
				case OID.commonName:
					name.commonName ??= text
					break
				case OID.organization:
					name.organization ??= text
					break
				case OID.organizationalUnit:
					name.organizationalUnit ??= text
					break
				case OID.country:
					name.country ??= text
					break
			}
		}
	}
	return name
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false
	return true
}

function hex(bytes: Uint8Array): string {
	let out = ""
	for (const b of bytes) out += b.toString(16).padStart(2, "0")
	return out
}

type CertInfo = {
	issuerDer: Uint8Array
	serial: Uint8Array
	subjectKeyId: Uint8Array | null
	subject: CmsName
	issuer: CmsName
}

function readCertificate(bytes: Uint8Array, cert: Der): CertInfo | null {
	const tbs = cert.children[0]
	if (!tbs || tbs.tag !== 0x30) return null
	let i = 0
	if (tbs.children[0]?.tag === 0xa0) i = 1 // [0] version
	const serial = tbs.children[i]
	const issuer = tbs.children[i + 2]
	const subject = tbs.children[i + 4]
	if (!serial || !issuer || !subject) return null
	let subjectKeyId: Uint8Array | null = null
	const extensions = tbs.children.find(child => child.tag === 0xa3)
	for (const ext of extensions?.children[0]?.children ?? []) {
		const [id, ...rest] = ext.children
		if (!id || oidText(bytes, id) !== OID.subjectKeyIdentifier) continue
		const octets = rest[rest.length - 1]
		if (!octets) continue
		try {
			const inner = parseDer(bytes, octets.contentStart, octets.contentEnd, 0, { nodes: 0 })
			subjectKeyId = contentBytes(bytes, inner)
		} catch {
			subjectKeyId = null
		}
	}
	return {
		issuerDer: bytes.subarray(issuer.start, issuer.end),
		serial: bytes.subarray(serial.contentStart, serial.contentEnd),
		subjectKeyId,
		subject: readName(bytes, subject),
		issuer: readName(bytes, issuer),
	}
}

/**
 * The first signer of a CMS SignedData (PKCS #7) blob. `null` when the blob is not a
 * SignedData or cannot be read. Never throws.
 */
export function summarizeCmsSigner(cms: Uint8Array): CmsSignerSummary | null {
	try {
		const root = parseDer(cms, 0, cms.length, 0, { nodes: 0 })
		const [contentType, explicit] = root.children
		if (!contentType || oidText(cms, contentType) !== OID.signedData || !explicit) return null
		const signedData = explicit.children[0]
		if (!signedData) return null
		const certificates: CertInfo[] = []
		let signerInfos: Der | undefined
		for (const child of signedData.children) {
			if (child.tag === 0xa0) {
				for (const cert of child.children) {
					const info = cert.tag === 0x30 ? readCertificate(cms, cert) : null
					if (info) certificates.push(info)
				}
			}
			if (child.tag === 0x31) signerInfos = child // the last SET is signerInfos
		}
		const signerInfo = signerInfos?.children[0]
		if (!signerInfo) return null
		const sid = signerInfo.children[1]
		let cert: CertInfo | undefined
		if (sid?.tag === 0x30) {
			const [issuer, serial] = sid.children
			if (issuer && serial) {
				const issuerDer = cms.subarray(issuer.start, issuer.end)
				const serialBytes = cms.subarray(serial.contentStart, serial.contentEnd)
				cert = certificates.find(
					c => equalBytes(c.issuerDer, issuerDer) && equalBytes(c.serial, serialBytes)
				)
			}
		} else if (sid?.tag === 0x80 || sid?.tag === 0xa0) {
			const keyId = contentBytes(cms, sid)
			cert = certificates.find(c => c.subjectKeyId !== null && equalBytes(c.subjectKeyId, keyId))
		}
		cert ??= certificates[0]

		let signingTime: string | null = null
		const signedAttrs = signerInfo.children.find(child => child.tag === 0xa0)
		for (const attr of signedAttrs?.children ?? []) {
			const [type, values] = attr.children
			if (!type || oidText(cms, type) !== OID.signingTime) continue
			const value = values?.children[0]
			if (value) signingTime = timeValue(cms, value)
		}

		const empty: CmsName = {
			commonName: null,
			organization: null,
			organizationalUnit: null,
			country: null,
		}
		return {
			subject: cert?.subject ?? empty,
			issuer: cert?.issuer ?? empty,
			signingTime,
			serialNumberHex: cert ? hex(cert.serial) : null,
		}
	} catch {
		return null
	}
}

/** The DER length of the CMS at the start of a zero-padded `/Contents` value. */
export function trimCmsPadding(contents: Uint8Array): Uint8Array {
	try {
		const root = parseDer(contents, 0, contents.length, 0, { nodes: 0 })
		return contents.subarray(0, root.end)
	} catch {
		return contents
	}
}
