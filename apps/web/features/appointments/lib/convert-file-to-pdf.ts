/**
 * Client-side conversion of images / DOCX to PDF before signing uploads.
 * Runs in the browser so the API only receives application/pdf.
 */

import {
	bytesForUploadLimitMb,
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
} from "@repo/contracts"

import {
	PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE,
	pdfBytesLookEncrypted,
} from "@/features/appointments/lib/pdf-encryption"
import { runAiCompressionAgentClient } from "@/features/document-compression/lib/ai-compression-agent"

export const MEETING_DOCUMENT_ACCEPT =
	".pdf,.docx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/jpg"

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
	return name.replace(/\.(pdf|docx|jpe?g|png)$/i, "") || "document"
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

/** Validates a user-picked source file before optional client-side conversion. */
export function validateMeetingDocumentSourceFile(
	file: File,
	maxBytes: number = MEETING_DOCUMENT_MAX_BYTES
): string | null {
	const limit = Math.max(1, Math.floor(maxBytes))
	const limitMb = Math.max(1, Math.floor(limit / (1024 * 1024)))
	if (file.size <= 0) return "File is empty."
	if (file.size > limit) return `File must be ${limitMb}MB or smaller.`
	if (!isPdfFile(file) && !isDocxFile(file) && !isImageFile(file)) {
		return "Upload a PDF, Word (.docx), or image (JPG/PNG)."
	}
	return null
}

async function imageToPdfFile(file: File): Promise<File> {
	const { file: optimized } = await runAiCompressionAgentClient(file)
	if (optimized.type === "application/pdf") return optimized

	const { PDFDocument } = await import("pdf-lib")
	const bytes = new Uint8Array(await file.arrayBuffer())
	const pdf = await PDFDocument.create()
	const ext = fileExtension(file.name)
	const mime = file.type.toLowerCase()
	const isPng = mime === "image/png" || ext === ".png"
	const image = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes)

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
	const stem = stemFromFileName(file.name)
	return new File([new Uint8Array(out)], `${stem}.pdf`, {
		type: "application/pdf",
		lastModified: Date.now(),
	})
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
	const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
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

export const DOCUMENT_CONVERSION_FAILED_MESSAGE =
	"Could not convert this file to PDF on your device. Export it as PDF and try again."

const PDF_MAGIC = "%PDF-"

/** True when the first bytes are the PDF header, regardless of name / MIME. */
async function fileStartsWithPdfMagic(file: File): Promise<boolean> {
	try {
		const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer())
		return new TextDecoder("latin1").decode(head).includes(PDF_MAGIC)
	} catch {
		return false
	}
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
 * AI Compression Agent (best effort), and otherwise uploaded as-is.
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
 * PDFs (by MIME, extension, or %PDF- header) pass through unchanged apart from
 * best-effort AI Compression Agent cleanup; images and DOCX are converted in the browser.
 */
export async function ensureMeetingDocumentPdf(
	file: File,
	maxBytes: number = MEETING_DOCUMENT_MAX_BYTES
): Promise<File> {
	const limit = Math.max(1, Math.floor(maxBytes))
	const limitMb = Math.max(1, Math.floor(limit / (1024 * 1024)))

	const isPdf =
		isPdfFile(file) ||
		(!isDocxFile(file) && !isImageFile(file) && (await fileStartsWithPdfMagic(file)))
	const sourceError = validateMeetingDocumentSourceFile(isPdf ? asPdfFile(file) : file, limit)
	if (sourceError) throw new MeetingDocumentConversionError(sourceError)

	if (isPdf) return preparePdfUpload(file, limit, limitMb)

	try {
		if (isImageFile(file)) {
			const pdf = await imageToPdfFile(file)
			if (pdf.size > limit) {
				throw new MeetingDocumentConversionError(
					`Converted PDF is larger than ${limitMb}MB. Use a smaller image or export a PDF yourself.`
				)
			}
			return pdf
		}
		if (isDocxFile(file)) {
			const pdf = await docxToPdfFile(file)
			if (pdf.size > limit) {
				throw new MeetingDocumentConversionError(
					`Converted PDF is larger than ${limitMb}MB. Export a PDF from Word and try again.`
				)
			}
			return pdf
		}
	} catch (caught) {
		if (caught instanceof MeetingDocumentConversionError) throw caught
		// eslint-disable-next-line no-console -- surface the real cause in devtools
		console.error("[upload] client-side PDF conversion failed", caught)
		throw new MeetingDocumentConversionError(DOCUMENT_CONVERSION_FAILED_MESSAGE)
	}

	throw new MeetingDocumentConversionError("Upload a PDF, Word (.docx), or image (JPG/PNG).")
}
