/**
 * Server-side DOCX → PDF using the same approach as the browser meeting-upload converter
 * (`apps/web/features/appointments/lib/convert-file-to-pdf.ts`): extract text with mammoth,
 * then lay out pages with pdf-lib. Used when LibreOffice is unavailable.
 */
import mammoth from "mammoth"
import { PDFDocument, StandardFonts, rgb } from "pdf-lib"

const PAGE_W = 612
const PAGE_H = 792
const MARGIN = 54
const FONT_SIZE = 11
const LINE_HEIGHT = 14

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

export async function convertDocxBufferToPdfWithPdfLib(
	docxBuffer: Buffer
): Promise<{ buffer: Buffer; mimeType: "application/pdf" }> {
	const extracted = await mammoth.extractRawText({ buffer: docxBuffer })
	const text = extracted.value.replace(/\r\n/g, "\n").trim()
	if (!text) {
		throw new Error(
			"This Word file has no extractable text. Export it as PDF from Word and try again."
		)
	}

	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.TimesRoman)
	const contentWidth = PAGE_W - MARGIN * 2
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
	return { buffer: Buffer.from(out), mimeType: "application/pdf" }
}
