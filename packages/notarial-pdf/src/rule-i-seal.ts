import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { rgb, type PDFFont, type PDFPage } from "pdf-lib"

import { type Rect } from "./certificate-layout.js"
import { NotarialRenderError } from "./errors.js"
import { FRAME_MARGIN, SEAL_CARD_BOTTOM } from "./frame-geometry.js"
import { drawQrCode } from "./stamp-verification.js"

/**
 * Rule I §4(h) electronic notarial seal.
 *
 * The box is 3.0 in × 1.5 in. A PDF point is 1/72 in, so that is 216 × 108 pt,
 * and it is drawn at that size on every page that carries it — the per-page
 * card and the certificate — with no page-scale applied.
 *
 * The type is the Times family at 12 pt via `StandardFonts.TimesRoman`.
 * FEAT-017 embeds a real Times file later; this is the standard font until then.
 *
 * A long name shrinks in half-point steps and then wraps. It is never set
 * smaller than {@link RULE_I_SEAL_MIN_FONT_PT}. The two required literals and
 * the roll line stay at 12 pt and wrap instead of shrinking.
 */
export const RULE_I_SEAL_WIDTH_PT = 216
export const RULE_I_SEAL_HEIGHT_PT = 108
export const RULE_I_SEAL_FONT_PT = 12
/**
 * Smallest size the ENP name may be set at.
 *
 * Below 12 pt the name is still Times, stepped down by 0.5 pt until it fits
 * the text column. At this floor it wraps onto more lines, and a single word
 * wider than the column is split. Nothing in the seal is drawn smaller.
 */
export const RULE_I_SEAL_MIN_FONT_PT = 8

const PAD = 6
/** Wide enough to decode, narrow enough that the 12 pt literals fit one line. */
const QR_SIZE = 60
/** Text column between the left pad and the QR. 216 − 6 − 60 − 6 − 6. */
export const RULE_I_SEAL_TEXT_WIDTH_PT = RULE_I_SEAL_WIDTH_PT - PAD - QR_SIZE - PAD - PAD
/**
 * Smallest page that keeps the 216 × 108 seal inside the frame margin.
 *
 * Width is the left margin, the seal, and the right margin. Height is the
 * bottom clearance the legacy card uses, the seal, and the same margin above
 * it. The seal is not scaled down to pass a smaller page.
 */
export const RULE_I_SEAL_MIN_PAGE_WIDTH_PT = FRAME_MARGIN + RULE_I_SEAL_WIDTH_PT + FRAME_MARGIN
export const RULE_I_SEAL_MIN_PAGE_HEIGHT_PT =
	SEAL_CARD_BOTTOM + RULE_I_SEAL_HEIGHT_PT + FRAME_MARGIN
const INK = rgb(0.08, 0.09, 0.11)
const PAPER = rgb(1, 1, 1)
const RULE = rgb(0.15, 0.16, 0.18)

export type RuleISealContent = {
	/** Host-supplied ENP name. Encoded in the QR as given. */
	fullName: string
	/** Host-supplied roll number, without the "Roll of Attorneys No." prefix. */
	rollNumber: string
	/**
	 * Act verification URL or code. Encoded with the name and roll so a scan
	 * carries the host's information, not only a bare link.
	 */
	verification: string
	/**
	 * Painted name. The certificate prints capitals, matching the identity
	 * line it replaces; the per-page card prints the name as supplied.
	 * The QR always carries {@link fullName}.
	 */
	displayName?: string
}

/** The QR payload: ENP name, roll number, and the act's verification URL or code. */
export function ruleISealQrText(
	content: Pick<RuleISealContent, "fullName" | "rollNumber" | "verification">
): string {
	return `${content.fullName}\n${content.rollNumber}\n${content.verification}`
}

/** The QR square inside a Rule I seal box. Same geometry the painter uses. */
export function ruleISealQrBox(seal: Rect): Rect {
	return {
		x: seal.x + seal.width - PAD - QR_SIZE,
		y: seal.y + (seal.height - QR_SIZE) / 2,
		width: QR_SIZE,
		height: QR_SIZE,
	}
}

/**
 * Where the per-page card sits.
 *
 * Bottom edge on the same baseline as the legacy card, right edge one frame
 * margin in from the page edge. The size is the Rule I box, not the legacy
 * 230 × 58 card, and it is not multiplied by the page scale.
 */
export function ruleIPageSealBox(pageWidth: number): Rect {
	return {
		x: pageWidth - FRAME_MARGIN - RULE_I_SEAL_WIDTH_PT,
		y: SEAL_CARD_BOTTOM,
		width: RULE_I_SEAL_WIDTH_PT,
		height: RULE_I_SEAL_HEIGHT_PT,
	}
}

/** Anything that can measure Times widths. A pdf-lib font, or the standard-font metrics. */
export type SealTextFont = { widthOfTextAtSize(text: string, size: number): number }

/**
 * Name lines for the seal.
 *
 * Shrink from 12 pt toward {@link RULE_I_SEAL_MIN_FONT_PT} while the whole
 * name fits on one line. At the floor, wrap. Never returns a size below the floor.
 * Does not decide whether the lines fit in the box — {@link planRuleISeal} does.
 */
export function layoutRuleISealName(
	name: string,
	font: SealTextFont,
	maxWidth: number
): { size: number; lines: string[] } {
	let size = RULE_I_SEAL_FONT_PT
	while (size > RULE_I_SEAL_MIN_FONT_PT && font.widthOfTextAtSize(name, size) > maxWidth) {
		size = Math.round((size - 0.5) * 10) / 10
	}
	if (font.widthOfTextAtSize(name, size) <= maxWidth) return { size, lines: [name] }
	return {
		size: RULE_I_SEAL_MIN_FONT_PT,
		lines: wrapAt(name, font, RULE_I_SEAL_MIN_FONT_PT, maxWidth),
	}
}

/**
 * Times-Roman widths without opening a PDF.
 *
 * The host must be able to refuse a name before `PDFDocument.create`. The
 * embedder is the same metric table pdf-lib uses when it later draws the seal,
 * so a name that passes here does not overflow when it is painted.
 */
export function ruleISealFont(): SealTextFont {
	const anchor = timesFontAnchor()
	const require = createRequire(anchor)
	const embedder = require("pdf-lib/cjs/core/embedders/StandardFontEmbedder").default as {
		for(name: string): SealTextFont
	}
	return embedder.for("Times-Roman")
}

function timesFontAnchor(): string {
	if (typeof __dirname === "string") return join(__dirname, "rule-i-seal.js")
	const starts = [process.cwd(), dirname(process.argv[1] ?? process.cwd())]
	for (const start of starts) {
		let dir = start
		for (let hop = 0; hop < 8; hop++) {
			const candidate = join(dir, "node_modules", "pdf-lib", "package.json")
			if (existsSync(candidate)) return candidate
			const parent = dirname(dir)
			if (parent === dir) break
			dir = parent
		}
	}
	return join(process.cwd(), "package.json")
}

export type RuleISealPlan = {
	textWidth: number
	nameSize: number
	nameLines: string[]
	/** Baselines of the name, measured up from the box bottom. Every line is included. */
	nameBaselines: number[]
	fixedLines: string[]
	fixedBaselines: number[]
}

/**
 * The seal's text, measured before anything is painted.
 *
 * The name shrinks, then wraps, including an unbroken word wider than the
 * column. The roll line and the two literals stay at 12 pt. When the whole
 * name does not fit above that band at {@link RULE_I_SEAL_MIN_FONT_PT}, this
 * throws {@link NotarialRenderError} `SEAL_NAME_TOO_LONG` and draws nothing.
 */
export function planRuleISeal(content: RuleISealContent, font: SealTextFont): RuleISealPlan {
	const textWidth = RULE_I_SEAL_TEXT_WIDTH_PT
	const fixedLeading = RULE_I_SEAL_FONT_PT + 1
	const fixedLines = [
		...wrapAt(`Roll of Attorneys No. ${content.rollNumber}`, font, RULE_I_SEAL_FONT_PT, textWidth),
		...wrapAt("Electronic Notary Public", font, RULE_I_SEAL_FONT_PT, textWidth),
		...wrapAt("Republic of the Philippines", font, RULE_I_SEAL_FONT_PT, textWidth),
	]
	for (const line of fixedLines) {
		if (font.widthOfTextAtSize(line, RULE_I_SEAL_FONT_PT) > textWidth + 0.01) {
			throw sealNameTooLong()
		}
	}
	const fixedTop = PAD + (fixedLines.length - 1) * fixedLeading
	const minNameBaseline = fixedTop + fixedLeading
	const painted = content.displayName?.trim() ? content.displayName : content.fullName
	const name = layoutRuleISealName(painted, font, textWidth)
	const step = name.size + 1
	const nameBaselines: number[] = []
	let baseline = RULE_I_SEAL_HEIGHT_PT - PAD - name.size
	for (const line of name.lines) {
		if (font.widthOfTextAtSize(line, name.size) > textWidth + 0.01) throw sealNameTooLong()
		if (baseline < minNameBaseline - 0.01) throw sealNameTooLong()
		nameBaselines.push(baseline)
		baseline -= step
	}
	const fixedBaselines = fixedLines.map((_line, index) => fixedTop - index * fixedLeading)
	return {
		textWidth,
		nameSize: name.size,
		nameLines: name.lines,
		nameBaselines,
		fixedLines,
		fixedBaselines,
	}
}

function sealNameTooLong(): NotarialRenderError {
	return new NotarialRenderError(
		`SEAL_NAME_TOO_LONG: the ENP name does not fit in the ${RULE_I_SEAL_WIDTH_PT} by ${RULE_I_SEAL_HEIGHT_PT} pt Rule I seal at ${RULE_I_SEAL_MIN_FONT_PT} pt.`,
		{ code: "SEAL_NAME_TOO_LONG" }
	)
}

/**
 * Refuse a name that either surface would have to clip.
 *
 * The certificate paints capitals and the per-page card paints the name as
 * supplied. Both are measured. If either does not fit, both surfaces throw,
 * so the same name cannot succeed on one and lose its tail on the other.
 */
export function assertRuleISealText(
	input: { fullName: string; rollNumber: string },
	font: SealTextFont = ruleISealFont()
): void {
	const names = [
		...new Set(
			[input.fullName, input.fullName.toUpperCase()].filter(name => name.trim().length > 0)
		),
	]
	for (const displayName of names) {
		planRuleISeal(
			{ fullName: input.fullName, rollNumber: input.rollNumber, verification: "", displayName },
			font
		)
	}
}

/** The 216 × 108 seal must sit inside the frame margin. It is never scaled. */
export function assertRuleISealPage(pageWidth: number, pageHeight: number): void {
	if (
		pageWidth + 0.01 < RULE_I_SEAL_MIN_PAGE_WIDTH_PT ||
		pageHeight + 0.01 < RULE_I_SEAL_MIN_PAGE_HEIGHT_PT
	) {
		throw new NotarialRenderError(
			`SEAL_PAGE_TOO_SMALL: a Rule I seal is ${RULE_I_SEAL_WIDTH_PT} by ${RULE_I_SEAL_HEIGHT_PT} pt and needs a page of at least ${RULE_I_SEAL_MIN_PAGE_WIDTH_PT} by ${RULE_I_SEAL_MIN_PAGE_HEIGHT_PT} pt.`,
			{ code: "SEAL_PAGE_TOO_SMALL" }
		)
	}
}

function wrapAt(text: string, font: SealTextFont, size: number, maxWidth: number): string[] {
	const lines: string[] = []
	let current = ""
	const push = (word: string) => {
		const next = current ? `${current} ${word}` : word
		if (font.widthOfTextAtSize(next, size) <= maxWidth) {
			current = next
			return
		}
		if (current) lines.push(current)
		if (font.widthOfTextAtSize(word, size) <= maxWidth) {
			current = word
			return
		}
		// One word wider than the column. Split it so the line stays inside
		// the box without going below the minimum size.
		let piece = ""
		for (const char of word) {
			const grown = piece + char
			if (font.widthOfTextAtSize(grown, size) <= maxWidth) piece = grown
			else {
				if (piece) lines.push(piece)
				piece = char
			}
		}
		current = piece
	}
	for (const word of text.split(/\s+/).filter(Boolean)) push(word)
	if (current) lines.push(current)
	return lines.length > 0 ? lines : [text]
}

/**
 * Draw the Rule I seal into `box`, which must be 216 × 108 pt.
 *
 * `content` null draws only the box — the empty card on an unclaimed jurat.
 */
export function drawRuleIElectronicSeal(
	page: PDFPage,
	font: PDFFont | null,
	box: Rect,
	content: RuleISealContent | null
): void {
	const { width: pageWidth, height: pageHeight } = page.getSize()
	if (
		box.x < -0.01 ||
		box.y < -0.01 ||
		box.x + box.width > pageWidth + 0.01 ||
		box.y + box.height > pageHeight + 0.01
	) {
		assertRuleISealPage(pageWidth, pageHeight)
	}
	// Measure before the box is painted, so a page never keeps a seal whose
	// name was clipped to make the 12 pt lines fit.
	const plan = content && font && content.fullName ? planRuleISeal(content, font) : null

	page.drawRectangle({
		x: box.x,
		y: box.y,
		width: box.width,
		height: box.height,
		color: PAPER,
		borderColor: RULE,
		borderWidth: 0.8,
	})
	if (!plan || !font || !content) return

	const textX = box.x + PAD
	const qr = ruleISealQrBox(box)
	plan.fixedBaselines.forEach((baseline, index) => {
		page.drawText(plan.fixedLines[index] ?? "", {
			x: textX,
			y: box.y + baseline,
			size: RULE_I_SEAL_FONT_PT,
			font,
			color: INK,
		})
	})
	plan.nameBaselines.forEach((baseline, index) => {
		page.drawText(plan.nameLines[index] ?? "", {
			x: textX,
			y: box.y + baseline,
			size: plan.nameSize,
			font,
			color: INK,
		})
	})
	drawQrCode(page, ruleISealQrText(content), { x: qr.x, y: qr.y, size: qr.width })
}

/** Roll number from the certificate's "Roll of Attorneys No. …" line. */
export function rollNumberFromSealLines(lines: readonly string[]): string {
	const prefix = "Roll of Attorneys No. "
	const line = lines.find(entry => entry.startsWith(prefix))
	return line ? line.slice(prefix.length) : ""
}
