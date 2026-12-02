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
import { flattenPriorSignatures } from "./prior-signatures.js"
import { CertificateError } from "./types.js"

/** Stable codes a client can switch on. The messages below are safe to show a user. */
export type PdfSanitizeCode =
	| "PDF_ENCRYPTED"
	| "PDF_UNREADABLE"
	| "PDF_UNUSUAL_STRUCTURE"
	| "PDF_TOO_LARGE"
	| "PDF_TOO_MANY_PAGES"
	| "PDF_TOO_SLOW"

/** Caps on the file a signing step will prepare. A file over a cap is refused with a friendly code. */
export type PdfLimits = {
	/** Largest file, in bytes, that is prepared for signing. */
	maxBytes?: number
	/** Most pages a file may have. Checked before any rewrite, and again before the rebuild. */
	maxPages?: number
	/**
	 * Longest the whole repair may run, in ms, rebuild included. The clock is checked between the
	 * parse, the re-save and each stage of the rebuild; running past it is `PDF_TOO_SLOW`.
	 */
	maxMs?: number
}

/**
 * What to do with a PDF that already carries digital signatures.
 *
 * - `keep` (default): return it untouched. Right for a file this platform signed and is now
 *   countersigning or sealing (the ENP signature, then the platform seal): a re-save would break
 *   the earlier signature.
 * - `flatten`: the file was signed ELSEWHERE (Dropbox Sign, DocuSign, Adobe Acrobat Sign) and this
 *   is the working copy it is sealed from. The untouched upload is kept as evidence
 *   (`<key>.signed-original`); the working copy is rewritten like any other PDF, with each prior
 *   signature flattened (see `flattenPriorSignatures`), so the signing placeholder never has to
 *   extend a cross-reference stream or a foreign signature form.
 */
export type PriorSignatureHandling = "keep" | "flatten"

export type SanitizeOptions = PdfLimits & { priorSignatures?: PriorSignatureHandling }

export const PDF_UNUSUAL_STRUCTURE_MESSAGE =
	"This file has an unusual structure. Export it as a new PDF and re-upload it."
export const PDF_UNREADABLE_MESSAGE =
	"This file could not be read as a PDF. Export it as a new PDF and re-upload it."
export const PDF_ENCRYPTED_MESSAGE =
	"This PDF is password-protected or encrypted. Remove the protection, export it as a new PDF and re-upload it."

export const PDF_TOO_SLOW_MESSAGE =
	"This file took too long to prepare for signing. Export it as a new, smaller PDF and re-upload it."

/** The size in whole megabytes, rounded up so the message never understates the cap. */
function megabytes(bytes: number): number {
	return Math.max(1, Math.ceil(bytes / (1024 * 1024)))
}

export function pdfTooLargeMessage(maxBytes: number): string {
	return `This file is larger than the ${megabytes(maxBytes)} MB limit for signing. Compress it, or split it into smaller files, and re-upload.`
}

export function pdfTooManyPagesMessage(maxPages: number): string {
	return `This file has more than ${maxPages} pages, which is the limit for signing. Split it into smaller files and re-upload.`
}

const MESSAGES: Record<PdfSanitizeCode, string> = {
	PDF_ENCRYPTED: PDF_ENCRYPTED_MESSAGE,
	PDF_UNREADABLE: PDF_UNREADABLE_MESSAGE,
	PDF_UNUSUAL_STRUCTURE: PDF_UNUSUAL_STRUCTURE_MESSAGE,
	PDF_TOO_LARGE: pdfTooLargeMessage(50 * 1024 * 1024),
	PDF_TOO_MANY_PAGES: pdfTooManyPagesMessage(500),
	PDF_TOO_SLOW: PDF_TOO_SLOW_MESSAGE,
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
		options?: { cause?: unknown; message?: string }
	) {
		super("MALFORMED", options?.message ?? MESSAGES[pdfCode])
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
 * - Already signed: returned untouched (a re-save would invalidate the signature), unless
 *   `priorSignatures: "flatten"` asks for the working copy of a file signed elsewhere, which is
 *   rewritten with its prior signatures flattened (see {@link PriorSignatureHandling}).
 * - Encrypted (signed or not), corrupt, or no pages: `PdfSanitizeError` with a user-facing message.
 *
 * Deterministic: sanitizing the output again returns the same bytes, so the upload, the preview
 * backdrop and Complete all see one document.
 */
export async function sanitizePdfForSigning(
	input: Uint8Array,
	limits: SanitizeOptions = {}
): Promise<SanitizedPdf> {
	let pdf = input
	if (!hasPdfHeader(pdf)) throw new PdfSanitizeError("PDF_UNREADABLE")
	// Size first: it is known before any parsing, so a huge file never costs a parse.
	if (limits.maxBytes !== undefined && pdf.length > limits.maxBytes) {
		throw new PdfSanitizeError("PDF_TOO_LARGE", { message: pdfTooLargeMessage(limits.maxBytes) })
	}
	if (hasPdfSignature(pdf)) {
		// A signed file is never rewritten, but an encrypted one is still refused: nothing
		// downstream decrypts it. Open- and owner-password files alike (parsed trailer, not text).
		if (await signedPdfIsEncrypted(pdf)) throw new PdfSanitizeError("PDF_ENCRYPTED")
		if (limits.priorSignatures !== "flatten") return { bytes: pdf, changed: false }
		pdf = await flattenedWorkingCopy(pdf, limits)
	}

	const clock = startClock(limits.maxMs)
	const document = await loadChecked(pdf)
	// Before any rewrite: a file over the page cap is refused without paying for the re-save or the
	// rebuild.
	assertPageCap(document.getPageCount(), limits.maxPages)
	clock.check()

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
	if (bytes) {
		clock.check()
		return { bytes: assertNoPriorSignature(bytes, pdf !== input), changed: true }
	}

	try {
		clock.check()
		const rebuilt = await rebuildDocument(pdf, limits, clock)
		const finalized = await finalizeForSigning(rebuilt)
		clock.check()
		return { bytes: assertNoPriorSignature(finalized, pdf !== input), changed: true }
	} catch (cause) {
		if (cause instanceof PdfSanitizeError) throw cause
		throw new PdfSanitizeError("PDF_UNUSUAL_STRUCTURE", { cause })
	}
}

/**
 * The working copy of a PDF signed elsewhere: its prior signatures flattened (appearance kept,
 * fields, widgets, signature dictionaries, `/Perms` and `/DSS` removed), saved with a classic
 * cross-reference table. The caller then repairs it like any unsigned upload.
 */
async function flattenedWorkingCopy(pdf: Uint8Array, limits: PdfLimits): Promise<Uint8Array> {
	const document = await loadChecked(pdf)
	assertPageCap(document.getPageCount(), limits.maxPages)
	try {
		flattenPriorSignatures(document)
		return await document.save({ useObjectStreams: false })
	} catch (cause) {
		throw new PdfSanitizeError("PDF_UNUSUAL_STRUCTURE", { cause })
	}
}

/** A flattened working copy must not still look signed: the placeholder would extend the old one. */
function assertNoPriorSignature(bytes: Uint8Array, flattened: boolean): Uint8Array {
	if (flattened && hasPdfSignature(bytes)) {
		throw new PdfSanitizeError("PDF_UNUSUAL_STRUCTURE", {
			cause: new Error("a prior signature survived flattening"),
		})
	}
	return bytes
}

function assertPageCap(pageCount: number, maxPages: number | undefined): void {
	if (maxPages !== undefined && pageCount > maxPages) {
		throw new PdfSanitizeError("PDF_TOO_MANY_PAGES", { message: pdfTooManyPagesMessage(maxPages) })
	}
}

/** A deadline the repair checks between its stages, so the rebuild stops at the cap too. */
function startClock(maxMs: number | undefined): { check(): void } {
	const deadline = maxMs === undefined ? undefined : Date.now() + maxMs
	return {
		check() {
			if (deadline !== undefined && Date.now() > deadline)
				throw new PdfSanitizeError("PDF_TOO_SLOW")
		},
	}
}

/**
 * Whether a signed PDF is encrypted, from pdf-lib's parse of its trailer(s) (which follows
 * incremental updates and cross-reference streams). A file pdf-lib cannot parse is passed through
 * as before: it is not called encrypted on a guess.
 */
async function signedPdfIsEncrypted(pdf: Uint8Array): Promise<boolean> {
	try {
		const document = await PDFDocument.load(pdf, { ignoreEncryption: true, updateMetadata: false })
		return document.isEncrypted
	} catch {
		return false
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
async function rebuildDocument(
	pdf: Uint8Array,
	limits: PdfLimits,
	clock: { check(): void }
): Promise<PDFDocument> {
	const source = await loadChecked(pdf)
	// The cap holds on this path too: the page count is checked before any page is copied.
	assertPageCap(source.getPageCount(), limits.maxPages)
	clock.check()
	const target = await PDFDocument.create({ updateMetadata: false })
	const pages = await target.copyPages(source, source.getPageIndices())
	clock.check()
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
