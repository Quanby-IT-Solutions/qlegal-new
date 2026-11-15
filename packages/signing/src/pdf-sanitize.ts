import {
	PDFArray,
	PDFDict,
	PDFDocument,
	PDFHexString,
	PDFName,
	PDFRawStream,
	PDFString,
	type PDFObject,
} from "pdf-lib"

import { resolvePlaceholder } from "./plain-placeholder.js"
import { CertificateError } from "./types.js"

/** Stable codes a client can switch on. The messages below are safe to show a user. */
export type PdfSanitizeCode = "PDF_ENCRYPTED" | "PDF_UNREADABLE" | "PDF_UNUSUAL_STRUCTURE"

export const PDF_UNUSUAL_STRUCTURE_MESSAGE =
	"This file has an unusual structure. Export it as a new PDF and re-upload it."
export const PDF_UNREADABLE_MESSAGE =
	"This file could not be read as a PDF. Export it as a new PDF and re-upload it."
export const PDF_ENCRYPTED_MESSAGE =
	"This PDF is password-protected or encrypted. Remove the protection, export it as a new PDF and re-upload it."

const MESSAGES: Record<PdfSanitizeCode, string> = {
	PDF_ENCRYPTED: PDF_ENCRYPTED_MESSAGE,
	PDF_UNREADABLE: PDF_UNREADABLE_MESSAGE,
	PDF_UNUSUAL_STRUCTURE: PDF_UNUSUAL_STRUCTURE_MESSAGE,
}

/**
 * A PDF that cannot be prepared for signing, with a message for the user.
 *
 * Extends `CertificateError` so existing `MALFORMED` handling still maps it to a 400. The parser's
 * own wording (it can quote document metadata) is kept on `cause` for a server log and is never in
 * `message`.
 */
export class PdfSanitizeError extends CertificateError {
	constructor(
		public readonly pdfCode: PdfSanitizeCode,
		options?: { cause?: unknown }
	) {
		super("MALFORMED", MESSAGES[pdfCode])
		this.name = "PdfSanitizeError"
		if (options?.cause !== undefined) this.cause = options.cause
	}
}

export type SanitizedPdf = {
	bytes: Uint8Array
	/** False when the input was returned as it came (already signed). */
	changed: boolean
}

/** A real signature dictionary has four integers in `/ByteRange`. A bare mention does not count. */
const SIGNED_BYTE_RANGE = /\/ByteRange\s*\[\s*\d+\s+\d+\s+\d+\s+\d+\s*\]/

/** True when the file already carries a signature, which a re-save would break. */
export function hasPdfSignature(pdf: Uint8Array): boolean {
	return SIGNED_BYTE_RANGE.test(Buffer.from(pdf).toString("latin1"))
}

function hasPdfHeader(pdf: Uint8Array): boolean {
	// Readers accept the header anywhere in the first 1024 bytes.
	return Buffer.from(pdf.subarray(0, 1024)).includes("%PDF-")
}

/**
 * One safe rewrite for every place the platform reads an uploaded PDF before it is signed.
 *
 * The signing placeholder (`@signpdf/placeholder-plain`) reads the file with string searches, so it
 * trips on files that other readers open fine: a cross-reference stream with no `trailer`, a wrong
 * cross-reference offset, a direct `/Info` dictionary with escaped parentheses, an object that was
 * replaced by an incremental update under a new generation number. This loads the file with pdf-lib
 * (which repairs most of those), keeps its metadata as it is, makes `/Info` an indirect object, saves
 * with a classic cross-reference table, then proves the placeholder can extend the result. Page
 * content is copied through, not redrawn.
 *
 * A file that still does not work after that repair is not refused: its pages are copied into a
 * fresh document (see {@link rebuildDocument}), which drops everything the signing flow does not
 * need and leaves a plain, single-revision file. Only a file that cannot be rebuilt either is
 * `PDF_UNUSUAL_STRUCTURE`.
 *
 * Either way the output has no page transitions, no document or page actions and no JavaScript
 * (see {@link stripUnneededKeys}): nothing in them is part of what gets sealed.
 *
 * - Already signed: returned untouched. A re-save would invalidate the signature.
 * - Encrypted, corrupt, or no pages: `PdfSanitizeError` with a user-facing message.
 *
 * Deterministic: sanitizing the output again returns the same bytes, so the upload, the preview
 * backdrop and Complete all see one document.
 */
export async function sanitizePdfForSigning(pdf: Uint8Array): Promise<SanitizedPdf> {
	if (!hasPdfHeader(pdf)) throw new PdfSanitizeError("PDF_UNREADABLE")
	if (hasPdfSignature(pdf)) return { bytes: pdf, changed: false }

	const document = await loadChecked(pdf)

	let bytes: Uint8Array | null = null
	// Two objects with one number (generation 0 and 1) cannot be written to a classic cross-reference
	// table by pdf-lib in a way the placeholder reads, so they go straight to the rebuild.
	if (!hasReusedObjectNumber(document)) {
		try {
			bytes = await finalizeForSigning(document)
		} catch {
			bytes = null
		}
	}
	if (bytes) return { bytes, changed: true }

	try {
		return { bytes: await finalizeForSigning(await rebuildDocument(pdf)), changed: true }
	} catch (cause) {
		if (cause instanceof PdfSanitizeError) throw cause
		throw new PdfSanitizeError("PDF_UNUSUAL_STRUCTURE", { cause })
	}
}

/** Loads the file and refuses an encrypted, unparseable or empty one. */
async function loadChecked(pdf: Uint8Array): Promise<PDFDocument> {
	let document: PDFDocument
	let pageCount: number
	try {
		document = await PDFDocument.load(pdf, { ignoreEncryption: true, updateMetadata: false })
		if (document.isEncrypted) throw new PdfSanitizeError("PDF_ENCRYPTED")
		// A file with no catalog loads, then throws here.
		pageCount = document.getPageCount()
	} catch (cause) {
		if (cause instanceof PdfSanitizeError) throw cause
		throw new PdfSanitizeError("PDF_UNREADABLE", { cause })
	}
	if (pageCount === 0) throw new PdfSanitizeError("PDF_UNREADABLE")
	return document
}

/** True when two live objects share a number, for example `7 0 obj` and `7 1 obj`. */
function hasReusedObjectNumber(document: PDFDocument): boolean {
	const seen = new Set<number>()
	for (const [ref] of document.context.enumerateIndirectObjects()) {
		if (seen.has(ref.objectNumber)) return true
		seen.add(ref.objectNumber)
	}
	return false
}

/**
 * Saves the document as a classic, single-revision file and proves the placeholder can extend it.
 * Throws when it cannot.
 */
async function finalizeForSigning(document: PDFDocument): Promise<Uint8Array> {
	stripUnneededKeys(document)

	// A direct /Info in the trailer is what the placeholder's string search mistakes for a
	// reference. Registering it as an object gives the trailer a plain `/Info 8 0 R`.
	const { trailerInfo } = document.context
	if (trailerInfo.Info instanceof PDFDict) {
		trailerInfo.Info = document.context.register(trailerInfo.Info)
	}

	hexEncodeAllByteRangeMentions(document)
	const bytes = await document.save({ useObjectStreams: false })
	// Page content that mentions it in clear text cannot be rewritten safely: refuse it rather
	// than let signing overwrite part of the page.
	if (Buffer.from(bytes).includes(BYTE_RANGE_TEXT)) {
		throw new Error("the file contains the text /ByteRange")
	}
	resolvePlaceholder()({
		pdfBuffer: Buffer.from(bytes),
		reason: "check",
		contactInfo: "",
		name: "check",
		location: "",
		signatureLength: 16,
	})
	return bytes
}

const INFO_TEXT_KEYS = [
	"Title",
	"Author",
	"Subject",
	"Keywords",
	"Creator",
	"Producer",
	"CreationDate",
	"ModDate",
]

/**
 * Copies every page of the file into a new document, which writes only what the pages themselves
 * reach: fonts, images and content streams come along, while earlier revisions, embedded files,
 * the outline, named destinations, form definitions and any damaged leftovers do not. The
 * document information (title, author, dates) is carried over as it was.
 */
async function rebuildDocument(pdf: Uint8Array): Promise<PDFDocument> {
	const source = await loadChecked(pdf)
	const target = await PDFDocument.create({ updateMetadata: false })
	const pages = await target.copyPages(source, source.getPageIndices())
	for (const page of pages) target.addPage(page)

	const sourceInfo = source.context.lookupMaybe(source.context.trailerInfo.Info, PDFDict)
	if (sourceInfo) {
		const info = target.context.obj({})
		for (const key of INFO_TEXT_KEYS) {
			const value = sourceInfo.lookupMaybe(PDFName.of(key), PDFString, PDFHexString)
			if (value) info.set(PDFName.of(key), value)
		}
		target.context.trailerInfo.Info = target.context.register(info)
	}
	return target
}

const PAGE_KEYS_TO_STRIP = ["Trans", "AA", "PresSteps", "Dur"]
const CATALOG_KEYS_TO_STRIP = ["OpenAction", "AA"]

/**
 * Removes what the signing flow never needs and a viewer could act on by itself: page transitions
 * and durations, document and page "additional actions", the open action, the JavaScript name
 * tree, and JavaScript actions on annotations. Pages, fonts, images and content are not touched.
 */
function stripUnneededKeys(document: PDFDocument): void {
	const { catalog } = document
	for (const key of CATALOG_KEYS_TO_STRIP) catalog.delete(PDFName.of(key))
	const names = catalog.lookupMaybe(PDFName.of("Names"), PDFDict)
	names?.delete(PDFName.of("JavaScript"))

	for (const page of document.getPages()) {
		for (const key of PAGE_KEYS_TO_STRIP) page.node.delete(PDFName.of(key))
		const annotations = page.node.Annots()
		if (!annotations) continue
		for (let index = 0; index < annotations.size(); index += 1) {
			const annotation = annotations.lookupMaybe(index, PDFDict)
			if (!annotation) continue
			annotation.delete(PDFName.of("AA"))
			const action = annotation.lookupMaybe(PDFName.of("A"), PDFDict)
			const kind = action?.lookupMaybe(PDFName.of("S"), PDFName)
			if (kind?.asString() === "/JavaScript") annotation.delete(PDFName.of("A"))
		}
	}
}

const BYTE_RANGE_TEXT = "/ByteRange"

/**
 * The placeholder finds its `/ByteRange` by searching the raw bytes, so a PDF string that merely
 * mentions it (a Creator of "Report mentions /ByteRange") is overwritten when the file is signed,
 * which silently corrupts the metadata. Writing such a string as hex keeps its exact value but
 * removes the bytes from the file.
 */
function hexEncodeByteRangeMentions(value: PDFObject): PDFObject | null {
	if (value instanceof PDFString) {
		const bytes = value.asBytes()
		return Buffer.from(bytes).includes(BYTE_RANGE_TEXT)
			? PDFHexString.of(Buffer.from(bytes).toString("hex").toUpperCase())
			: null
	}
	if (value instanceof PDFArray) {
		for (let index = 0; index < value.size(); index += 1) {
			const replacement = hexEncodeByteRangeMentions(value.get(index))
			if (replacement) value.set(index, replacement)
		}
		return null
	}
	if (value instanceof PDFDict) {
		for (const [key, entry] of value.entries()) {
			const replacement = hexEncodeByteRangeMentions(entry)
			if (replacement) value.set(key, replacement)
		}
	}
	return null
}

function hexEncodeAllByteRangeMentions(document: PDFDocument): void {
	for (const [, object] of document.context.enumerateIndirectObjects()) {
		hexEncodeByteRangeMentions(object instanceof PDFRawStream ? object.dict : object)
	}
}

/** What to write to a server log about a failed sanitize: no document text, no parser quotes. */
export function describePdfSanitizeFailure(error: unknown): string {
	if (error instanceof PdfSanitizeError) {
		const cause = error.cause instanceof Error ? error.cause : null
		const detail = cause
			? `${cause.name}: ${cause.message}`.replace(/\([^)]*\)/g, "(…)")
			: "no detail"
		return `${error.pdfCode} (${detail.slice(0, 160)})`
	}
	return error instanceof Error ? error.name : "unknown error"
}
