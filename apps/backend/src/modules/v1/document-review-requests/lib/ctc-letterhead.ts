import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib"

import { CTC_ENF_NAME } from "@repo/contracts"
import { embedNotarialLogos } from "@repo/notarial-pdf"

import { winAnsi, wrap } from "./pdf-text"

/**
 * RON-140 — the one branded letter format for every Certified True Copy PDF (Copy Request,
 * Approval, Denial, Release notice). Same letterhead as the Acknowledgment certificate:
 * NotarioPH logo on the left, Quanby Legal logo on the right, a rule, consistent typography, real
 * drawn checkboxes and a footer on every page. The emailed attachment is this same file.
 */

export const LETTER_PAGE = { width: 595.28, height: 841.89, margin: 56 } // A4 portrait, points
const LOGO_HEIGHT = 34
const LOGO_MAX_WIDTH = 170
const HEADER_TOP = 30
const FOOTER_BASELINE = 26
const BODY_BOTTOM = 52
const INK = rgb(0, 0, 0)
const MUTED = rgb(0.35, 0.35, 0.35)

export const CTC_LETTER_FOOTER = `${CTC_ENF_NAME} - www.quanbylegal.com`

export type WriteOptions = {
	size?: number
	bold?: boolean
	indent?: number
	gap?: number
	align?: "left" | "center"
	color?: ReturnType<typeof rgb>
}

export type BrandedLetter = {
	pdf: PDFDocument
	font: PDFFont
	bold: PDFFont
	readonly width: number
	page(): PDFPage
	y(): number
	moveDown(points: number): void
	ensure(height: number): void
	write(text: string, opts?: WriteOptions): void
	checkbox(checked: boolean, text: string, opts?: { indent?: number; gap?: number }): void
	rule(width?: number): void
	drawImage(image: PDFImage, maxWidth: number, maxHeight: number): void
	finish(): Promise<Buffer>
}

function fit(image: PDFImage, maxWidth: number, maxHeight: number) {
	const scale = Math.min(maxWidth / image.width, maxHeight / image.height)
	return { width: image.width * scale, height: image.height * scale }
}

export async function createBrandedLetter(title: string): Promise<BrandedLetter> {
	const pdf = await PDFDocument.create()
	pdf.setTitle(title)
	pdf.setProducer("Quanby Legal")
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const logos = await embedNotarialLogos(pdf, "reference")
	const width = LETTER_PAGE.width - LETTER_PAGE.margin * 2
	let page!: PDFPage
	let y = 0

	const addPage = () => {
		page = pdf.addPage([LETTER_PAGE.width, LETTER_PAGE.height])
		const top = LETTER_PAGE.height - HEADER_TOP
		const left = fit(logos.notario, LOGO_MAX_WIDTH, LOGO_HEIGHT)
		const right = fit(logos.quanby, LOGO_MAX_WIDTH, LOGO_HEIGHT)
		page.drawImage(logos.notario, {
			x: LETTER_PAGE.margin,
			y: top - left.height,
			width: left.width,
			height: left.height,
		})
		page.drawImage(logos.quanby, {
			x: LETTER_PAGE.width - LETTER_PAGE.margin - right.width,
			y: top - right.height,
			width: right.width,
			height: right.height,
		})
		const ruleY = top - LOGO_HEIGHT - 8
		page.drawLine({
			start: { x: LETTER_PAGE.margin, y: ruleY },
			end: { x: LETTER_PAGE.width - LETTER_PAGE.margin, y: ruleY },
			thickness: 0.8,
			color: INK,
		})
		y = ruleY - 18
	}
	addPage()

	const ensure = (height: number) => {
		if (y - height >= BODY_BOTTOM) return
		addPage()
	}

	const write = (value: string, opts: WriteOptions = {}) => {
		const size = opts.size ?? 10
		const face = opts.bold ? bold : font
		const indent = opts.indent ?? 0
		for (const line of wrap(winAnsi(value), face, size, width - indent)) {
			ensure(size + 4)
			const lineWidth = face.widthOfTextAtSize(line, size)
			const x =
				opts.align === "center"
					? LETTER_PAGE.margin + (width - lineWidth) / 2
					: LETTER_PAGE.margin + indent
			page.drawText(line, { x, y: y - size, size, font: face, color: opts.color ?? INK })
			y -= size + 4
		}
		y -= opts.gap ?? 4
	}

	const checkbox = (checked: boolean, text: string, opts: { indent?: number; gap?: number } = {}) => {
		const size = 10
		const box = 8
		const indent = opts.indent ?? 10
		const lines = wrap(winAnsi(text), font, size, width - indent - box - 6)
		ensure(size + 4)
		const x = LETTER_PAGE.margin + indent
		const boxY = y - size + 0.5
		page.drawRectangle({ x, y: boxY, width: box, height: box, borderColor: INK, borderWidth: 0.8 })
		if (checked) {
			page.drawLine({
				start: { x: x + 1.6, y: boxY + box * 0.5 },
				end: { x: x + box * 0.42, y: boxY + 1.6 },
				thickness: 1.2,
				color: INK,
			})
			page.drawLine({
				start: { x: x + box * 0.42, y: boxY + 1.6 },
				end: { x: x + box - 1.2, y: boxY + box - 1.2 },
				thickness: 1.2,
				color: INK,
			})
		}
		for (const line of lines) {
			ensure(size + 4)
			page.drawText(line, { x: x + box + 6, y: y - size, size, font, color: INK })
			y -= size + 4
		}
		y -= opts.gap ?? 3
	}

	const rule = (ruleWidth = 220) => {
		page.drawLine({
			start: { x: LETTER_PAGE.margin, y },
			end: { x: LETTER_PAGE.margin + ruleWidth, y },
			thickness: 0.8,
			color: INK,
		})
		y -= 4
	}

	const drawImage = (image: PDFImage, maxWidth: number, maxHeight: number) => {
		const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1)
		const w = image.width * scale
		const h = image.height * scale
		ensure(h + 8)
		page.drawImage(image, { x: LETTER_PAGE.margin, y: y - h, width: w, height: h })
		y -= h + 4
	}

	const finish = async () => {
		const pages = pdf.getPages()
		pages.forEach((p, i) => {
			const footer = winAnsi(`${CTC_LETTER_FOOTER}  |  Page ${i + 1} of ${pages.length}`)
			const size = 8
			const w = font.widthOfTextAtSize(footer, size)
			p.drawLine({
				start: { x: LETTER_PAGE.margin, y: FOOTER_BASELINE + 12 },
				end: { x: LETTER_PAGE.width - LETTER_PAGE.margin, y: FOOTER_BASELINE + 12 },
				thickness: 0.5,
				color: MUTED,
			})
			p.drawText(footer, {
				x: (LETTER_PAGE.width - w) / 2,
				y: FOOTER_BASELINE,
				size,
				font,
				color: MUTED,
			})
		})
		return Buffer.from(await pdf.save())
	}

	return {
		pdf,
		font,
		bold,
		width,
		page: () => page,
		y: () => y,
		moveDown: points => {
			y -= points
		},
		ensure,
		write,
		checkbox,
		rule,
		drawImage,
		finish,
	}
}
