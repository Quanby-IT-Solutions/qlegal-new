"use client"

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"

const PAGE_W = 612
const PAGE_H = 792
const MARGIN_H = 72
const MARGIN_TOP = 72
const MARGIN_BOTTOM = 108
const CONTENT_W = PAGE_W - MARGIN_H * 2

const INK = rgb(0, 0, 0)

const SIZE_BODY = 10
const SIZE_TITLE = 12

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const words = text.split(" ")
	const lines: string[] = []
	let current = ""

	for (const word of words) {
		const test = current ? `${current} ${word}` : word
		if (font.widthOfTextAtSize(test, size) > maxWidth && current) {
			lines.push(current)
			current = word
		} else {
			current = test
		}
	}
	if (current) lines.push(current)
	return lines.length ? lines : [""]
}

function drawParagraph(
	page: PDFPage,
	text: string,
	x: number,
	y: number,
	font: PDFFont,
	size: number,
	maxWidth: number,
	lineHeight: number
): number {
	const lines = wrapText(text, font, size, maxWidth)
	for (const line of lines) {
		page.drawText(line, { x, y, size, font, color: INK })
		y -= lineHeight
	}
	return y
}

async function downloadPdf(pdf: PDFDocument, filename: string): Promise<void> {
	const bytes = await pdf.save()
	const blob = new Blob([Uint8Array.from(bytes)], { type: "application/pdf" })
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	anchor.click()
	URL.revokeObjectURL(url)
}

function safeFilename(filename: string): string {
	return filename.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "")
}

export async function exportContractCopilotDraft(text: string, filename: string): Promise<void> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.TimesRoman)
	const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)

	let page = pdf.addPage([PAGE_W, PAGE_H])
	const LH = SIZE_BODY * 1.55
	let y = PAGE_H - MARGIN_TOP
	const x = MARGIN_H
	const indentX = x + 28

	const ensureSpace = (needed: number) => {
		if (y < MARGIN_BOTTOM + needed) {
			page = pdf.addPage([PAGE_W, PAGE_H])
			y = PAGE_H - MARGIN_TOP
		}
	}

	for (const line of text.split("\n")) {
		const trimmed = line.trim()

		if (!trimmed) {
			y -= LH
			continue
		}

		const isTitle =
			trimmed.length > 3 &&
			trimmed.length < 80 &&
			trimmed === trimmed.toUpperCase() &&
			/[A-Z]/.test(trimmed)
		const isWhereas = /^(WHEREAS|RECITALS|NOW,?\s+THEREFORE)/i.test(trimmed)
		const isSignature = /^(IN WITNESS|SIGNED|SUBSCRIBED|ACKNOWLEDGE)/i.test(trimmed)
		const isNumbered = /^\d+\./.test(trimmed)

		if (isTitle) {
			ensureSpace(SIZE_TITLE * 3)
			y -= SIZE_TITLE * 0.5
			const textW = bold.widthOfTextAtSize(trimmed, SIZE_TITLE)
			page.drawText(trimmed, {
				x: (PAGE_W - textW) / 2,
				y,
				size: SIZE_TITLE,
				font: bold,
				color: INK,
			})
			y -= SIZE_TITLE * 1.6
		} else if (isSignature) {
			ensureSpace(LH * 3)
			y -= LH
			y = drawParagraph(page, trimmed, x, y, bold, SIZE_BODY, CONTENT_W, LH)
		} else if (isWhereas) {
			ensureSpace(LH * 2)
			y = drawParagraph(page, trimmed, x, y, bold, SIZE_BODY, CONTENT_W, LH)
		} else if (isNumbered) {
			ensureSpace(LH * 2)
			y = drawParagraph(page, trimmed, indentX, y, regular, SIZE_BODY, CONTENT_W - 28, LH)
		} else {
			ensureSpace(LH)
			y = drawParagraph(page, trimmed, x, y, regular, SIZE_BODY, CONTENT_W, LH)
		}
	}

	await downloadPdf(pdf, `${safeFilename(filename) || "contract-copilot"}.pdf`)
}
