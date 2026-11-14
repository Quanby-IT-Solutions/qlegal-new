import {
	concatTransformationMatrix,
	popGraphicsState,
	pushGraphicsState,
	rgb,
	StandardFonts,
	type PDFDocument,
	type PDFFont,
	type PDFImage,
	type PDFPage,
} from "pdf-lib"
import QRCode from "qrcode"

import { loadNotarialAssets } from "./assets.js"
import { CERTIFICATE_REFERENCE_LAYOUT_VERSION } from "./certificate-layout.js"
import { MIN_FRAME_SCALE, notarialFrameScale } from "./frame-geometry.js"
import {
	contentPieces,
	mapVisualRect,
	pageFrameView,
	rectsOverlap,
	type PageFrameView,
	type UserRect,
} from "./frame-placement.js"
import { embedNotarialLogos } from "./render-frame.js"
import { drawQrCode } from "./stamp-verification.js"

/**
 * Geometry measured from `owner-reference.pdf` (A4).
 *
 * Page 1 is the uploaded document. Page 2 is the certificate. Positions are
 * PDF user space (origin at the bottom left), taken from the content stream
 * with pdfplumber, not from the preview crops.
 *
 * Header logos, both pages, are 600×150 images drawn 133.228 × 33.307pt.
 * Page 1 (595.92×842.88, the uploaded document) draws them at top 25.866,
 * left 25.512, and the right logo ends 25.512 from the right edge. Page 2 (the
 * certificate, 595×841) draws them at top 17.758, left 26.262, right 25.986.
 * The two bands are different, so `documentHeader*` and `header*` are kept
 * apart and `referenceHeaderLayout` takes the band as an argument.
 * The official assets are not that canvas: NotarioPH is 569×149 and Quanby
 * Legal is 600×222. They are drawn at the measured height, aspect preserved,
 * flush with the measured left and right margins, so neither logo is stretched.
 *
 * The footer card is one raster on page 1 (object 37, 859×239, placed at
 * x 355.877, y 50.504, 214.531 × 59.528; size is kept, the position moved to
 * the page corner, `CARD_CORNER_MARGIN` in, by the owner's follow-up). Its border is rgb(38,38,38) and
 * its text is rgb(64,64,64). The seal, the text column and the QR are the
 * non-white regions of that raster, as fractions of the card.
 *
 * Page labels on both pages are Helvetica 6pt, baseline 36, rgb(0.13,0.13,0.13).
 * The certificate rule is y=53, x 25.512–569.488, 0.5pt, rgb(0.2,0.2,0.2).
 * The certificate does not carry the footer card.
 */
/**
 * The single margin, in points, between the seal card's outer edge and the
 * visible page's right and bottom edges. It is applied in displayed space (the
 * page's effective box with /Rotate applied), so it is the same 6pt on both
 * edges for every size, orientation, rotation and CropBox offset. It is
 * absolute, not scaled with the page.
 */
export const CARD_CORNER_MARGIN = 6

/**
 * Clear space, in points, between the right end of 'Page X of N' and the left
 * edge of the seal card when a narrow page makes them share a row.
 */
export const CARD_LABEL_GAP = 6

/**
 * The smallest the card may be drawn relative to the reference card (1 =
 * 214.531 x 59.528). On a page too narrow to hold it at this size beside the
 * centred label, it is skipped and reported rather than overlapped.
 */
export const MIN_CARD_SCALE = 0.5

export const REFERENCE_FRAME = {
	headerHeight: 33.307087,
	headerTop: 17.757874,
	headerLeft: 26.261811,
	headerRight: 25.986221,
	/** Page 1 of owner-reference.pdf, re-measured: image top 25.8661pt. */
	documentHeaderTop: 25.866142,
	/** Page 1: left 25.5118, and 595.92 − 570.4082 = 25.5118 on the right. */
	documentHeaderLeft: 25.511811,
	documentHeaderRight: 25.511811,
	labelSize: 6,
	labelBaseline: 36,
	cardWidth: 214.5311928,
	cardHeight: 59.52755905511811,
	/**
	 * Owner follow-up (QUA-561, QUA-567): the card sits in the bottom-right
	 * corner of the visible page with an equal margin right and bottom. The
	 * reference had 25.51 right and 50.50 bottom. Flush (0) lost the border in
	 * viewers that crop at the page edge, so it is `CARD_CORNER_MARGIN`.
	 */
	cardRight: CARD_CORNER_MARGIN,
	cardBottom: CARD_CORNER_MARGIN,
	cardBorder: 0.5,
	ruleY: 53,
	ruleInset: 25.511811023622047,
	ruleThickness: 0.5,
	seal: { x: 30 / 859, top: 45 / 239, w: 148 / 859, h: 149 / 239 },
	qr: { x: 706 / 859, top: 59 / 239, w: 121 / 859, h: 121 / 239 },
	/** The gap between the seal's ink and the QR, where the four lines sit. */
	textX: 178 / 859,
	textW: (706 - 178) / 859,
	nameSize: 8,
	lineSize: 6.5,
	/**
	 * Name baseline and the gap down to each following line, as fractions of
	 * the card height. Measured on the card raster: the name's ink (no
	 * descenders) ends at row 83 of 239, and the three lines start 36px apart.
	 */
	nameBaselineFromTop: 83 / 239,
	lineGap: 36 / 239,
} as const

/** The blue microsite box on reference page 2. */
export const REFERENCE_SC_PORTALS = {
	width: 202.3,
	height: 22,
	bottom: 28,
	right: 25.511811023622047,
	borderWidth: 1,
	labelSize: 5.5,
	/** Baseline, measured up from the box bottom. Reference baseline 40.32. */
	labelBaseline: 12.32,
	/** Reference baseline 32.4. */
	urlBaseline: 4.4,
	/** Reference underline y=31.4. */
	underline: 3.4,
	underlineWidth: 0.3,
} as const

const LABEL_INK = rgb(0.13, 0.13, 0.13)
const CARD_INK = rgb(64 / 255, 64 / 255, 64 / 255)
const CARD_RULE = rgb(38 / 255, 38 / 255, 38 / 255)
const RULE_INK = rgb(0.2, 0.2, 0.2)
const PAPER = rgb(1, 1, 1)
const SC_BORDER = rgb(0.12, 0.39, 0.98)
const SC_INK = rgb(0.4, 0.4, 0.4)

const LOGO_FLOOR = REFERENCE_FRAME.headerHeight * MIN_FRAME_SCALE * 0.9

/** Why a part of the frame was left off a page. Stable: clients may switch on it. */
export type FrameSkipCode = "COVERS_CONTENT" | "PAGE_TOO_SMALL" | "OVERLAPS_PAGE_LABEL"

export type FrameMarginSkip = {
	/** 1-based page number. */
	pageNumber: number
	part: "header" | "footer" | "page"
	reason: string
	code: FrameSkipCode
}

/** A skip as the ENP is told about it (QUA-630): where, why, and a sentence to show. */
export type FrameSkipReport = FrameMarginSkip & { message: string }

const FRAME_PART_NAME = {
	header: "The Notario.PH header",
	footer: "The seal card",
	page: "The “Page X of N” label",
} as const

const FRAME_SKIP_WHY: Record<FrameSkipCode, (part: FrameMarginSkip["part"]) => string> = {
	COVERS_CONTENT: part =>
		part === "footer"
			? "it would cover content in the bottom-right corner of the page"
			: part === "header"
				? "it would cover content at the top of the page"
				: "it would cover content at the bottom of the page",
	// The QUA-567 rule: the card is sized to the page, and a page too narrow for the
	// smallest card (beside the page label) gets none.
	PAGE_TOO_SMALL: () => "the page is too small to hold it",
	OVERLAPS_PAGE_LABEL: () => "it would overlap the page label",
}

/**
 * One plain sentence per skipped part, for the preview, the plot screen and Complete. The
 * seal card, header and label are never moved or shrunk to avoid content: they are left off
 * and reported (the owner decides later whether that should change).
 */
export function describeFrameSkips(skips: readonly FrameMarginSkip[]): FrameSkipReport[] {
	return skips.map(skip => ({
		...skip,
		message: `Page ${skip.pageNumber}: ${FRAME_PART_NAME[skip.part]} was left off because ${FRAME_SKIP_WHY[skip.code](skip.part)}.`,
	}))
}

export type DocumentPageStamp = {
	layoutVersion: number | null
	notary: { name: string; rollNumber: string } | null
	/**
	 * What the seal card's QR encodes: the ENP commission status page, built
	 * by {@link enpCommissionVerifyUrl}. Empty draws no QR rather than a QR
	 * that points somewhere else.
	 */
	commissionUrl: string
	totalPages: number
	certificatePages: number
}

type LogoBox = { x: number; y: number; width: number; height: number }

/** Which of the reference's two header bands: page 2 or page 1. */
export type ReferenceHeaderBand = "certificate" | "document"

/**
 * The v11 header band. The certificate (reference page 2) and every uploaded
 * page (reference page 1) use the same logo size but different margins.
 *
 * Height and margins are the reference's. Width follows each asset's aspect.
 */
export function referenceHeaderLayout(
	pageWidth: number,
	pageHeight: number,
	left: { width: number; height: number },
	right: { width: number; height: number },
	heightCap?: number,
	band: ReferenceHeaderBand = "certificate"
): { leftLogo: LogoBox; rightLogo: LogoBox } {
	const margins =
		band === "document"
			? {
					top: REFERENCE_FRAME.documentHeaderTop,
					left: REFERENCE_FRAME.documentHeaderLeft,
					right: REFERENCE_FRAME.documentHeaderRight,
				}
			: {
					top: REFERENCE_FRAME.headerTop,
					left: REFERENCE_FRAME.headerLeft,
					right: REFERENCE_FRAME.headerRight,
				}
	const scale = notarialFrameScale(pageWidth, pageHeight)
	let height = REFERENCE_FRAME.headerHeight * scale
	if (heightCap !== undefined) height = Math.min(height, heightCap)
	const top = margins.top * (height / REFERENCE_FRAME.headerHeight)
	const y = pageHeight - top - height
	const leftWidth = height * (left.width / left.height)
	const rightWidth = height * (right.width / right.height)
	const leftX = margins.left * (height / REFERENCE_FRAME.headerHeight)
	const rightX = pageWidth - margins.right * (height / REFERENCE_FRAME.headerHeight) - rightWidth
	return {
		leftLogo: { x: leftX, y, width: leftWidth, height },
		rightLogo: { x: rightX, y, width: rightWidth, height },
	}
}

/**
 * The ENP commission status URL the seal card's QR encodes. The reference
 * card carries `https://notario.ph/verify/enp-commission?commission=0771-25&roll=29395`.
 *
 * `appUrl` is any URL on the deployment's public app (the act's verify URL
 * works); only its origin is used, so it follows `NOTARIOPH_APP_URL`. Both
 * numbers come from the notary's profile and are URL-encoded. Returns "" when
 * the origin or either number is missing, so the card draws no QR instead of
 * a QR that cannot be looked up.
 */
export function enpCommissionVerifyUrl(
	appUrl: string,
	commissionNumber: string,
	rollNumber: string
): string {
	const commission = commissionNumber.trim()
	const roll = rollNumber.trim()
	if (!commission || !roll) return ""
	let origin: string
	try {
		origin = new URL(appUrl.trim()).origin
	} catch {
		return ""
	}
	if (origin === "null") return ""
	return `${origin}/verify/enp-commission?commission=${encodeURIComponent(commission)}&roll=${encodeURIComponent(roll)}`
}

/**
 * The seal card's OUTER rectangle in displayed space: `CARD_CORNER_MARGIN`
 * (6pt) in from the visible page's right and bottom edges. Displayed space is the page's own
 * effective box (CropBox, else MediaBox) with /Rotate applied (`pageFrameView`),
 * so the same numbers land on the visible corner for every size, orientation,
 * rotation and CropBox offset once the view's matrix maps them back.
 *
 * With `labelRight` (the right end of the centred 'Page X of N'), a page too
 * narrow to hold the card at its page scale beside the label gets a smaller
 * card, down to MIN_CARD_SCALE; below that there is no card (null).
 */
export function referenceDocumentCard(
	pageWidth: number,
	pageHeight: number,
	labelRight?: number
): UserRect | null {
	let scale = notarialFrameScale(pageWidth, pageHeight)
	if (labelRight !== undefined) {
		// 'Page X of N' stays centred. On a narrow page the card shrinks (never
		// below MIN_CARD_SCALE of the reference) so it clears the label's right
		// end by CARD_LABEL_GAP, instead of the label moving or the two overlapping.
		const room = pageWidth - REFERENCE_FRAME.cardRight - labelRight - CARD_LABEL_GAP
		const fit = room / REFERENCE_FRAME.cardWidth
		if (fit < scale) {
			if (fit < MIN_CARD_SCALE) return null
			scale = fit
		}
	}
	const width = REFERENCE_FRAME.cardWidth * scale
	const height = REFERENCE_FRAME.cardHeight * scale
	const x = pageWidth - REFERENCE_FRAME.cardRight - width
	const y = REFERENCE_FRAME.cardBottom
	if (x < 0 || y < 0 || x + width > pageWidth + 0.5 || y + height > pageHeight + 0.5) return null
	return { x, y, width, height }
}

/**
 * The path the card border is stroked on. A stroke is centred on its path, so
 * a path on the page edge loses half its width off the page. The path is
 * inset by half the border width on every side: the outer edge of the stroke
 * is then exactly the card's outer rectangle, on the corner, fully visible.
 */
export function referenceCardBorderPath(card: UserRect): UserRect & { borderWidth: number } {
	const borderWidth = REFERENCE_FRAME.cardBorder * (card.width / REFERENCE_FRAME.cardWidth)
	const half = borderWidth / 2
	return {
		x: card.x + half,
		y: card.y + half,
		width: card.width - borderWidth,
		height: card.height - borderWidth,
		borderWidth,
	}
}

/**
 * Logos and the seal card on every uploaded page. Nothing from the card on
 * the certificate, which already has its header and its microsite box.
 *
 * Only v11 draws anything: v10 and earlier draw nothing. A page with no free margin keeps its content:
 * logos shrink down to the existing frame floor, and anything that would
 * still cover ink is skipped and reported. The card is never shrunk below
 * the reference size for that page scale.
 */
export async function stampNotarialDocumentPages(
	pdf: PDFDocument,
	input: DocumentPageStamp
): Promise<FrameMarginSkip[]> {
	// v11 only. v10 is frozen at the pages it was composed with (4759584), so
	// a v10 package leaves every uploaded page exactly as the owner sent it.
	if (input.layoutVersion !== CERTIFICATE_REFERENCE_LAYOUT_VERSION) return []

	const assets = loadNotarialAssets()
	const logos = await embedNotarialLogos(pdf, "reference")
	const court = await pdf.embedPng(assets.supremeCourtSeal)
	const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const pages = pdf.getPages()
	const firstCertificate = pages.length - input.certificatePages
	const skips: FrameMarginSkip[] = []

	pages.forEach((page, index) => {
		const certificate = index >= firstCertificate
		drawStampedPage(page, index, certificate, skips, {
			logos,
			court,
			helvetica,
			bold,
			notary: input.notary,
			commissionUrl: input.commissionUrl,
			totalPages: input.totalPages,
		})
	})
	return skips
}

type StampDraw = {
	logos: { notario: PDFImage; quanby: PDFImage }
	court: PDFImage
	helvetica: PDFFont
	bold: PDFFont
	notary: { name: string; rollNumber: string } | null
	commissionUrl: string
	totalPages: number
}

function drawStampedPage(
	page: PDFPage,
	index: number,
	certificate: boolean,
	skips: FrameMarginSkip[],
	drawn: StampDraw
) {
	const view = pageFrameView(page)
	const paint = () => {
		if (certificate) {
			drawCertificateFooter(page, index, drawn, skips, view)
			return
		}
		drawDocumentPage(page, index, drawn, skips, view)
	}
	if (view.identity) {
		paint()
		return
	}
	const [a, b, c, d, e, f] = view.matrix
	page.pushOperators(pushGraphicsState(), concatTransformationMatrix(a, b, c, d, e, f))
	paint()
	page.pushOperators(popGraphicsState())
}

function drawDocumentPage(
	page: PDFPage,
	index: number,
	drawn: StampDraw,
	skips: FrameMarginSkip[],
	view: ReturnType<typeof pageFrameView>
) {
	const width = view.visualWidth
	const height = view.visualHeight
	const content = contentPieces(page)
	const header = headerClearOf(width, height, drawn.logos, content, view)
	if (!header) {
		skips.push({
			pageNumber: index + 1,
			part: "header",
			reason: "header would cover document content",
			code: "COVERS_CONTENT",
		})
	} else {
		page.drawImage(drawn.logos.notario, header.leftLogo)
		page.drawImage(drawn.logos.quanby, header.rightLogo)
	}

	const label = pageLabelBox(index, drawn, view).rect
	const card = referenceDocumentCard(width, height, label.x + label.width)
	if (!card) {
		skips.push({
			pageNumber: index + 1,
			part: "footer",
			reason: "page cannot hold the notarial frame",
			code: "PAGE_TOO_SMALL",
		})
	} else if (hitsContent(card, content, view)) {
		skips.push({
			pageNumber: index + 1,
			part: "footer",
			reason: "footer seal card would cover document content",
			code: "COVERS_CONTENT",
		})
	} else if (overlaps(card, label)) {
		// Defensive: referenceDocumentCard already clears the label.
		skips.push({
			pageNumber: index + 1,
			part: "footer",
			reason: "footer seal card would overlap the page label",
			code: "OVERLAPS_PAGE_LABEL",
		})
	} else {
		drawSealCard(page, card, drawn)
	}

	drawPageLabel(page, index, drawn, skips, view, content)
}

function drawCertificateFooter(
	page: PDFPage,
	index: number,
	drawn: StampDraw,
	skips: FrameMarginSkip[],
	view: ReturnType<typeof pageFrameView>
) {
	const scale = notarialFrameScale(view.visualWidth, view.visualHeight)
	const inset = REFERENCE_FRAME.ruleInset * scale
	const y = REFERENCE_FRAME.ruleY * scale
	if (y < view.visualHeight && inset * 2 < view.visualWidth) {
		page.drawLine({
			start: { x: inset, y },
			end: { x: view.visualWidth - inset, y },
			thickness: REFERENCE_FRAME.ruleThickness * scale,
			color: RULE_INK,
		})
	}
	drawPageLabel(page, index, drawn, skips, view, contentPieces(page))
}

/** 'Page X of N': centred, baseline 36 x scale. Shared with the card's collision check. */
function pageLabelBox(index: number, drawn: StampDraw, view: ReturnType<typeof pageFrameView>) {
	const scale = notarialFrameScale(view.visualWidth, view.visualHeight)
	const size = REFERENCE_FRAME.labelSize * scale
	const label = `Page ${index + 1} of ${drawn.totalPages}`
	const labelWidth = drawn.helvetica.widthOfTextAtSize(label, size)
	const x = (view.visualWidth - labelWidth) / 2
	const y = REFERENCE_FRAME.labelBaseline * scale
	return { label, size, x, y, rect: { x, y, width: labelWidth, height: size } }
}

function overlaps(a: UserRect, b: UserRect): boolean {
	return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

function drawPageLabel(
	page: PDFPage,
	index: number,
	drawn: StampDraw,
	skips: FrameMarginSkip[],
	view: ReturnType<typeof pageFrameView>,
	content: UserRect[]
) {
	const { label, size, x, y, rect } = pageLabelBox(index, drawn, view)
	if (y < 0 || x < 0) {
		skips.push({
			pageNumber: index + 1,
			part: "page",
			reason: "page cannot hold the notarial frame",
			code: "PAGE_TOO_SMALL",
		})
		return
	}
	if (hitsContent(rect, content, view)) {
		skips.push({
			pageNumber: index + 1,
			part: "page",
			reason: "page label would cover document content",
			code: "COVERS_CONTENT",
		})
		return
	}
	page.drawText(label, { x, y, size, font: drawn.helvetica, color: LABEL_INK })
}

function headerClearOf(
	pageWidth: number,
	pageHeight: number,
	logos: { notario: PDFImage; quanby: PDFImage },
	content: UserRect[],
	view: ReturnType<typeof pageFrameView>
): { leftLogo: LogoBox; rightLogo: LogoBox } | null {
	const left = { width: logos.notario.width, height: logos.notario.height }
	const right = { width: logos.quanby.width, height: logos.quanby.height }
	let cap = REFERENCE_FRAME.headerHeight * notarialFrameScale(pageWidth, pageHeight)
	let layout = referenceHeaderLayout(pageWidth, pageHeight, left, right, cap, "document")
	const hits = (box: LogoBox) => hitsContent(box, content, view)
	if (
		!hits(layout.leftLogo) &&
		!hits(layout.rightLogo) &&
		layout.leftLogo.x + layout.leftLogo.width <= layout.rightLogo.x
	) {
		return layout
	}
	while (cap > LOGO_FLOOR) {
		cap = Math.max(LOGO_FLOOR, cap * 0.85)
		layout = referenceHeaderLayout(pageWidth, pageHeight, left, right, cap, "document")
		const clear = !hits(layout.leftLogo) && !hits(layout.rightLogo)
		const apart = layout.leftLogo.x + layout.leftLogo.width <= layout.rightLogo.x
		if (clear && apart) return layout
		if (cap === LOGO_FLOOR) break
	}
	return null
}

function drawSealCard(page: PDFPage, card: UserRect, drawn: StampDraw) {
	const path = referenceCardBorderPath(card)
	page.drawRectangle({
		x: path.x,
		y: path.y,
		width: path.width,
		height: path.height,
		color: PAPER,
		borderColor: CARD_RULE,
		borderWidth: path.borderWidth,
	})
	if (!drawn.notary?.name.trim()) return

	const seal = slot(card, REFERENCE_FRAME.seal)
	fitImage(page, drawn.court, seal)
	if (drawn.commissionUrl.trim()) {
		const qr = slot(card, REFERENCE_FRAME.qr)
		// The measured box is the dark modules. drawQrCode keeps a two-module
		// quiet zone inside its box, so the box grows by that margin and the
		// modules stay on the measured rectangle.
		const span = Math.min(qr.width, qr.height)
		const modules = QRCode.create(drawn.commissionUrl, { errorCorrectionLevel: "M" }).modules.size
		const quiet = 2
		const boxSize = (span * (modules + quiet * 2)) / modules
		const pad = (boxSize - span) / 2
		drawQrCode(page, drawn.commissionUrl, { x: qr.x - pad, y: qr.y - pad, size: boxSize })
	}

	const scale = card.width / REFERENCE_FRAME.cardWidth
	const textX = card.x + card.width * REFERENCE_FRAME.textX
	const column = card.width * REFERENCE_FRAME.textW
	const nameSize = REFERENCE_FRAME.nameSize * scale
	const lineSize = REFERENCE_FRAME.lineSize * scale
	const lines = [
		`Roll of Attorneys No. ${drawn.notary.rollNumber}`,
		"Electronic Notary Public",
		"Republic of the Philippines",
	]
	const gap = card.height * REFERENCE_FRAME.lineGap
	const name = fitText(drawn.notary.name, drawn.bold, nameSize, column)
	let baseline = card.y + card.height * (1 - REFERENCE_FRAME.nameBaselineFromTop)
	const centred = (text: string, font: PDFFont, size: number) =>
		textX + Math.max(0, (column - font.widthOfTextAtSize(text, size)) / 2)
	page.drawText(name, {
		x: centred(name, drawn.bold, nameSize),
		y: baseline,
		size: nameSize,
		font: drawn.bold,
		color: CARD_INK,
	})
	for (const line of lines) {
		baseline -= gap
		const text = fitText(line, drawn.helvetica, lineSize, column)
		page.drawText(text, {
			x: centred(text, drawn.helvetica, lineSize),
			y: baseline,
			size: lineSize,
			font: drawn.helvetica,
			color: CARD_INK,
		})
	}
}

function hitsContent(visual: UserRect, content: UserRect[], view: PageFrameView): boolean {
	if (content.length === 0) return false
	const placed = mapVisualRect(visual, view.matrix)
	return content.some(piece => rectsOverlap(placed, piece))
}

function slot(card: UserRect, frac: { x: number; top: number; w: number; h: number }): UserRect {
	const width = card.width * frac.w
	const height = card.height * frac.h
	return {
		x: card.x + card.width * frac.x,
		y: card.y + card.height - card.height * frac.top - height,
		width,
		height,
	}
}

function fitImage(page: PDFPage, image: PDFImage, box: UserRect) {
	const aspect = image.width / image.height
	const boxAspect = box.width / box.height
	const width = aspect >= boxAspect ? box.width : box.height * aspect
	const height = aspect >= boxAspect ? box.width / aspect : box.height
	page.drawImage(image, {
		x: box.x + (box.width - width) / 2,
		y: box.y + (box.height - height) / 2,
		width,
		height,
	})
}

function fitText(text: string, font: PDFFont, size: number, maxWidth: number): string {
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
	let end = text.length
	while (end > 0) {
		const candidate = `${text.slice(0, end)}...`
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) return candidate
		end -= 1
	}
	return "..."
}

export const SC_PORTALS_URL = "https://sc.judiciary.gov.ph/accredited-enp-verification-portals"
export const SC_PORTALS_LABEL = "SC Microsite Page showing the ENP Verification Portals"

/** The reference page-2 microsite box. v10 only; earlier certificates keep their own. */
export async function drawReferenceScPortals(pdf: PDFDocument, page: PDFPage): Promise<void> {
	const { width: pageWidth } = page.getSize()
	const box = REFERENCE_SC_PORTALS
	const x = pageWidth - box.right - box.width
	const y = box.bottom
	page.drawRectangle({
		x,
		y,
		width: box.width,
		height: box.height,
		color: PAPER,
		borderColor: SC_BORDER,
		borderWidth: box.borderWidth,
	})
	const oblique = await pdf.embedFont(StandardFonts.HelveticaOblique)
	const regular = await pdf.embedFont(StandardFonts.Helvetica)
	const labelWidth = oblique.widthOfTextAtSize(SC_PORTALS_LABEL, box.labelSize)
	const urlWidth = regular.widthOfTextAtSize(SC_PORTALS_URL, box.labelSize)
	const labelX = x + (box.width - labelWidth) / 2
	const urlX = x + (box.width - urlWidth) / 2
	page.drawText(SC_PORTALS_LABEL, {
		x: labelX,
		y: y + box.labelBaseline,
		size: box.labelSize,
		font: oblique,
		color: SC_INK,
	})
	page.drawText(SC_PORTALS_URL, {
		x: urlX,
		y: y + box.urlBaseline,
		size: box.labelSize,
		font: regular,
		color: SC_INK,
	})
	page.drawLine({
		start: { x: urlX, y: y + box.underline },
		end: { x: urlX + urlWidth, y: y + box.underline },
		thickness: box.underlineWidth,
		color: SC_INK,
	})
}
