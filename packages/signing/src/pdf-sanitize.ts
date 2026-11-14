import {
	PDFArray,
	PDFDict,
	PDFDocument,
	PDFHexString,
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
 * cross-reference offset, a direct `/Info` dictionary with escaped parentheses. This loads the file
 * with pdf-lib (which repairs those), keeps its metadata as it is, makes `/Info` an indirect object,
 * saves with a classic cross-reference table, then proves the placeholder can extend the result.
 * Page content is copied through, not redrawn.
 *
 * - Already signed: returned untouched. A re-save would invalidate the signature.
 * - Encrypted, corrupt, or not workable: `PdfSanitizeError` with a user-facing message.
 *
 * Deterministic: sanitizing the output again returns the same bytes, so the upload, the preview
 * backdrop and Complete all see one document.
 */
export async function sanitizePdfForSigning(pdf: Uint8Array): Promise<SanitizedPdf> {
	if (!hasPdfHeader(pdf)) throw new PdfSanitizeError("PDF_UNREADABLE")
	if (hasPdfSignature(pdf)) return { bytes: pdf, changed: false }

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

	// A direct /Info in the trailer is what the placeholder's string search mistakes for a
	// reference. Registering it as an object gives the trailer a plain `/Info 8 0 R`.
	const { trailerInfo } = document.context
	if (trailerInfo.Info instanceof PDFDict) {
		trailerInfo.Info = document.context.register(trailerInfo.Info)
	}

	let bytes: Uint8Array
	try {
		hexEncodeAllByteRangeMentions(document)
		bytes = await document.save({ useObjectStreams: false })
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
	} catch (cause) {
		throw new PdfSanitizeError("PDF_UNUSUAL_STRUCTURE", { cause })
	}
	return { bytes, changed: true }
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
