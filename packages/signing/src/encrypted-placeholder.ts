import { PDFObject, removeTrailingNewLine } from "@signpdf/utils"

import {
	aes256StringEncryptor,
	deriveAes256FileKey,
	PdfEncryptionError,
} from "./pdf-standard-security.js"

/**
 * Signature placeholder for a PDF that is already encrypted (qpdf, AES-256 V5/R6).
 *
 * Same true incremental update as `@signpdf/placeholder-plain` (append the signature
 * dictionary, widget, AcroForm and page, then a new cross-reference section with `/Prev`),
 * with what an encrypted file needs on top:
 *
 * - every new string (`/T`, `/Reason`, `/Name`, `/Location`, `/ContactInfo`, `/M`) is
 *   encrypted with the file key derived from the open password;
 * - `/Contents` stays a plain hex string (ISO 32000-2 7.6.2: a signature dictionary's
 *   `/Contents` is never encrypted), so `@signpdf/signpdf` fills it as usual;
 * - the new trailer carries `/Encrypt` and `/ID`. Without them every reader treats the
 *   newest revision as unencrypted and the file stops asking for a password;
 * - bytes are handled as latin1 so the binary ciphertext survives;
 * - `/Size` is one plus the highest object number (the stock placeholder overstates it
 *   on a second signature).
 *
 * Requires a classic cross-reference table, so qpdf must write the file with
 * `--object-streams=disable`.
 */

const BYTE_RANGE_PLACEHOLDER = "**********"
/** Signatures exist + append only. */
const SIG_FLAGS = 3
/** Annotation flag: print. */
const ANNOTATION_PRINT = 4

export type EncryptedPlaceholderOptions = {
	pdfBuffer: Buffer
	/** The open (user) password the file was encrypted with. */
	password: string
	reason?: string
	contactInfo?: string
	name?: string
	location?: string
	signingTime?: Date
	signatureLength?: number
	subFilter?: string
}

type XrefEntry = { offset: number; generation: number; inUse: boolean }

type PdfIndex = {
	entries: Map<number, XrefEntry>
	/** Byte offset of the newest cross-reference section (what `startxref` points at). */
	lastXrefOffset: number
	/** The newest trailer dictionary text. */
	trailer: string
}

const latin1 = (text: string): Buffer => Buffer.from(text, "latin1")

/** True when the newest trailer declares `/Encrypt`. */
export function pdfDeclaresEncryption(pdf: Uint8Array): boolean {
	try {
		return /\/Encrypt\s+\d+\s+\d+\s+R/.test(readPdfIndex(Buffer.from(pdf)).trailer)
	} catch {
		return Buffer.from(pdf).includes("/Encrypt")
	}
}

function lastStartXref(pdf: Buffer): number {
	const position = pdf.lastIndexOf("startxref")
	if (position < 0) throw new PdfEncryptionError("The PDF has no startxref.")
	const match = /startxref\s+(\d+)/.exec(pdf.subarray(position, position + 40).toString("latin1"))
	if (!match?.[1]) throw new PdfEncryptionError("The PDF startxref could not be read.")
	return parseInt(match[1], 10)
}

/** One classic cross-reference section and its trailer, starting at `offset`. */
function readXrefSection(
	pdf: Buffer,
	offset: number
): { entries: Map<number, XrefEntry>; trailer: string } {
	const tail = pdf.subarray(offset).toString("latin1")
	const start = tail.search(/\S/)
	if (start < 0 || !tail.startsWith("xref", start)) {
		throw new PdfEncryptionError(
			"The PDF uses a cross-reference stream; it must be written with --object-streams=disable."
		)
	}
	const trailerAt = tail.indexOf("trailer", start)
	if (trailerAt < 0) throw new PdfEncryptionError("The PDF trailer could not be found.")
	const tokens = tail.slice(start + 4, trailerAt).trim().split(/\s+/).filter(Boolean)
	const entries = new Map<number, XrefEntry>()
	let index = 0
	while (index + 1 < tokens.length) {
		const first = parseInt(tokens[index] as string, 10)
		const count = parseInt(tokens[index + 1] as string, 10)
		index += 2
		for (let row = 0; row < count; row += 1, index += 3) {
			const entryOffset = parseInt(tokens[index] as string, 10)
			const generation = parseInt(tokens[index + 1] as string, 10)
			entries.set(first + row, { offset: entryOffset, generation, inUse: tokens[index + 2] === "n" })
		}
	}
	const end = tail.indexOf("startxref", trailerAt)
	return { entries, trailer: tail.slice(trailerAt, end < 0 ? undefined : end) }
}

function readPdfIndex(pdf: Buffer): PdfIndex {
	const lastXrefOffset = lastStartXref(pdf)
	const entries = new Map<number, XrefEntry>()
	let trailer: string | null = null
	const seen = new Set<number>()
	let offset: number | null = lastXrefOffset
	while (offset !== null && !seen.has(offset)) {
		seen.add(offset)
		const section = readXrefSection(pdf, offset)
		trailer ??= section.trailer
		for (const [number, entry] of section.entries) {
			if (!entries.has(number)) entries.set(number, entry)
		}
		const prev = /\/Prev\s+(\d+)/.exec(section.trailer)
		offset = prev?.[1] ? parseInt(prev[1], 10) : null
	}
	return { entries, lastXrefOffset, trailer: trailer ?? "" }
}

function refParts(ref: string): { number: number; generation: number } {
	const match = /^(\d+)\s+(\d+)\s+R$/.exec(ref.trim())
	if (!match?.[1] || !match[2]) throw new PdfEncryptionError(`Not a reference: ${ref}`)
	return { number: parseInt(match[1], 10), generation: parseInt(match[2], 10) }
}

/** The text between the outer `<<` and `>>` of a dictionary object. */
function objectDictionary(pdf: Buffer, index: PdfIndex, ref: string): string {
	const { number, generation } = refParts(ref)
	const entry = index.entries.get(number)
	if (!entry?.inUse) {
		throw new PdfEncryptionError(`Object ${number} is not in the cross-reference table.`)
	}
	if (entry.generation !== generation || generation !== 0) {
		throw new PdfEncryptionError(`Object ${number} has generation ${generation}; expected 0.`)
	}
	const slice = pdf.subarray(entry.offset)
	const text = slice.subarray(0, slice.indexOf("endobj")).toString("latin1")
	if (!new RegExp(`^\\s*${number}\\s+0\\s+obj`).test(text)) {
		throw new PdfEncryptionError(`Object ${number} is not at its cross-reference offset.`)
	}
	const open = text.indexOf("<<")
	const close = text.lastIndexOf(">>")
	if (open < 0 || close < open) throw new PdfEncryptionError(`Object ${number} is not a dictionary.`)
	return text.slice(open + 2, close)
}

function refValue(dictionary: string, key: string): string | undefined {
	const match = new RegExp(`/${key}\\s+(\\d+\\s+\\d+\\s+R)`).exec(dictionary)
	return match?.[1]
}

/** The page the widget is attached to: the first leaf under the root `/Pages`. */
function firstPageRef(pdf: Buffer, index: PdfIndex, root: string): string {
	let ref = refValue(root, "Pages")
	for (let depth = 0; ref && depth < 32; depth += 1) {
		const node = objectDictionary(pdf, index, ref)
		if (!/\/Type\s*\/Pages\b/.test(node)) return ref
		const kids = /\/Kids\s*\[\s*(\d+\s+\d+\s+R)/.exec(node)
		ref = kids?.[1]
	}
	throw new PdfEncryptionError("The PDF page tree could not be read.")
}

/**
 * Adds an encrypted-file signature placeholder. The result goes to `@signpdf/signpdf`
 * `sign()` exactly like the stock placeholder's output.
 */
export function addEncryptedSignaturePlaceholder(options: EncryptedPlaceholderOptions): Buffer {
	let pdf: Buffer = removeTrailingNewLine(options.pdfBuffer)
	const index = readPdfIndex(pdf)
	const rootRef = refValue(index.trailer, "Root")
	const infoRef = refValue(index.trailer, "Info")
	const encryptRef = refValue(index.trailer, "Encrypt")
	const id = /\/ID\s*(\[\s*<[0-9A-Fa-f]*>\s*<[0-9A-Fa-f]*>\s*\])/.exec(index.trailer)?.[1]
	if (!rootRef) throw new PdfEncryptionError("The PDF trailer has no /Root.")
	if (!encryptRef || !id) {
		throw new PdfEncryptionError("The PDF is not encrypted (no /Encrypt or /ID in its trailer).")
	}
	const encrypt = aes256StringEncryptor(
		deriveAes256FileKey(objectDictionary(pdf, index, encryptRef), options.password)
	)
	const string = (value: string): string =>
		PDFObject.convert(new String(value), encrypt) as string
	const date = (value: Date): string => PDFObject.convert(value, encrypt) as string

	const root = objectDictionary(pdf, index, rootRef)
	const pageRef = firstPageRef(pdf, index, root)
	const page = objectDictionary(pdf, index, pageRef)
	if (/\/AcroForm\s*<</.test(root)) {
		throw new PdfEncryptionError("An inline /AcroForm dictionary is not supported.")
	}
	const acroFormRef = refValue(root, "AcroForm")
	const acroForm = acroFormRef ? objectDictionary(pdf, index, acroFormRef) : null
	const existingFields = acroForm
		? (/\/Fields\s*\[([^\]]*)\]/.exec(acroForm)?.[1]?.match(/\d+\s+\d+\s+R/g)?.length ?? 0)
		: 0

	let highest = Math.max(0, ...index.entries.keys())
	const added = new Map<number, number>()
	const append = (number: number, body: string): void => {
		added.set(number, pdf.length + 1)
		pdf = Buffer.concat([pdf, latin1(`\n${number} 0 obj\n${body}\nendobj\n`)])
	}
	const next = (): number => {
		highest += 1
		return highest
	}

	const signatureNumber = next()
	const signatureLength = options.signatureLength ?? 8192
	append(
		signatureNumber,
		[
			"<<",
			"/Type /Sig",
			"/Filter /Adobe.PPKLite",
			`/SubFilter /${options.subFilter ?? "ETSI.CAdES.detached"}`,
			`/ByteRange [0 /${BYTE_RANGE_PLACEHOLDER} /${BYTE_RANGE_PLACEHOLDER} /${BYTE_RANGE_PLACEHOLDER}]`,
			`/Contents <${"00".repeat(signatureLength)}>`,
			`/Reason ${string(options.reason ?? "")}`,
			`/M ${date(options.signingTime ?? new Date())}`,
			`/ContactInfo ${string(options.contactInfo ?? "")}`,
			`/Name ${string(options.name ?? "")}`,
			`/Location ${string(options.location ?? "")}`,
			"/Prop_Build <<\n/Filter <<\n/Name /Adobe.PPKLite\n>>\n>>",
			">>",
		].join("\n")
	)

	const widgetNumber = next()
	append(
		widgetNumber,
		[
			"<<",
			"/Type /Annot",
			"/Subtype /Widget",
			"/FT /Sig",
			"/Rect [0 0 0 0]",
			`/V ${signatureNumber} 0 R`,
			`/T ${string(`Signature${existingFields + 1}`)}`,
			`/F ${ANNOTATION_PRINT}`,
			`/P ${pageRef}`,
			">>",
		].join("\n")
	)
	const widgetRef = `${widgetNumber} 0 R`

	if (acroFormRef && acroForm !== null) {
		let body = /\/Fields\s*\[/.test(acroForm)
			? acroForm.replace(/(\/Fields\s*\[[^\]]*)\]/, `$1 ${widgetRef}]`)
			: `${acroForm}\n/Fields [${widgetRef}]`
		body = /\/SigFlags\s+\d+/.test(body)
			? body.replace(/\/SigFlags\s+\d+/, `/SigFlags ${SIG_FLAGS}`)
			: `${body}\n/SigFlags ${SIG_FLAGS}`
		append(refParts(acroFormRef).number, `<<${body}\n>>`)
	} else {
		const formNumber = next()
		append(
			formNumber,
			`<<\n/Type /AcroForm\n/SigFlags ${SIG_FLAGS}\n/Fields [${widgetRef}]\n>>`
		)
		append(refParts(rootRef).number, `<<${root}\n/AcroForm ${formNumber} 0 R\n>>`)
	}

	const annotated = /\/Annots\s*\[/.test(page)
		? page.replace(/(\/Annots\s*\[[^\]]*)\]/, `$1 ${widgetRef}]`)
		: /\/Annots\s+\d+\s+\d+\s+R/.test(page)
			? null
			: `${page}\n/Annots [${widgetRef}]`
	if (annotated === null) {
		throw new PdfEncryptionError("An indirect /Annots array on the signed page is not supported.")
	}
	append(refParts(pageRef).number, `<<${annotated}\n>>`)

	const rows = [...added.entries()]
		.sort((left, right) => left[0] - right[0])
		.map(([number, offset]) => `${number} 1\n${String(offset).padStart(10, "0")} 00000 n \n`)
		.join("")
	const startxref = pdf.length + 1
	pdf = Buffer.concat([
		pdf,
		latin1(
			[
				"",
				"xref",
				"0 1",
				"0000000000 65535 f ",
				`${rows}trailer`,
				"<<",
				`/Size ${highest + 1}`,
				`/Root ${rootRef}`,
				...(infoRef ? [`/Info ${infoRef}`] : []),
				`/Encrypt ${encryptRef}`,
				`/ID ${id}`,
				`/Prev ${index.lastXrefOffset}`,
				">>",
				"startxref",
				String(startxref),
				"%%EOF",
			].join("\n")
		),
	])
	return pdf
}

/**
 * Corrects `/Size` in the newest trailer to one plus the highest object number.
 *
 * `@signpdf/placeholder-plain` bumps its object counter even when it rewrites an existing
 * object (the AcroForm on a second signature), so a countersigned file declares one object
 * more than it has and `qpdf --check` warns. Only the trailer after the last object is
 * touched, before the signature is computed, so no offset or byte range moves. Any doubt
 * returns the input unchanged.
 */
export function correctNewestTrailerSize(pdf: Buffer): Buffer {
	try {
		const index = readPdfIndex(pdf)
		const declared = /\/Size\s+(\d+)/.exec(index.trailer)
		if (!declared?.[1] || !index.entries.size) return pdf
		const expected = Math.max(...index.entries.keys()) + 1
		// Only the known overstatement is corrected; a smaller declared size is left alone.
		if (parseInt(declared[1], 10) <= expected) return pdf
		const xrefAt = index.lastXrefOffset
		const trailerAt = pdf.indexOf("trailer", xrefAt)
		const sizeAt = trailerAt < 0 ? -1 : pdf.indexOf("/Size", trailerAt)
		if (sizeAt < 0) return pdf
		const head = pdf.subarray(0, sizeAt)
		const rest = pdf.subarray(sizeAt).toString("latin1").replace(/^\/Size\s+\d+/, `/Size ${expected}`)
		return Buffer.concat([head, latin1(rest)])
	} catch {
		return pdf
	}
}
