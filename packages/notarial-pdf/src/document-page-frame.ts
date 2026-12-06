import {
	concatTransformationMatrix,
	PDFDocument,
	popGraphicsState,
	pushGraphicsState,
	rgb,
	StandardFonts,
	type PDFFont,
	type PDFImage,
	type PDFPage,
} from "pdf-lib"
import QRCode from "qrcode"

import { loadNotarialAssets } from "./assets.js"
import { CERTIFICATE_REFERENCE_LAYOUT_VERSION } from "./certificate-layout.js"
import { MIN_FRAME_SCALE, notarialFrameScale } from "./frame-geometry.js"
import { mapVisualRect, pageFrameView, type UserRect } from "./frame-placement.js"
import { embedNotarialLogos } from "./render-frame.js"
import { embedSignature, sanitizeWinAnsi } from "./render-jurat.js"
import { drawLinkedQrCode } from "./stamp-verification.js"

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

/**
 * The JuanNotario footer note (owner-approved sample, `sample-affidavit-juannotario-footer.pdf`):
 * two lines on the left of every uploaded page's footer, never on the certificate. Printed only
 * when the client who requested the notarization registered through the JuanNotario page.
 */
export const JUANNOTARIO_FOOTER_NOTE = [
	"This document was processed and notarized through JuanNotario",
	"powered by JuanPay and NotarioPH Operated by QuanbyLegal",
] as const

/**
 * The PRC footer note, the PRC counterpart of {@link JUANNOTARIO_FOOTER_NOTE}: same two
 * lines, same placement, printed only when the requesting client registered through the PRC
 * page (the PRC QR, `/prc`). Credits NotarioPH only; no partnership claim with the PRC.
 */
export const PRC_FOOTER_NOTE = [
	"This document was processed and notarized through PRC",
	"Powered by NotarioPH, operated by Quanby Legal",
] as const

/**
 * The DFA footer note, the DFA counterpart of {@link JUANNOTARIO_FOOTER_NOTE}: same two
 * lines, same placement, printed only when the requesting client registered through the DFA
 * page (the DFA QR, `/dfa`). Credits NotarioPH only; no partnership claim with the DFA.
 */
export const DFA_FOOTER_NOTE = [
	"This document was processed and notarized through DFA",
	"Powered by NotarioPH, operated by Quanby Legal",
] as const

/**
 * Geometry of the footer note, from the approved sample (A4): Helvetica/Arial-metric 6pt,
 * rgb(39,39,39), 7.6pt leading, left edge 36pt (the body's left margin), the two lines centred
 * on the seal card's vertical middle. Scaled with the page like the rest of the frame.
 */
export const FOOTER_NOTE_FRAME = {
	left: 36,
	size: 6,
	leading: 7.6,
	/** Clear space, in points, kept between the note's right end and 'Page X of N'. */
	labelGap: CARD_LABEL_GAP,
	/** Below this font size the note is left off rather than printed unreadably small. */
	minSize: 3,
	/** Baseline offset of a line's visual middle, as a fraction of the font size (cap/x-height). */
	middleFromBaseline: 0.35,
} as const

const FOOTER_NOTE_INK = rgb(39 / 255, 39 / 255, 39 / 255)

const LABEL_INK = rgb(0.13, 0.13, 0.13)
const CARD_INK = rgb(64 / 255, 64 / 255, 64 / 255)
const CARD_RULE = rgb(38 / 255, 38 / 255, 38 / 255)
const RULE_INK = rgb(0.2, 0.2, 0.2)
const PAPER = rgb(1, 1, 1)
/** Seal card ink (border, court mark, name lines) — QR stays fully opaque for scanners. */
const SEAL_CARD_OPACITY = 0.72
const SC_BORDER = rgb(0.12, 0.39, 0.98)
const SC_INK = rgb(0.4, 0.4, 0.4)

const LOGO_FLOOR = REFERENCE_FRAME.headerHeight * MIN_FRAME_SCALE * 0.9

/**
 * Why a part of the frame was left off a page. Stable: clients may switch on it.
 *
 * Only the QUA-567 tiny-page rule remains. The owner's rule (QUA-630 round 2) is that the
 * header, the 'Page X of N' label and the seal card always show, over source ink, footer
 * rules and background images alike, so content overlap is no longer a reason to skip.
 */
export type FrameSkipCode = "PAGE_TOO_SMALL"

export type FrameMarginSkip = {
	/** 1-based page number. */
	pageNumber: number
	/** `ctcStamp`: the RON-236 "CERTIFIED TRUE COPY" stamp on a copied page. */
	part: "header" | "footer" | "page" | "ctcStamp"
	reason: string
	code: FrameSkipCode
}

/** A skip as the ENP is told about it (QUA-630): where, why, and a sentence to show. */
export type FrameSkipReport = FrameMarginSkip & { message: string }

const FRAME_PART_NAME = {
	header: "The Notario.PH header",
	footer: "The seal card",
	page: "The “Page X of N” label",
	ctcStamp: "The “CERTIFIED TRUE COPY” stamp",
} as const

/**
 * One plain sentence per skipped part, for the preview, the plot screen and Complete. Since
 * round 2 the only skip is a page too small to hold the frame (the QUA-567 rule: the card is
 * sized to the page, and a page too narrow for the smallest card beside the page label gets none).
 */
export function describeFrameSkips(skips: readonly FrameMarginSkip[]): FrameSkipReport[] {
	return skips.map(skip => ({
		...skip,
		message: `Page ${skip.pageNumber}: ${FRAME_PART_NAME[skip.part]} was left off because the page is too small to hold it.`,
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
	/**
	 * T-015 host patch: per-page seal-card position for a corrected copy. Key: 1-based content
	 * page; value: the card's top-left in displayed space (PDF pt). The size never changes; the
	 * card is clamped inside the page. Ignored on certificate pages and on pages with no card.
	 */
	sealCards?: Record<number, { x: number; y: number }>
	/**
	 * T-015 host patch: false leaves the content-page seal cards off (the editor backdrop,
	 * where the client draws them as movable boxes). Default true.
	 */
	includeSealCards?: boolean
	/**
	 * Lines printed small on the left of every uploaded page's footer (never the certificate),
	 * e.g. {@link JUANNOTARIO_FOOTER_NOTE}. Absent or empty draws nothing, so the page is
	 * byte-for-byte what it was without the option.
	 */
	footerNote?: readonly string[]
	/**
	 * RON-216: leading content pages that already carry the full frame (header logos, page label
	 * and seal card), such as the copied pages of a Certified True Copy, which are the sealed
	 * original. They are left exactly as they are; only the remaining pages are stamped.
	 */
	preframedPages?: number
	/**
	 * RON-236: on each preframed page (the copied pages of a Certified True Copy, never the
	 * certificate), a small "CERTIFIED TRUE COPY" stamp and the ENP's signature, just below that
	 * page's own seal card (its default corner position, or `sealCards` when the card was moved).
	 * A card with no room below it (the default card sits {@link CARD_CORNER_MARGIN} from the
	 * bottom edge) gets the stamp directly above it instead; a page that cannot hold it either way
	 * is reported. `signature` is a PNG or JPEG data URL (the certificate's ENP signature); absent
	 * (the placement preview) prints the stamp with an empty signature line. Absent option: the
	 * pages are byte-for-byte what they were without it.
	 */
	ctcCopyStamp?: { signature?: string | null }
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
 * Only v11 draws anything: v10 and earlier draw nothing. Every non-certificate page gets the
 * header logos, 'Page X of N' and the seal card wherever they fall, over source ink, footer
 * rules or background images (owner, QUA-630 round 2: the seal shows regardless of what it
 * blocks). The card is drawn last; its seal and text are transparent over page content, while
 * the QR keeps its white backing. The only thing left off is
 * what a page too small to hold it cannot fit (QUA-567), and that is reported.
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

	const preframed = Math.min(Math.max(input.preframedPages ?? 0, 0), firstCertificate)
	const ctcStamp =
		input.ctcCopyStamp && preframed > 0
			? {
					signature: input.ctcCopyStamp.signature?.trim()
						? await embedSignature(pdf, input.ctcCopyStamp.signature)
						: null,
				}
			: null
	pages.forEach((page, index) => {
		// RON-216: a page that is already framed would get a second header, label and card.
		if (index < preframed) {
			// RON-236: only the Certified True Copy stamp goes on, below the page's own seal card.
			if (ctcStamp) {
				drawInPageView(page, view =>
					drawCtcCopyStamp(page, index, view, skips, {
						signature: ctcStamp.signature,
						helvetica,
						bold,
						totalPages: input.totalPages,
						sealCards: input.sealCards,
					})
				)
			}
			return
		}
		const certificate = index >= firstCertificate
		drawStampedPage(page, index, certificate, skips, {
			logos,
			court,
			helvetica,
			bold,
			notary: input.notary,
			commissionUrl: input.commissionUrl,
			totalPages: input.totalPages,
			sealCards: input.sealCards,
			includeSealCards: input.includeSealCards !== false,
			footerNote: input.footerNote?.filter(line => line.trim()) ?? [],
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
	sealCards?: Record<number, { x: number; y: number }>
	includeSealCards: boolean
	footerNote: readonly string[]
}

function drawStampedPage(
	page: PDFPage,
	index: number,
	certificate: boolean,
	skips: FrameMarginSkip[],
	drawn: StampDraw
) {
	drawInPageView(page, view => {
		if (certificate) {
			drawCertificateFooter(page, index, drawn, skips, view)
			return
		}
		drawDocumentPage(page, index, drawn, skips, view)
	})
}

/** Paint in the displayed page's space (its CropBox and /Rotate applied). */
function drawInPageView(page: PDFPage, paint: (view: ReturnType<typeof pageFrameView>) => void) {
	const view = pageFrameView(page)
	if (view.identity) {
		paint(view)
		return
	}
	const [a, b, c, d, e, f] = view.matrix
	page.pushOperators(pushGraphicsState(), concatTransformationMatrix(a, b, c, d, e, f))
	paint(view)
	page.pushOperators(popGraphicsState())
}

/**
 * RON-236 stamp geometry, in reference-card units (scaled with the card): the caption, the
 * signature box under it and the signature line, centred on the card's width.
 */
export const CTC_COPY_STAMP_FRAME = {
	text: "CERTIFIED TRUE COPY",
	/** Clear space between the seal card and the stamp. */
	gap: 3,
	textSize: 7,
	/** The signature box under the caption. */
	signatureHeight: 20,
	signatureWidth: 110,
	/** Space between the caption's baseline and the top of the signature box. */
	textGap: 2,
	lineWidth: 0.5,
} as const

const CTC_STAMP_INK = rgb(0.1, 0.1, 0.1)

/** Height of the whole stamp at card scale `scale`. */
function ctcCopyStampHeight(scale: number): number {
	const f = CTC_COPY_STAMP_FRAME
	return (f.textSize + f.textGap + f.signatureHeight) * scale
}

/**
 * Where the RON-236 stamp goes on a copied page, in displayed space: just below the seal card,
 * else directly above it when the card sits too close to the bottom edge (the default corner
 * card), else nowhere (null). Same width and left edge as the card.
 */
export function ctcCopyStampBox(
	card: UserRect,
	view: { visualWidth: number; visualHeight: number }
): (UserRect & { placement: "below" | "above" }) | null {
	const scale = card.width / REFERENCE_FRAME.cardWidth
	const gap = CTC_COPY_STAMP_FRAME.gap * scale
	const height = ctcCopyStampHeight(scale)
	const below = card.y - gap - height
	if (below >= CARD_CORNER_MARGIN) {
		return { x: card.x, y: below, width: card.width, height, placement: "below" }
	}
	const above = card.y + card.height + gap
	if (above + height <= view.visualHeight - CARD_CORNER_MARGIN) {
		return { x: card.x, y: above, width: card.width, height, placement: "above" }
	}
	return null
}

function drawCtcCopyStamp(
	page: PDFPage,
	index: number,
	view: ReturnType<typeof pageFrameView>,
	skips: FrameMarginSkip[],
	drawn: {
		signature: PDFImage | null
		helvetica: PDFFont
		bold: PDFFont
		totalPages: number
		sealCards?: Record<number, { x: number; y: number }>
	}
) {
	// The page's own seal card: where the original seal put it (the default corner card, sized
	// beside 'Page X of N' as the original frame sized it), or where a corrected copy moved it.
	const scale = notarialFrameScale(view.visualWidth, view.visualHeight)
	const labelSize = REFERENCE_FRAME.labelSize * scale
	const labelWidth = drawn.helvetica.widthOfTextAtSize(
		`Page ${index + 1} of ${drawn.totalPages}`,
		labelSize
	)
	const labelRight = (view.visualWidth + labelWidth) / 2
	const corner = referenceDocumentCard(view.visualWidth, view.visualHeight, labelRight)
	const card = corner ? placedSealCard(corner, drawn.sealCards?.[index + 1], view) : null
	const box = card ? ctcCopyStampBox(card, view) : null
	if (!box) {
		skips.push({
			pageNumber: index + 1,
			part: "ctcStamp",
			reason: "page cannot hold the certified true copy stamp",
			code: "PAGE_TOO_SMALL",
		})
		return
	}
	const f = CTC_COPY_STAMP_FRAME
	const unit = box.width / REFERENCE_FRAME.cardWidth
	const textSize = f.textSize * unit
	const textWidth = drawn.bold.widthOfTextAtSize(f.text, textSize)
	const centre = box.x + box.width / 2
	page.drawText(f.text, {
		x: centre - textWidth / 2,
		y: box.y + box.height - textSize,
		size: textSize,
		font: drawn.bold,
		color: CTC_STAMP_INK,
	})
	const slot = {
		x: centre - (f.signatureWidth * unit) / 2,
		y: box.y,
		width: f.signatureWidth * unit,
		height: f.signatureHeight * unit,
	}
	if (drawn.signature) fitImage(page, drawn.signature, slot)
	// The signature line the ink sits on, also the placeholder before the seal signs.
	page.drawLine({
		start: { x: slot.x, y: slot.y },
		end: { x: slot.x + slot.width, y: slot.y },
		thickness: f.lineWidth * unit,
		color: CTC_STAMP_INK,
	})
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
	const header = headerLayout(width, height, drawn.logos)
	if (!header) {
		skips.push({
			pageNumber: index + 1,
			part: "header",
			reason: "page cannot hold the notarial frame",
			code: "PAGE_TOO_SMALL",
		})
	} else {
		page.drawImage(drawn.logos.notario, header.leftLogo)
		page.drawImage(drawn.logos.quanby, header.rightLogo)
	}

	drawPageLabel(page, index, drawn, skips, view)

	// Last, so it sits on top of the header, the label and anything the page already drew.
	// The seal and text leave the page visible; drawQrCode supplies the QR's white backing.
	const label = pageLabelBox(index, drawn, view).rect
	const card = referenceDocumentCard(width, height, label.x + label.width)
	if (drawn.footerNote.length > 0) drawFooterNote(page, drawn, view, label, card)
	if (!card) {
		skips.push({
			pageNumber: index + 1,
			part: "footer",
			reason: "page cannot hold the notarial frame",
			code: "PAGE_TOO_SMALL",
		})
	} else if (drawn.includeSealCards) {
		drawSealCard(page, placedSealCard(card, drawn.sealCards?.[index + 1], view), drawn, view)
	}
}

/**
 * T-015: the card moved to an override (top-left, displayed space), clamped inside the page.
 * Same size as the default card; no override returns the default untouched.
 */
export function placedSealCard(
	card: UserRect,
	override: { x: number; y: number } | undefined,
	view: { visualWidth: number; visualHeight: number }
): UserRect {
	if (!override || !Number.isFinite(override.x) || !Number.isFinite(override.y)) return card
	const x = Math.min(Math.max(0, override.x), Math.max(0, view.visualWidth - card.width))
	const top = Math.min(Math.max(0, override.y), Math.max(0, view.visualHeight - card.height))
	return { x, y: view.visualHeight - top - card.height, width: card.width, height: card.height }
}

/** T-015: one page of a sealed package as the corrected-copy editor sees it. */
export type NotarialPageLayout = {
	/** 1-based. */
	page: number
	visualWidth: number
	visualHeight: number
	rotation: 0 | 90 | 180 | 270
	isCertificate: boolean
	/** The default seal card, top-left origin in displayed space; null when there is none. */
	sealCardDefault: UserRect | null
	/** Only v11 content pages that hold a card. */
	sealCardMovable: boolean
}

/**
 * T-015 host patch: page geometry and the default seal-card rectangle for every page of a
 * composed package, in the editor's coordinate space (displayed page, top-left origin, PDF pt).
 * Mirrors {@link stampNotarialDocumentPages}: only v11 content pages carry a card.
 */
export async function notarialPageLayouts(
	pdf: PDFDocument,
	input: { layoutVersion: number | null; totalPages: number; certificatePages: number }
): Promise<NotarialPageLayout[]> {
	const measure = await PDFDocument.create()
	const helvetica = await measure.embedFont(StandardFonts.Helvetica)
	const pages = pdf.getPages()
	const firstCertificate = pages.length - input.certificatePages
	const reference = input.layoutVersion === CERTIFICATE_REFERENCE_LAYOUT_VERSION
	return pages.map((page, index) => {
		const view = pageFrameView(page)
		const isCertificate = index >= firstCertificate
		let sealCardDefault: UserRect | null = null
		if (reference && !isCertificate) {
			const scale = notarialFrameScale(view.visualWidth, view.visualHeight)
			const size = REFERENCE_FRAME.labelSize * scale
			const label = `Page ${index + 1} of ${input.totalPages}`
			const labelWidth = helvetica.widthOfTextAtSize(label, size)
			const labelX = (view.visualWidth - labelWidth) / 2
			const card = referenceDocumentCard(view.visualWidth, view.visualHeight, labelX + labelWidth)
			if (card) {
				sealCardDefault = {
					x: card.x,
					y: view.visualHeight - card.y - card.height,
					width: card.width,
					height: card.height,
				}
			}
		}
		return {
			page: index + 1,
			visualWidth: view.visualWidth,
			visualHeight: view.visualHeight,
			rotation: view.rotation,
			isCertificate,
			sealCardDefault,
			sealCardMovable: sealCardDefault !== null,
		}
	})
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
	drawPageLabel(page, index, drawn, skips, view)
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

function drawPageLabel(
	page: PDFPage,
	index: number,
	drawn: StampDraw,
	skips: FrameMarginSkip[],
	view: ReturnType<typeof pageFrameView>
) {
	const { label, size, x, y } = pageLabelBox(index, drawn, view)
	if (y < 0 || x < 0) {
		skips.push({
			pageNumber: index + 1,
			part: "page",
			reason: "page cannot hold the notarial frame",
			code: "PAGE_TOO_SMALL",
		})
		return
	}
	page.drawText(label, { x, y, size, font: drawn.helvetica, color: LABEL_INK })
}

/**
 * The header logos at the reference size and position, whatever is under them. They only shrink
 * (down to the frame floor) when the two logos would otherwise run into each other on a narrow
 * page, and null means even the floor cannot keep them apart (a page too small for the header).
 */
function headerLayout(
	pageWidth: number,
	pageHeight: number,
	logos: { notario: PDFImage; quanby: PDFImage }
): { leftLogo: LogoBox; rightLogo: LogoBox } | null {
	const left = { width: logos.notario.width, height: logos.notario.height }
	const right = { width: logos.quanby.width, height: logos.quanby.height }
	let cap = REFERENCE_FRAME.headerHeight * notarialFrameScale(pageWidth, pageHeight)
	let layout = referenceHeaderLayout(pageWidth, pageHeight, left, right, cap, "document")
	const apart = () => layout.leftLogo.x + layout.leftLogo.width <= layout.rightLogo.x
	if (apart()) return layout
	while (cap > LOGO_FLOOR) {
		cap = Math.max(LOGO_FLOOR, cap * 0.85)
		layout = referenceHeaderLayout(pageWidth, pageHeight, left, right, cap, "document")
		if (apart()) return layout
		if (cap === LOGO_FLOOR) break
	}
	return null
}

/**
 * Where the footer note's lines go on one page: left-aligned at {@link FOOTER_NOTE_FRAME}.left,
 * vertically centred on the default seal card (or on 'Page X of N' when the page has no card),
 * and shrunk, never below `minSize`, so it ends `labelGap` before the centred page label.
 * Null when the page cannot hold it. Displayed space, PDF points.
 */
export function footerNoteLayout(
	lines: readonly string[],
	font: Pick<PDFFont, "widthOfTextAtSize">,
	view: { visualWidth: number; visualHeight: number },
	label: { x: number; y: number; height: number },
	card: UserRect | null
): { size: number; x: number; baselines: number[] } | null {
	if (lines.length === 0) return null
	const scale = notarialFrameScale(view.visualWidth, view.visualHeight)
	const x = FOOTER_NOTE_FRAME.left * scale
	const room = label.x - FOOTER_NOTE_FRAME.labelGap - x
	let size = FOOTER_NOTE_FRAME.size * scale
	const widest = Math.max(...lines.map(line => font.widthOfTextAtSize(line, size)))
	if (widest > room) size = room > 0 ? size * (room / widest) : 0
	if (size < FOOTER_NOTE_FRAME.minSize) return null
	const leading = FOOTER_NOTE_FRAME.leading * (size / FOOTER_NOTE_FRAME.size)
	const middle = card
		? card.y + card.height / 2
		: label.y + label.height * FOOTER_NOTE_FRAME.middleFromBaseline
	const first =
		middle + (leading * (lines.length - 1)) / 2 - size * FOOTER_NOTE_FRAME.middleFromBaseline
	const baselines = lines.map((_, i) => first - i * leading)
	const lowest = baselines[baselines.length - 1]!
	if (lowest - size * 0.25 < 0 || first + size > view.visualHeight) return null
	return { size, x, baselines }
}

function drawFooterNote(
	page: PDFPage,
	drawn: StampDraw,
	view: ReturnType<typeof pageFrameView>,
	label: { x: number; y: number; height: number },
	card: UserRect | null
) {
	const lines = drawn.footerNote.map(line => sanitizeWinAnsi(line, drawn.helvetica))
	const layout = footerNoteLayout(lines, drawn.helvetica, view, label, card)
	if (!layout) return
	lines.forEach((line, i) => {
		page.drawText(line, {
			x: layout.x,
			y: layout.baselines[i]!,
			size: layout.size,
			font: drawn.helvetica,
			color: FOOTER_NOTE_INK,
		})
	})
}

function drawSealCard(
	page: PDFPage,
	card: UserRect,
	drawn: StampDraw,
	view: ReturnType<typeof pageFrameView>
) {
	const path = referenceCardBorderPath(card)
	page.drawRectangle({
		x: path.x,
		y: path.y,
		width: path.width,
		height: path.height,
		// No fill: only the border is drawn, leaving the document visible beneath the card.
		borderColor: CARD_RULE,
		borderWidth: path.borderWidth,
		borderOpacity: SEAL_CARD_OPACITY,
	})
	if (!drawn.notary?.name.trim()) return

	const seal = slot(card, REFERENCE_FRAME.seal)
	fitImage(page, drawn.court, seal, SEAL_CARD_OPACITY)
	if (drawn.commissionUrl.trim()) {
		const qr = slot(card, REFERENCE_FRAME.qr)
		// The measured box is the dark modules. drawQrCode keeps a two-module
		// quiet zone inside its box, so the box grows by that margin and the
		// modules stay on the measured rectangle. Drawn at full opacity so
		// scanners can still read the commission URL through page ink beneath.
		const span = Math.min(qr.width, qr.height)
		const modules = QRCode.create(drawn.commissionUrl, { errorCorrectionLevel: "M" }).modules.size
		const quiet = 2
		const boxSize = (span * (modules + quiet * 2)) / modules
		const pad = (boxSize - span) / 2
		const box = { x: qr.x - pad, y: qr.y - pad, size: boxSize }
		// Clickable as well as scannable. The card is drawn in the displayed page's
		// space; the link's /Rect is user space, so it is mapped back.
		const link = mapVisualRect(
			{ x: box.x, y: box.y, width: box.size, height: box.size },
			view.matrix
		)
		drawLinkedQrCode(page, drawn.commissionUrl, box, {
			linkRect: [link.x, link.y, link.x + link.width, link.y + link.height],
		})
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
		opacity: SEAL_CARD_OPACITY,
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
			opacity: SEAL_CARD_OPACITY,
		})
	}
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

function fitImage(page: PDFPage, image: PDFImage, box: UserRect, opacity = 1) {
	const aspect = image.width / image.height
	const boxAspect = box.width / box.height
	const width = aspect >= boxAspect ? box.width : box.height * aspect
	const height = aspect >= boxAspect ? box.width / aspect : box.height
	page.drawImage(image, {
		x: box.x + (box.width - width) / 2,
		y: box.y + (box.height - height) / 2,
		width,
		height,
		opacity,
	})
}

function fitText(text: string, font: PDFFont, size: number, maxWidth: number): string {
	// StandardFonts throw on a checkmark, an emoji, or a zero-width space.
	// The other notarial painters already drop those characters.
	const clean = sanitizeWinAnsi(text, font)
	if (font.widthOfTextAtSize(clean, size) <= maxWidth) return clean
	let end = clean.length
	while (end > 0) {
		const candidate = `${clean.slice(0, end)}...`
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
