import { PDFDocument, StandardFonts } from "pdf-lib"

import { CERTIFICATE_V7, type CertificateLayout } from "./certificate-layout.js"
import { stackDetailRowsV11, V11_CLAUSE_METRICS } from "./certificate-v11-render.js"
import { wrapClauseParagraph } from "./clause-paragraphs.js"

/**
 * QLegal host patch (T-015b): fit checks for a corrected copy's certificate, without drawing.
 *
 * `measureClauseFit` follows `drawClauseParagraphs` exactly (justified into the act's opening
 * rect, 0.5 pt steps from the layout's clause size), but keeps stepping below the 6 pt floor the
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

/** The v7–v10 clause type: `drawClauseParagraphs`' default set from the v7 budget. */
const V7_CLAUSE_METRICS = {
	size: CERTIFICATE_V7.clauseSize,
	leading: CERTIFICATE_V7.clauseLeading,
	wrapTolerance: 0,
} as const

/**
 * Fit of custom clause wording on any layout that prints the act's clause (v7+). v7–v10 draw the
 * override with `drawClauseParagraphs`' v7 defaults into the opening rect; v11 uses its own
 * metrics. Layouts without a clause rect (v1–v6) answer null.
 */
export async function measureClauseFit(
	text: string,
	layout: CertificateLayout,
	layoutVersion: number
): Promise<ClauseFit | null> {
	if (!layout.clause && layoutVersion < 11) return null
	const set = layoutVersion >= 11 ? V11_CLAUSE_METRICS : V7_CLAUSE_METRICS
	const pdf = await PDFDocument.create()
	const faces = {
		regular: await pdf.embedFont(StandardFonts.TimesRoman),
		bold: await pdf.embedFont(StandardFonts.TimesRomanBold),
	}
	const rect = layout.rects.swornDate
	const room = rect.width + set.wrapTolerance
	const paragraph = [{ text }]
	let size: number = set.size
	let leading: number = set.leading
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

export async function measureClauseFitV11(
	text: string,
	layout: CertificateLayout
): Promise<ClauseFit> {
	return (await measureClauseFit(text, layout, 11))!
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
