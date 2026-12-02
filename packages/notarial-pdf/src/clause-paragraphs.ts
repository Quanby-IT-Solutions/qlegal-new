import { rgb, type PDFFont, type PDFPage } from "pdf-lib"

import { type ClauseSegment } from "@repo/qsign-contracts/jurat-layout"

import { CERTIFICATE_V7, type Rect } from "./certificate-layout.js"
import { sanitizeWinAnsi } from "./render-jurat.js"

const VALUE_INK = rgb(0.08, 0.09, 0.11)

/**
 * How many persons the identity table names, for the clause's singular or
 * plural wording when the caller passed no explicit `signerCount`. Empty rows
 * are capacity padding. None named returns undefined (the plural text).
 */
export function clauseSignerCountFromRows(
	rows: ReadonlyArray<{ name: string } | null | undefined> | undefined
): number | undefined {
	const named = rows?.filter(row => Boolean(row?.name?.trim())).length ?? 0
	return named > 0 ? named : undefined
}

/** The faces a clause is set in: Times when the serif pair is supplied. */
export type ClauseFaces = {
	regular: PDFFont
	bold: PDFFont
	serifRegular?: PDFFont
	serifBold?: PDFFont
}

/**
 * How a clause is set. Absent means v7/v8's own type (10 pt on 12 pt
 * leading, 3 pt between paragraphs, a 0.6 pt rule 1.6 pt under a blank), which
 * is what every layout before v11 passes by not passing anything.
 */
export type ClauseMetrics = {
	size: number
	leading: number
	paragraphGap: number
	/** Added to the wrap width only; justification still fills `rect.width`. */
	wrapTolerance: number
	underlineOffset: number
	underlineThickness: number
	/**
	 * Draw one continuous rule under a blank that runs across several words,
	 * instead of one segment per word. owner-reference.pdf draws the date as a
	 * single 134.74pt line; v11 sets this, earlier layouts do not.
	 */
	mergeUnderline?: boolean
}

const encodable = sanitizeWinAnsi

type ClauseRun = { text: string; font: PDFFont; underline: boolean }

/**
 * Break a clause paragraph into lines that fit `room` at `size`.
 *
 * A line may only break after a space, so "2026" and the comma after it stay
 * together even though they come from different segments.
 */
export function wrapClauseParagraph(
	segments: ClauseSegment[],
	fonts: { regular: PDFFont; bold: PDFFont },
	size: number,
	room: number
): ClauseRun[][][] {
	const words: ClauseRun[][] = []
	let word: ClauseRun[] = []
	for (const segment of segments) {
		const font = segment.bold ? fonts.bold : fonts.regular
		const text = encodable(segment.text, font)
		for (const piece of text.split(/(?<= )/)) {
			if (!piece) continue
			word.push({ text: piece, font, underline: Boolean(segment.underline) })
			if (piece.endsWith(" ")) {
				words.push(word)
				word = []
			}
		}
	}
	if (word.length > 0) words.push(word)

	const widthOf = (runs: ClauseRun[], trimEnd: boolean) =>
		runs.reduce((sum, run, index) => {
			const text = trimEnd && index === runs.length - 1 ? run.text.trimEnd() : run.text
			return sum + run.font.widthOfTextAtSize(text, size)
		}, 0)

	const lines: ClauseRun[][][] = []
	let line: ClauseRun[][] = []
	for (const candidate of words) {
		const next = [...line, candidate]
		if (line.length > 0 && widthOf(next.flat(), true) > room) {
			lines.push(line)
			line = [candidate]
		} else {
			line = next
		}
	}
	if (line.length > 0) lines.push(line)
	return lines
}

/**
 * Clause paragraphs set justified into `rect`, shrinking rather than
 * overflowing. The engine behind {@link drawClauseBody} and
 * {@link drawClauseSections}; v8's budget spreads v7's, so both set the same
 * type on the same leading.
 */
export function drawClauseParagraphs(
	page: PDFPage,
	rect: Rect,
	paragraphs: ClauseSegment[][],
	fonts: ClauseFaces,
	metrics?: ClauseMetrics
): void {
	const faces = {
		regular: fonts.serifRegular ?? fonts.regular,
		bold: fonts.serifBold ?? fonts.bold,
	}
	const budget = CERTIFICATE_V7
	const set: ClauseMetrics = metrics ?? {
		size: budget.clauseSize,
		leading: budget.clauseLeading,
		paragraphGap: budget.clauseParagraphGap,
		wrapTolerance: 0,
		underlineOffset: 1.6,
		underlineThickness: 0.6,
	}
	const room = rect.width + set.wrapTolerance

	let size: number = set.size
	let leading: number = set.leading
	let laidOut = paragraphs.map(p => wrapClauseParagraph(p, faces, size, room))
	const heightOf = (lines: number) =>
		size + (lines - 1) * leading + (paragraphs.length - 1) * set.paragraphGap
	while (heightOf(laidOut.flat().length) > rect.height && size > 6) {
		size -= 0.5
		leading = size * (set.leading / set.size)
		laidOut = paragraphs.map(p => wrapClauseParagraph(p, faces, size, room))
	}

	let baseline = rect.y + rect.height - size
	laidOut.forEach(lines => {
		lines.forEach((words, index) => {
			const last = index === lines.length - 1
			const runs = words.flat()
			const natural = runs.reduce(
				(sum, run, i) =>
					sum +
					run.font.widthOfTextAtSize(i === runs.length - 1 ? run.text.trimEnd() : run.text, size),
				0
			)
			const extra = last || words.length < 2 ? 0 : (rect.width - natural) / (words.length - 1)

			let x = rect.x
			// An open rule, extended while the next underlined piece starts where
			// it ends and drawn when it does not (merging layouts only).
			let open: { start: number; end: number } | null = null
			const ruleY = baseline - set.underlineOffset
			const flush = () => {
				if (!open) return
				page.drawLine({
					start: { x: open.start, y: ruleY },
					end: { x: open.end, y: ruleY },
					thickness: set.underlineThickness,
					color: VALUE_INK,
				})
				open = null
			}
			words.forEach((word, wordIndex) => {
				word.forEach((run, runIndex) => {
					const isLineEnd = wordIndex === words.length - 1 && runIndex === word.length - 1
					const text = isLineEnd ? run.text.trimEnd() : run.text
					if (text) page.drawText(text, { x, y: baseline, size, font: run.font, color: VALUE_INK })
					const width = run.font.widthOfTextAtSize(text, size)
					if (run.underline) {
						// The rule runs under the visible glyphs, and across the
						// space only when the blank continues after it.
						const nextRun = word[runIndex + 1] ?? words[wordIndex + 1]?.[0]
						const ruled = nextRun?.underline
							? width + (runIndex === word.length - 1 ? extra : 0)
							: run.font.widthOfTextAtSize(text.trimEnd(), size)
						if (set.mergeUnderline) {
							if (open && Math.abs(open.end - x) < 1e-6) open.end = x + ruled
							else {
								flush()
								open = { start: x, end: x + ruled }
							}
						} else {
							page.drawLine({
								start: { x, y: ruleY },
								end: { x: x + ruled, y: ruleY },
								thickness: set.underlineThickness,
								color: VALUE_INK,
							})
						}
					} else if (open) flush()
					x += width
				})
				x += extra
			})
			flush()
			baseline -= leading
		})
		baseline -= set.paragraphGap
	})
}
