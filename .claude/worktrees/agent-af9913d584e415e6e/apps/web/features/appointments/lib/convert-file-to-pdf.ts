/**
 * Client-side conversion of images / DOCX to PDF before signing uploads.
 * Runs in the browser so the API only receives application/pdf.
 */

export const MEETING_DOCUMENT_ACCEPT =
	".pdf,.docx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/jpg"

/** Per-file and total batch cap for principal / review document uploads. */
export const MEETING_DOCUMENT_MAX_BYTES = 25 * 1024 * 1024

export const MEETING_DOCUMENT_HINT =
	"PDF, Word (.docx), or image (JPG/PNG) — up to 25MB total per request. Word and images convert to PDF on your device before upload."

export const MEETING_DOCUMENT_HINT_NO_TOTAL_LIMIT =
	"PDF, Word (.docx), or image (JPG/PNG). Word and images convert to PDF on your device before upload."

const MAX_BYTES = MEETING_DOCUMENT_MAX_BYTES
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
export function validateMeetingDocumentSourceFile(file: File): string | null {
	if (file.size <= 0) return "File is empty."
	if (file.size > MAX_BYTES) return "File must be 25MB or smaller."
	if (!isPdfFile(file) && !isDocxFile(file) && !isImageFile(file)) {
		return "Upload a PDF, Word (.docx), or image (JPG/PNG)."
	}
	return null
}

async function imageToPdfFile(file: File): Promise<File> {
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

	const out = await pdf.save()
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

/**
 * Returns a PDF File ready for signing upload.
 * PDFs pass through; images and DOCX are converted in the browser.
 */
export async function ensureMeetingDocumentPdf(file: File): Promise<File> {
	const sourceError = validateMeetingDocumentSourceFile(file)
	if (sourceError) throw new MeetingDocumentConversionError(sourceError)

	try {
		if (isPdfFile(file)) {
			if (file.type !== "application/pdf") {
				return new File([file], `${stemFromFileName(file.name)}.pdf`, {
					type: "application/pdf",
					lastModified: file.lastModified,
				})
			}
			return file
		}
		if (isImageFile(file)) {
			const pdf = await imageToPdfFile(file)
			if (pdf.size > MAX_BYTES) {
				throw new MeetingDocumentConversionError(
					"Converted PDF is larger than 25MB. Use a smaller image or export a PDF yourself."
				)
			}
			return pdf
		}
		if (isDocxFile(file)) {
			const pdf = await docxToPdfFile(file)
			if (pdf.size > MAX_BYTES) {
				throw new MeetingDocumentConversionError(
					"Converted PDF is larger than 25MB. Export a PDF from Word and try again."
				)
			}
			return pdf
		}
	} catch (caught) {
		if (caught instanceof MeetingDocumentConversionError) throw caught
		throw new MeetingDocumentConversionError(
			"Could not convert this file to PDF on your device. Export it as PDF and try again."
		)
	}

	throw new MeetingDocumentConversionError("Upload a PDF, Word (.docx), or image (JPG/PNG).")
}
