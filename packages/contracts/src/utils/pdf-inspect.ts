/**
 * What a file is, read from its bytes: PDF or ZIP, encrypted or not, already signed or not.
 *
 * Used on the web before an upload and on the backend when one arrives, so a PDF e-signed
 * elsewhere (Dropbox Sign, DocuSign, Adobe Acrobat Sign, …) is recognised the same way on both
 * sides. Read-only: nothing here decrypts, inflates or rewrites a file.
 */

import {
	asName,
	asNumber,
	asText,
	dictGet,
	findIndirectObjectDict,
	parseObjectDictAt,
	parsePdfDictAt,
	pdfLatin1,
	type PdfDictValue,
	type PdfValue,
} from "./pdf-object-reader.js"
import { summarizeCmsSigner, trimCmsPadding } from "./pdf-signature-cms.js"

/** The non-blocking notice shown when an uploaded PDF already carries a digital signature. */
export const PRESIGNED_PDF_NOTICE =
	"This PDF already has a digital signature. The notarized copy will carry the notarial seal; the original signed file is kept on record."

/** Shown for a `.zip` (e.g. a Dropbox Sign / DocuSign download bundle). ZIPs are never unpacked. */
export const ZIP_UPLOAD_MESSAGE =
	"This is a ZIP file, not a PDF. E-signing services such as Dropbox Sign and DocuSign often download the signed document together with its audit trail as a ZIP. Open the ZIP on your device (or download again) and upload only the signed PDF."

// ---------------------------------------------------------------------------------------------
// Type sniffing
// ---------------------------------------------------------------------------------------------

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46] // %PDF

/**
 * True when the bytes are a PDF: they start with `%PDF`, or (as every PDF reader tolerates)
 * `%PDF-` appears within the first 1024 bytes after some leading junk that is not a ZIP header.
 */
export function bytesLookLikePdf(head: Uint8Array): boolean {
	if (head.length >= 4 && PDF_MAGIC.every((b, i) => head[i] === b)) return true
	// A ZIP that stores a PDF uncompressed has `%PDF-` near its start too: it is still a ZIP.
	if (bytesLookLikeZip(head)) return false
	const window = head.subarray(0, 1024)
	for (let i = 0; i + 4 < window.length; i += 1) {
		if (
			window[i] === 0x25 &&
			window[i + 1] === 0x50 &&
			window[i + 2] === 0x44 &&
			window[i + 3] === 0x46 &&
			window[i + 4] === 0x2d
		) {
			return true
		}
	}
	return false
}

/** True for a ZIP local-file header (`PK\x03\x04`) or an empty archive (`PK\x05\x06`). */
export function bytesLookLikeZip(head: Uint8Array): boolean {
	return (
		head.length >= 4 &&
		head[0] === 0x50 &&
		head[1] === 0x4b &&
		((head[2] === 0x03 && head[3] === 0x04) || (head[2] === 0x05 && head[3] === 0x06))
	)
}

/** True when a file name or MIME type says ZIP (`.zip`, `application/zip`, …). */
export function declaresZip(
	name: string | null | undefined,
	mime: string | null | undefined
): boolean {
	const m = (mime ?? "").toLowerCase().split(";")[0]!.trim()
	if (
		m === "application/zip" ||
		m === "application/x-zip-compressed" ||
		m === "application/x-zip"
	) {
		return true
	}
	return /\.zip$/i.test(name ?? "")
}

// ---------------------------------------------------------------------------------------------
// Encryption: a parsed trailer check
// ---------------------------------------------------------------------------------------------

export type PdfEncryptionState = "encrypted" | "not_encrypted" | "unknown"

const MAX_XREF_SECTIONS = 1024

function headerOffset(text: string): number {
	const at = text.slice(0, 1024).indexOf("%PDF-")
	return at > 0 ? at : 0
}

/** The trailer dictionary of the cross-reference section at `offset`, classic or stream. */
function xrefSectionDictAt(text: string, offset: number): PdfDictValue | null {
	if (!Number.isSafeInteger(offset) || offset < 0 || offset >= text.length) return null
	let at = offset
	while (at < text.length && /\s/.test(text[at]!)) at += 1
	if (text.startsWith("xref", at)) {
		const trailer = text.indexOf("trailer", at)
		if (trailer < 0) return null
		return parsePdfDictAt(text, trailer + "trailer".length)
	}
	const dict = parseObjectDictAt(text, at)
	return dict && asName(dictGet(dict, "Type")) === "XRef" ? dict : null
}

/**
 * Every trailer reached from the last `startxref`, following `/Prev` (incremental updates) and
 * `/XRefStm` (hybrid files). `null` when that chain cannot be followed from the file's offsets.
 */
function trailerChain(text: string): PdfDictValue[] | null {
	const last = text.lastIndexOf("startxref")
	if (last < 0) return null
	const match = /^startxref\s+(\d+)/.exec(text.slice(last, last + 48))
	if (!match) return null
	const shift = headerOffset(text)
	const dicts: PdfDictValue[] = []
	const seen = new Set<number>()
	const queue: number[] = [Number(match[1])]
	while (queue.length > 0) {
		if (dicts.length >= MAX_XREF_SECTIONS) break
		const offset = queue.shift()!
		if (seen.has(offset)) continue
		seen.add(offset)
		let dict = xrefSectionDictAt(text, offset)
		// Some writers count offsets from the `%PDF-` header rather than byte 0.
		if (!dict && shift > 0) dict = xrefSectionDictAt(text, offset + shift)
		if (!dict) return null
		dicts.push(dict)
		const prev = asNumber(dictGet(dict, "Prev"))
		if (prev !== null) queue.push(prev)
		const stm = asNumber(dictGet(dict, "XRefStm"))
		if (stm !== null) queue.push(stm)
	}
	return dicts
}

/**
 * Repair path for a file whose offsets are wrong: every `trailer << >>` and every
 * cross-reference stream dictionary (`/Type /XRef`) found in the file.
 */
function scannedTrailers(text: string): PdfDictValue[] {
	const dicts: PdfDictValue[] = []
	for (const match of text.matchAll(/trailer\s*<</g)) {
		const dict = parsePdfDictAt(text, match.index + "trailer".length)
		if (dict) dicts.push(dict)
		if (dicts.length >= MAX_XREF_SECTIONS) return dicts
	}
	for (const match of text.matchAll(/\/Type\s*\/XRef\b/g)) {
		const before = text.slice(Math.max(0, match.index - 4096), match.index)
		const header = [...before.matchAll(/\d+\s+\d+\s+obj\b/g)].pop()
		if (!header) continue
		const dict = parsePdfDictAt(text, match.index - before.length + header.index + header[0].length)
		if (dict && asName(dictGet(dict, "Type")) === "XRef") dicts.push(dict)
		if (dicts.length >= MAX_XREF_SECTIONS) return dicts
	}
	return dicts
}

function declaresEncrypt(dict: PdfDictValue): boolean {
	const value = dictGet(dict, "Encrypt")
	return value !== undefined && value.kind !== "null"
}

/**
 * Whether the file is encrypted, from its trailer(s): `/Encrypt` as a key of a trailer
 * dictionary or cross-reference stream dictionary, across incremental updates. Text that merely
 * mentions `/Encrypt` (page content, metadata) does not count.
 *
 * `unknown` when no trailer or cross-reference stream can be found at all (not a readable PDF).
 */
export function pdfEncryptionState(bytes: Uint8Array): PdfEncryptionState {
	if (bytes.length === 0) return "unknown"
	const text = pdfLatin1(bytes)
	const dicts = trailerChain(text) ?? scannedTrailers(text)
	if (dicts.length === 0) return "unknown"
	return dicts.some(declaresEncrypt) ? "encrypted" : "not_encrypted"
}

/**
 * True when the PDF is encrypted (open password or owner/permissions password alike).
 * Falls back to the conservative `/Encrypt` text scan only when the trailer cannot be read.
 */
export function pdfIsEncrypted(bytes: Uint8Array): boolean {
	const state = pdfEncryptionState(bytes)
	if (state !== "unknown") return state === "encrypted"
	return pdfLatin1(bytes).includes("/Encrypt")
}

// ---------------------------------------------------------------------------------------------
// Prior signatures
// ---------------------------------------------------------------------------------------------

/** A real signature dictionary has four integers in `/ByteRange`. A bare mention does not count. */
const SIGNED_BYTE_RANGE = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g

/** True when the file already carries a digital signature, which any re-save would break. */
export function pdfHasSignature(bytes: Uint8Array): boolean {
	SIGNED_BYTE_RANGE.lastIndex = 0
	const found = SIGNED_BYTE_RANGE.test(pdfLatin1(bytes))
	SIGNED_BYTE_RANGE.lastIndex = 0
	return found
}

export type PriorSignatureProvider =
	| "Dropbox Sign"
	| "DocuSign"
	| "Adobe Acrobat Sign"
	| "PandaDoc"
	| "SignNow"
	| "Zoho Sign"
	| "Notario.PH by Qlegal"

const PROVIDER_PATTERNS: Array<[PriorSignatureProvider, RegExp]> = [
	["Dropbox Sign", /dropbox|hellosign/i],
	["DocuSign", /docusign/i],
	["Adobe Acrobat Sign", /adobe\s*(acrobat\s*)?sign|echosign|adobe document cloud|adobe sign/i],
	["PandaDoc", /pandadoc/i],
	["SignNow", /signnow/i],
	["Zoho Sign", /zoho\s*sign/i],
	["Notario.PH by Qlegal", /quanby|qlegal|notario\.?ph/i],
]

/** The e-signing service named by any of these strings (certificate names, `/Name`, Producer…). */
export function detectSignatureProvider(
	texts: Array<string | null | undefined>
): PriorSignatureProvider | null {
	for (const [provider, pattern] of PROVIDER_PATTERNS) {
		if (texts.some(text => text && pattern.test(text))) return provider
	}
	return null
}

export type PriorPdfSignature = {
	/** `Sig` for a signature, `DocTimeStamp` for a document timestamp. */
	type: "Sig" | "DocTimeStamp"
	subFilter: string | null
	/** The signer: certificate subject CN (or O), else the dictionary's `/Name`. */
	signerName: string | null
	/** The certificate issuer: CN, else O. */
	issuer: string | null
	issuerOrganization: string | null
	/** ISO 8601 (UTC): the CMS signingTime, else the dictionary's `/M`. */
	signingTime: string | null
	reason: string | null
	provider: PriorSignatureProvider | null
	/** This signature certifies the document (`/Reference` DocMDP). */
	certification: boolean
	/** DocMDP permission P (1 = no changes, 2 = form fill/sign, 3 = + annotations). */
	docMdpPermission: 1 | 2 | 3 | null
	/** Whether this signature's byte range reaches the end of the file. */
	coversWholeFile: boolean
}

export type PriorPdfSignatureSummary = {
	signatures: PriorPdfSignature[]
	/** True when any signature is a certification signature. */
	certified: boolean
	/** The DocMDP P of the certification signature, when there is one. */
	docMdpPermission: 1 | 2 | 3 | null
	/** The first provider named, signatures first, then the document's Producer / Creator. */
	provider: PriorSignatureProvider | null
}

/** `D:YYYYMMDDHHmmSSOHH'mm'` → ISO 8601 (UTC). */
export function parsePdfDate(raw: string | null): string | null {
	if (!raw) return null
	const m =
		/^(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(?:([Zz+-])(?:(\d{2})'?(\d{2})?'?)?)?/.exec(
			raw.trim()
		)
	if (!m) return null
	const [, y, mo = "01", d = "01", h = "00", mi = "00", s = "00", sign, oh = "00", om = "00"] = m
	let ms = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s))
	if (sign === "+" || sign === "-") {
		const offset = (Number(oh) * 60 + Number(om)) * 60_000
		ms += sign === "+" ? -offset : offset
	}
	const date = new Date(ms)
	return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function findDictWithKey(value: PdfValue | undefined, key: string, depth = 0): PdfDictValue | null {
	if (!value || depth > 8) return null
	if (value.kind === "dict") {
		if (value.entries.has(key)) return value
		for (const child of value.entries.values()) {
			const found = findDictWithKey(child, key, depth + 1)
			if (found) return found
		}
	}
	if (value.kind === "array") {
		for (const child of value.items) {
			const found = findDictWithKey(child, key, depth + 1)
			if (found) return found
		}
	}
	return null
}

function resolve(text: string, value: PdfValue | undefined): PdfValue | undefined {
	if (value?.kind === "ref") return findIndirectObjectDict(text, value.num, value.gen) ?? undefined
	return value
}

function docMdpOf(text: string, sig: PdfDictValue): 1 | 2 | 3 | null {
	const reference = resolve(text, dictGet(sig, "Reference"))
	if (reference?.kind !== "array") return null
	for (const item of reference.items) {
		const ref = resolve(text, item)
		if (ref?.kind !== "dict" || asName(dictGet(ref, "TransformMethod")) !== "DocMDP") continue
		const params = resolve(text, dictGet(ref, "TransformParams"))
		const p = params?.kind === "dict" ? asNumber(dictGet(params, "P")) : null
		return p === 1 || p === 3 ? p : 2 // P defaults to 2
	}
	return null
}

/** The object number the catalog's `/Perms /DocMDP` points at (the certifying signature). */
function certifyingSignatureObject(text: string): number | null {
	const match = /\/Perms\s*<<[^>]*?\/DocMDP\s+(\d+)\s+\d+\s+R/.exec(text)
	return match ? Number(match[1]) : null
}

function documentProducerTexts(text: string): string[] {
	const out: string[] = []
	for (const match of text.matchAll(/\/(Producer|Creator)\s*\(([^)]{0,200})\)/g))
		out.push(match[2]!)
	return out
}

/**
 * Every prior signature in the file, with who signed it and when where that can be read, and
 * whether the document is certified (DocMDP). Signatures are listed oldest first.
 */
export function inspectPriorPdfSignatures(bytes: Uint8Array): PriorPdfSignatureSummary {
	const text = pdfLatin1(bytes)
	const signatures: PriorPdfSignature[] = []
	const seen = new Set<string>()
	const certifyingObject = certifyingSignatureObject(text)

	for (const match of text.matchAll(SIGNED_BYTE_RANGE)) {
		const range = match.slice(1, 5).map(Number) as [number, number, number, number]
		const key = range.join(" ")
		if (seen.has(key)) continue
		seen.add(key)

		// The enclosing indirect object: the nearest `N G obj` before the `/ByteRange`.
		const before = text.slice(Math.max(0, match.index - 200_000), match.index)
		const headers = [...before.matchAll(/(\d+)\s+(\d+)\s+obj\b/g)]
		const header = headers[headers.length - 1]
		let sig: PdfDictValue | null = null
		let objectNumber: number | null = null
		if (header) {
			const at = match.index - before.length + header.index + header[0].length
			const objDict = parsePdfDictAt(text, at)
			sig = objDict ? findDictWithKey(objDict, "ByteRange") : null
			objectNumber = Number(header[1])
		}

		const type = asName(dictGet(sig, "Type")) === "DocTimeStamp" ? "DocTimeStamp" : "Sig"
		const subFilter = asName(dictGet(sig, "SubFilter"))
		const contents = dictGet(sig, "Contents")
		const cms =
			contents?.kind === "string" && contents.bytes.length > 0
				? summarizeCmsSigner(trimCmsPadding(contents.bytes))
				: null
		const dictName = asText(dictGet(sig, "Name"))
		const reason = asText(dictGet(sig, "Reason"))
		const propBuild = resolve(text, dictGet(sig, "Prop_Build"))
		const app = propBuild?.kind === "dict" ? resolve(text, dictGet(propBuild, "App")) : undefined
		const appName = app?.kind === "dict" ? asName(dictGet(app, "Name")) : null

		let docMdpPermission = sig ? docMdpOf(text, sig) : null
		if (
			docMdpPermission === null &&
			certifyingObject !== null &&
			certifyingObject === objectNumber
		) {
			docMdpPermission = 2
		}
		const signerName = cms?.subject.commonName ?? cms?.subject.organization ?? dictName ?? null
		signatures.push({
			type,
			subFilter,
			signerName,
			issuer: cms?.issuer.commonName ?? cms?.issuer.organization ?? null,
			issuerOrganization: cms?.issuer.organization ?? null,
			signingTime: cms?.signingTime ?? parsePdfDate(asText(dictGet(sig, "M"))),
			reason,
			provider: detectSignatureProvider([
				cms?.subject.organization,
				cms?.subject.organizationalUnit,
				cms?.subject.commonName,
				cms?.issuer.organization,
				cms?.issuer.commonName,
				dictName,
				reason,
				appName,
			]),
			certification: docMdpPermission !== null,
			docMdpPermission,
			coversWholeFile: range[2] + range[3] === bytes.length,
		})
	}

	const certifying = signatures.find(s => s.certification)
	const provider =
		signatures.find(s => s.provider)?.provider ??
		(signatures.length > 0 ? detectSignatureProvider(documentProducerTexts(text)) : null)
	return {
		signatures,
		certified: certifying !== undefined,
		docMdpPermission: certifying?.docMdpPermission ?? null,
		provider,
	}
}
