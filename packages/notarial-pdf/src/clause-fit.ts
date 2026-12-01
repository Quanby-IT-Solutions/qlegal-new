import { PDFDocument, StandardFonts } from "pdf-lib"

import { type CertificateLayout } from "./certificate-layout.js"
import { stackDetailRowsV11, V11_CLAUSE_METRICS } from "./certificate-v11-render.js"
import { wrapClauseParagraph } from "./clause-paragraphs.js"

/**
 * QLegal host patch (T-015b): fit checks for a corrected copy's certificate, without drawing.
 *
 * `measureClauseFitV11` follows `drawClauseParagraphs` exactly (justified into the act's opening
 * rect, 0.5 pt steps from the v11 clause size), but keeps stepping below the 6 pt floor the
 * painter stops at, so a caller can say how small the text would have to be.
 */
export type ClauseFit = {
	/** Size the wording prints at (or would need, when below `floor`). */
	size: number
	/** False when even the painter's 6 pt floor overflows the rect. */
	fits: boolean
	lines: number
}

const PAINTER_FLOOR = 6
const MEASURE_FLOOR = 2

export async function measureClauseFitV11(
	text: string,
	layout: CertificateLayout
): Promise<ClauseFit> {
	const pdf = await PDFDocument.create()
	const faces = {
		regular: await pdf.embedFont(StandardFonts.TimesRoman),
		bold: await pdf.embedFont(StandardFonts.TimesRomanBold),
	}
	const rect = layout.rects.swornDate
	const set = V11_CLAUSE_METRICS
	const room = rect.width + set.wrapTolerance
	const paragraph = [{ text }]
	let size = set.size
	let leading = set.leading
	let lines = wrapClauseParagraph(paragraph, faces, size, room).length
	const heightOf = (count: number) => size + (count - 1) * leading
	while (heightOf(lines) > rect.height && size > MEASURE_FLOOR) {
		size -= 0.5
		leading = size * (set.leading / set.size)
		lines = wrapClauseParagraph(paragraph, faces, size, room).length
	}
	const fits = heightOf(lines) <= rect.height && size >= PAINTER_FLOOR
	return { size, fits, lines }
}

/**
 * Box C (NOTARY DETAILS) on v11: how many value lines wrap past one line, and which rows are cut
 * to four lines with an ellipsis. Box C keeps room for four extra wrapped lines.
 */
export type NotaryDetailsFit = {
	extraLines: number
	overflowLines: number
	truncatedRows: number[]
}

export const NOTARY_DETAILS_SPARE_LINES_V11 = 4

export async function measureNotaryDetailsV11(
	values: string[],
	layout: CertificateLayout
): Promise<NotaryDetailsFit> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.TimesRoman)
	const rows = stackDetailRowsV11(layout, values, font)
	let extraLines = 0
	const truncatedRows: number[] = []
	rows.forEach((row, index) => {
		extraLines += Math.max(0, row.lines.length - 1)
		if (row.lines.length === 4 && row.lines[3]?.endsWith("...")) truncatedRows.push(index)
	})
	return {
		extraLines,
		overflowLines: Math.max(0, extraLines - NOTARY_DETAILS_SPARE_LINES_V11),
		truncatedRows,
	}
}
