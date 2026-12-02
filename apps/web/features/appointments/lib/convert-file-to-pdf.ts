/**
 * Client-side conversion of images / DOCX to PDF before signing uploads.
 * Runs in the browser so the API only receives application/pdf.
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import {
	bytesForUploadLimitMb,
	declaresZip,
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
	pdfHasSignature,
	ZIP_UPLOAD_MESSAGE,
} from "@repo/contracts"

import {
	PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE,
	pdfBytesLookEncrypted,
} from "@/features/appointments/lib/pdf-encryption"
import { runAiCompressionAgentClient } from "@/features/document-compression/lib/ai-compression-agent"

/**
 * `.zip` is listed so a Dropbox Sign / DocuSign download bundle can be picked and answered with
 * {@link ZIP_UPLOAD_MESSAGE} instead of being hidden by the picker. ZIPs are never uploaded.
 */
export const MEETING_DOCUMENT_ACCEPT =
	".pdf,.docx,.jpg,.jpeg,.png,.zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/jpg,application/zip,application/x-zip-compressed"

/** Default free-tier aggregate / per-file cap for principal / review document uploads. */
export const MEETING_DOCUMENT_MAX_BYTES = bytesForUploadLimitMb(DOCUMENT_UPLOAD_LIMIT_BASE_MB)

/** Absolute per-file ceiling (matches paid max tier / documents bucket). */
export const MEETING_DOCUMENT_ABSOLUTE_MAX_BYTES = bytesForUploadLimitMb(
	DOCUMENT_UPLOAD_LIMIT_MAX_MB
)

export const MEETING_DOCUMENT_HINT =
	"PDF, Word (.docx), or image (JPG/PNG) — up to 25 MB total per request (50 MB available for +1 Qredit on your quote). Word and images convert to PDF on your device; the AI Compression Agent trims easy file bloat before upload."

export const MEETING_DOCUMENT_HINT_NO_TOTAL_LIMIT =
	"PDF, Word (.docx), or image (JPG/PNG). Word and images convert to PDF on your device; the AI Compression Agent trims easy file bloat before upload."

export function meetingDocumentHintForLimitMb(limitMb: number): string {
	const mb = Math.floor(limitMb)
	return `PDF, Word (.docx), or image (JPG/PNG) — up to ${mb} MB total per request. Word and images convert to PDF on your device; the AI Compression Agent trims easy file bloat before upload.`
}

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const PAGE_W = 612
const PAGE_H = 792
const MARGIN = 54
const FONT_SIZE = 11
const LINE_HEIGHT = 14

export class MeetingDocumentConversionError extends Error {}

function fileExtension(name: string): string {
	const dot = name.lastIndexOf(".")
	return dot === -1 ? "" : name.slice(dot).toLowerCase()
}

function stemFromFileName(name: string): string {
	return name.replace(/\.(pdf|docx|jpe?g|png|heic|heif)$/i, "") || "document"
}

function isPdfFile(file: File): boolean {
	const mime = file.type.toLowerCase()
	return mime === "application/pdf" || fileExtension(file.name) === ".pdf"
}

function isDocxFile(file: File): boolean {
	const mime = file.type.toLowerCase()
	return mime === DOCX_MIME || fileExtension(file.name) === ".docx"
}

function isImageFile(file: File): boolean {
	const mime = file.type.toLowerCase()
	const ext = fileExtension(file.name)
	return (
		mime === "image/jpeg" ||
		mime === "image/jpg" ||
		mime === "image/png" ||
		ext === ".jpg" ||
		ext === ".jpeg" ||
		ext === ".png"
	)
}

/** A name or MIME that says nothing about the type: no extension, or a generic binary type. */
function declaresNoKnownType(file: File): boolean {
	const mime = file.type.toLowerCase()
	const genericMime =
		mime === "" || mime === "application/octet-stream" || mime === "binary/octet-stream"
	return genericMime && fileExtension(file.name) === ""
}

/**
 * Validates a user-picked source file before optional client-side conversion.
 *
 * Synchronous, so it can only judge the name and MIME: a file that declares no type at all (an
 * extension-less Dropbox download, `application/octet-stream`) is let through here and typed by
 * its bytes in {@link ensureMeetingDocumentPdf}. A `.zip` gets {@link ZIP_UPLOAD_MESSAGE}.
 */
export function validateMeetingDocumentSourceFile(
	file: File,
	maxBytes: number = MEETING_DOCUMENT_MAX_BYTES
): string | null {
	const limit = Math.max(1, Math.floor(maxBytes))
	const limitMb = Math.max(1, Math.floor(limit / (1024 * 1024)))
	if (file.size <= 0) return "File is empty."
	if (file.size > limit) return `File must be ${limitMb}MB or smaller.`
	if (declaresZip(file.name, file.type)) return ZIP_UPLOAD_MESSAGE
	if (!isPdfFile(file) && !isDocxFile(file) && !isImageFile(file) && !declaresNoKnownType(file)) {
		return "Upload a PDF, Word (.docx), or image (JPG/PNG)."
	}
	return null
}

type RasterKind = "jpeg" | "png"

async function embedRasterAsPdf(
	bytes: Uint8Array,
	kind: RasterKind,
	fileName: string
): Promise<File> {
	const pdf = await PDFDocument.create()
	const image = kind === "png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes)

	const maxW = PAGE_W - MARGIN * 2
	const maxH = PAGE_H - MARGIN * 2
	const scale = Math.min(maxW / image.width, maxH / image.height, 1)
	const drawW = image.width * scale
	const drawH = image.height * scale
	const page = pdf.addPage([PAGE_W, PAGE_H])
	page.drawImage(image, {
		x: (PAGE_W - drawW) / 2,
		y: (PAGE_H - drawH) / 2,
		width: drawW,
		height: drawH,
	})

	const out = await pdf.save({ useObjectStreams: true })
	return new File([new Uint8Array(out)], `${stemFromFileName(fileName)}.pdf`, {
		type: "application/pdf",
		lastModified: Date.now(),
	})
}

/** Browser decode → JPEG re-encode, for images pdf-lib cannot embed directly. */
async function reencodeImageAsJpeg(file: Blob): Promise<Uint8Array> {
	if (typeof createImageBitmap !== "function" || typeof document === "undefined") {
		throw new Error("Image decoding is not available in this browser")
	}
	const bitmap = await createImageBitmap(file)
	try {
		const canvas = document.createElement("canvas")
		canvas.width = bitmap.width
		canvas.height = bitmap.height
		const ctx = canvas.getContext("2d")
		if (!ctx) throw new Error("Could not prepare image canvas")
		ctx.fillStyle = "#ffffff"
		ctx.fillRect(0, 0, canvas.width, canvas.height)
		ctx.drawImage(bitmap, 0, 0)
		const blob = await new Promise<Blob>((resolve, reject) => {
			canvas.toBlob(
				b => (b ? resolve(b) : reject(new Error("Could not encode image"))),
				"image/jpeg",
				0.9
			)
		})
		return new Uint8Array(await blob.arrayBuffer())
	} finally {
		bitmap.close()
	}
}

/**
 * Image → PDF on the device. The format comes from the file's bytes (not its
 * name / MIME), so a PNG saved as .jpg or a JPEG with no type still converts.
 */
async function imageToPdfFile(file: File, kind: RasterKind | null): Promise<File> {
	const typed =
		kind === null
			? file
			: new File([file], `${stemFromFileName(file.name)}.${kind === "png" ? "png" : "jpg"}`, {
					type: kind === "png" ? "image/png" : "image/jpeg",
					lastModified: file.lastModified,
				})

	// 1) AI Compression Agent: resize + re-encode (best effort).
	try {
		const { file: optimized } = await runAiCompressionAgentClient(typed)
		if (optimized.type === "application/pdf") {
			return new File([optimized], `${stemFromFileName(file.name)}.pdf`, {
				type: "application/pdf",
				lastModified: optimized.lastModified,
			})
		}
	} catch (compressionError) {
		// eslint-disable-next-line no-console -- surface the real cause in devtools
		console.warn("[upload] AI Compression Agent skipped for image", compressionError)
	}

	let bytes: Uint8Array
	try {
		bytes = new Uint8Array(await file.arrayBuffer())
	} catch (readError) {
		// eslint-disable-next-line no-console -- surface the real cause in devtools
		console.error("[upload] could not read image", readError)
		throw new MeetingDocumentConversionError(FILE_READ_FAILED_MESSAGE)
	}

	// 2) Embed the original JPG / PNG bytes directly.
	if (kind !== null) {
		try {
			return await embedRasterAsPdf(bytes, kind, file.name)
		} catch (embedError) {
			// eslint-disable-next-line no-console -- surface the real cause in devtools
			console.warn("[upload] direct image embed failed; trying browser re-encode", embedError)
		}
	}

	// 3) Let the browser decode it and re-encode as JPEG (unusual PNG/JPEG variants).
	try {
		const jpeg = await reencodeImageAsJpeg(file)
		return await embedRasterAsPdf(jpeg, "jpeg", file.name)
	} catch (reencodeError) {
		// eslint-disable-next-line no-console -- surface the real cause in devtools
		console.error("[upload] image to PDF conversion failed", reencodeError)
		throw new MeetingDocumentConversionError(
			kind === null ? IMAGE_UNSUPPORTED_MESSAGE : IMAGE_CONVERSION_FAILED_MESSAGE
		)
	}
}

function wrapLine(text: string, maxChars: number): string[] {
	if (text.length <= maxChars) return [text]
	const lines: string[] = []
	let remaining = text
	while (remaining.length > maxChars) {
		let breakAt = remaining.lastIndexOf(" ", maxChars)
		if (breakAt <= 0) breakAt = maxChars
		lines.push(remaining.slice(0, breakAt))
		remaining = remaining.slice(breakAt).trimStart()
	}
	if (remaining) lines.push(remaining)
	return lines
}

async function docxToPdfFile(file: File): Promise<File> {
	const mammoth = await import("mammoth")
	const arrayBuffer = await file.arrayBuffer()
	const extracted = await mammoth.extractRawText({ arrayBuffer })
	const text = extracted.value.replace(/\r\n/g, "\n").trim()
	if (!text) {
		throw new MeetingDocumentConversionError(
			"This Word file has no extractable text. Export it as PDF from Word and try again."
		)
	}

	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.TimesRoman)
	const contentWidth = PAGE_W - MARGIN * 2
	// Approximate wrap width for Times 11pt (~0.45 width factor at this size).
	const maxChars = Math.max(40, Math.floor(contentWidth / (FONT_SIZE * 0.5)))

	let page = pdf.addPage([PAGE_W, PAGE_H])
	let y = PAGE_H - MARGIN

	for (const paragraph of text.split(/\n+/)) {
		const lines = wrapLine(paragraph.trim() || " ", maxChars)
		for (const line of lines) {
			if (y < MARGIN + LINE_HEIGHT) {
				page = pdf.addPage([PAGE_W, PAGE_H])
				y = PAGE_H - MARGIN
			}
			page.drawText(line, {
				x: MARGIN,
				y,
				size: FONT_SIZE,
				font,
				color: rgb(0.1, 0.1, 0.1),
				maxWidth: contentWidth,
			})
			y -= LINE_HEIGHT
		}
		y -= LINE_HEIGHT * 0.4
	}

	const out = await pdf.save()
	const stem = stemFromFileName(file.name)
	return new File([new Uint8Array(out)], `${stem}.pdf`, {
		type: "application/pdf",
		lastModified: Date.now(),
	})
}

export const PDF_READ_FAILED_MESSAGE =
	"Could not read this PDF from your device. If it is open in another app or stored in a cloud folder (OneDrive / Google Drive), save a local copy and try again."

export const FILE_READ_FAILED_MESSAGE =
	"Could not read this file from your device. If it is open in another app or stored in a cloud folder (OneDrive / Google Drive), save a local copy and try again."

export const IMAGE_UNSUPPORTED_MESSAGE =
	"This image is not a JPG or PNG file (it may be a renamed WebP, GIF or HEIC). Save it as JPG or PNG and try again."

export const HEIC_UNSUPPORTED_MESSAGE =
	"HEIC/HEIF photos are not supported yet. Export the photo as JPG (or set the iPhone camera to Most Compatible) and try again."

export const IMAGE_CONVERSION_FAILED_MESSAGE =
	"Could not turn this image into a PDF on your device. The image may be damaged; re-save it as JPG or PNG and try again."

export const DOCUMENT_CONVERSION_FAILED_MESSAGE =
	"Could not convert this file to PDF on your device. Export it as PDF and try again."

type SniffedKind = "pdf" | "jpeg" | "png" | "heic" | "zip" | "unknown"

/** Format from the leading bytes, independent of name / MIME. */
export function sniffFileKind(head: Uint8Array): SniffedKind {
	if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg"
	if (
		head.length >= 8 &&
		head[0] === 0x89 &&
		head[1] === 0x50 &&
		head[2] === 0x4e &&
		head[3] === 0x47 &&
		head[4] === 0x0d &&
		head[5] === 0x0a &&
		head[6] === 0x1a &&
		head[7] === 0x0a
	) {
		return "png"
	}
	if (
		head.length >= 4 &&
		head[0] === 0x50 &&
		head[1] === 0x4b &&
		head[2] === 0x03 &&
		head[3] === 0x04
	) {
		return "zip"
	}
	const text = new TextDecoder("latin1").decode(head)
	if (
		text.slice(4, 8) === "ftyp" &&
		/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1|heif)$/.test(text.slice(8, 12))
	) {
		return "heic"
	}
	if (text.includes("%PDF-")) return "pdf"
	return "unknown"
}

function declaresHeic(file: File): boolean {
	const mime = file.type.toLowerCase()
	const ext = fileExtension(file.name)
	return mime === "image/heic" || mime === "image/heif" || ext === ".heic" || ext === ".heif"
}

function asPdfFile(file: File): File {
	const named =
		fileExtension(file.name) === ".pdf" ? file.name : `${stemFromFileName(file.name)}.pdf`
	if (file.type === "application/pdf" && named === file.name) return file
	return new File([file], named, {
		type: "application/pdf",
		lastModified: file.lastModified,
	})
}

/**
 * PDFs are never converted: they are checked for encryption, offered to the
 * AI Compression Agent (best effort), and otherwise uploaded as-is. A PDF that already carries a
 * digital signature skips the agent entirely, so its signed bytes reach the server unchanged.
 */
async function preparePdfUpload(file: File, limit: number, limitMb: number): Promise<File> {
	const normalized = asPdfFile(file)

	let bytes: ArrayBuffer
	try {
		bytes = await normalized.arrayBuffer()
	} catch (readError) {
		// eslint-disable-next-line no-console -- surface the real cause in devtools
		console.error("[upload] could not read PDF", readError)
		throw new MeetingDocumentConversionError(PDF_READ_FAILED_MESSAGE)
	}
	if (pdfBytesLookEncrypted(bytes)) {
		throw new MeetingDocumentConversionError(PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE)
	}
	if (pdfHasSignature(new Uint8Array(bytes))) {
		// Any rewrite would invalidate the existing signature; the size cap still applies.
		if (normalized.size > limit) {
			throw new MeetingDocumentConversionError(`File must be ${limitMb}MB or smaller.`)
		}
		return normalized
	}

	let optimized = normalized
	try {
		optimized = (await runAiCompressionAgentClient(normalized)).file
	} catch (compressionError) {
		// Compression is optional; a valid PDF must still upload unchanged.
		// eslint-disable-next-line no-console -- surface the real cause in devtools
		console.warn("[upload] AI Compression Agent skipped", compressionError)
		optimized = normalized
	}
	if (optimized.size > limit) {
		throw new MeetingDocumentConversionError(
			`PDF is larger than ${limitMb}MB after optimization. Use a smaller file.`
		)
	}
	return optimized
}

/**
 * Returns a PDF File ready for signing upload.
 * The format is taken from the file's leading bytes first, then its name / MIME: any file whose
 * bytes start with `%PDF` is a PDF, whatever it is called (an extension-less download included).
 * PDFs pass through unchanged apart from best-effort AI Compression Agent cleanup;
 * JPG/PNG images and DOCX are converted in the browser.
 */
export async function ensureMeetingDocumentPdf(
	file: File,
	maxBytes: number = MEETING_DOCUMENT_MAX_BYTES
): Promise<File> {
	const limit = Math.max(1, Math.floor(maxBytes))
	const limitMb = Math.max(1, Math.floor(limit / (1024 * 1024)))

	if (file.size <= 0) throw new MeetingDocumentConversionError("File is empty.")
	if (file.size > limit) {
		throw new MeetingDocumentConversionError(`File must be ${limitMb}MB or smaller.`)
	}

	let sniffed: SniffedKind
	try {
		sniffed = sniffFileKind(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))
	} catch (readError) {
		// eslint-disable-next-line no-console -- surface the real cause in devtools
		console.error("[upload] could not read file", readError)
		throw new MeetingDocumentConversionError(
			isPdfFile(file) ? PDF_READ_FAILED_MESSAGE : FILE_READ_FAILED_MESSAGE
		)
	}

	if (sniffed === "heic" || declaresHeic(file)) {
		throw new MeetingDocumentConversionError(HEIC_UNSUPPORTED_MESSAGE)
	}
	if (sniffed === "pdf" || (sniffed === "unknown" && isPdfFile(file))) {
		return preparePdfUpload(file, limit, limitMb)
	}
	// A DOCX is a ZIP too; anything else that is a ZIP (or says it is) is a download bundle.
	if ((sniffed === "zip" && !isDocxFile(file)) || declaresZip(file.name, file.type)) {
		throw new MeetingDocumentConversionError(ZIP_UPLOAD_MESSAGE)
	}
	if (sniffed === "jpeg" || sniffed === "png" || isImageFile(file)) {
		const kind: RasterKind | null = sniffed === "jpeg" || sniffed === "png" ? sniffed : null
		const pdf = await imageToPdfFile(file, kind)
		if (pdf.size > limit) {
			throw new MeetingDocumentConversionError(
				`Converted PDF is larger than ${limitMb}MB. Use a smaller image or export a PDF yourself.`
			)
		}
		return pdf
	}

	const sourceError = validateMeetingDocumentSourceFile(file, limit)
	if (sourceError) throw new MeetingDocumentConversionError(sourceError)

	if (isDocxFile(file)) {
		try {
			const pdf = await docxToPdfFile(file)
			if (pdf.size > limit) {
				throw new MeetingDocumentConversionError(
					`Converted PDF is larger than ${limitMb}MB. Export a PDF from Word and try again.`
				)
			}
			return pdf
		} catch (caught) {
			if (caught instanceof MeetingDocumentConversionError) throw caught
			// eslint-disable-next-line no-console -- surface the real cause in devtools
			console.error("[upload] Word to PDF conversion failed", caught)
			throw new MeetingDocumentConversionError(DOCUMENT_CONVERSION_FAILED_MESSAGE)
		}
	}

	throw new MeetingDocumentConversionError("Upload a PDF, Word (.docx), or image (JPG/PNG).")
}
