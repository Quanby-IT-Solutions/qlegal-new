import { crc32, deflateSync, inflateSync } from "node:zlib"
import {
	rgb,
	StandardFonts,
	type PDFDocument,
	type PDFFont,
	type PDFImage,
	type PDFPage,
} from "pdf-lib"

import { SEAL_MAX_SIDE_PX } from "@repo/qsign-contracts/seal-limits"

import { loadNotarialAssets } from "./assets.js"
import {
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificatePageHasHeader,
} from "./certificate-layout.js"
import { NotarialRenderError } from "./errors.js"
import {
	A4_PAGE_HEIGHT,
	A4_PAGE_WIDTH,
	CARD_LINE_SIZE,
	CARD_PAD,
	FRAME_MARGIN,
	LOGO_HEIGHT,
	LOGO_TOP,
	MIN_FRAME_SCALE,
	NAME_SIZE,
	PAGE_LABEL_BASELINE,
	PAGE_LABEL_SIZE,
	SEAL_CARD_BORDER,
	SEAL_CARD_BOTTOM,
	SEAL_CARD_HEIGHT,
	SEAL_CARD_WIDTH,
	SEAL_SLOT,
} from "./frame-geometry.js"
import { imageKindFromMagic } from "./merge-signatures.js"
import { type PreEmbeddedNotarialImages } from "./render-jurat.js"
import { type RenderedNotary } from "./render-model.js"
import {
	assertRuleISealPage,
	assertRuleISealText,
	drawRuleIElectronicSeal,
	ruleIPageSealBox,
} from "./rule-i-seal.js"
import { drawLinkedQrCode } from "./stamp-verification.js"

export type NotarialFrameInput = {
	notary: Pick<RenderedNotary, "name" | "rollNumber">
	sealImage: Uint8Array
	verifyUrl: string
	/** Original pages plus jurat pages. Not `pdf.getPageCount()`. */
	totalPages: number
	/**
	 * Trailing jurat/certificate pages, which get logos and a page label but
	 * no seal card — the certificate already carries the full notary block,
	 * seal and QR, so the card would repeat it on the same page.
	 */
	certificatePages?: number
	/**
	 * Stamped certificate layout. v9 draws the Rule I seal. Omitted, or any
	 * earlier version, keeps the legacy 230 × 58 card so already-sealed
	 * documents re-render the same bytes.
	 */
	layoutVersion?: number | null
}

const INK = rgb(0.08, 0.09, 0.11)
const RULE = rgb(0.15, 0.16, 0.18)
const PAPER = rgb(1, 1, 1)

/**
 * Which layers of the frame one pass draws.
 *
 * ## Why the frame is layered at all
 *
 * Until v3 there was one moment that framed a document — the act — so the
 * frame was one function that drew everything. v3 bakes the frame at
 * REGISTRATION instead, so the stored working document already looks like the
 * finished one. That splits the frame along the only seam it has:
 *
 *  - `chrome` — the two logos and the "Page N of M" label. True of the
 *    document, not of the notary, and the page count does not change between
 *    composition and the act (nothing on either path adds a page), so these
 *    are drawn ONCE at registration and never again;
 *  - `cardBox` — the per-page seal card's outline. Structural;
 *  - `cardBody` — its contents: the commission seal, the name block, the
 *    verification QR. The only notary-dependent part, so the only part an
 *    unclaimed jurat cannot draw at registration, and the only part the act
 *    has to repaint from the frozen snapshot.
 *
 * Re-running the whole frame at the act instead would embed a second pair of
 * logo XObjects into every sealed copy and draw the page label twice on top of
 * itself. Both are invisible and both are wrong.
 */
type FrameLayers = {
	chrome: boolean
	cardBox: boolean
	cardBody: boolean
	/** White out the card's interior before redrawing it. The act's repaint. */
	eraseCardBody: boolean
}

/** Everything, which is what the legacy append path has always drawn. */
const ALL_LAYERS: FrameLayers = {
	chrome: true,
	cardBox: true,
	cardBody: true,
	eraseCardBody: false,
}

/** What a pass needs to draw, with the notary optional. */
type FrameDrawInput = {
	notary: Pick<RenderedNotary, "name" | "rollNumber"> | null
	sealImage: Uint8Array | null
	verifyUrl: string
	totalPages: number
	certificatePages?: number
	layoutVersion?: number | null
}

/**
 * Draw the notarial frame on every existing page.
 *
 * Logos, the seal, and the fonts are embedded once. Each page only draws
 * those objects again, so a three-page document does not triple the images.
 * The bottom-left corner is left empty for the verification footer.
 */
export async function renderNotarialFrame(
	pdf: PDFDocument,
	input: NotarialFrameInput,
	embedded?: PreEmbeddedNotarialImages
): Promise<void> {
	await drawNotarialFrame(pdf, input, ALL_LAYERS, embedded)
}

/**
 * Logos, page labels, and an EMPTY seal card on every content page.
 *
 * The registration-time frame for an UNCLAIMED jurat. There is no notary yet —
 * that is what unclaimed means — so the cards are drawn as outlines and
 * {@link redrawNotarialSealCards} fills them at the act from the snapshot. The
 * alternative was to leave the pages unframed until then, which would mean the
 * signers sign an unbranded document and the page gains a logo band and a card
 * on every page at the last moment: exactly the "the document changed under
 * me" problem composition exists to remove.
 */
export async function renderNotarialFrameChrome(
	pdf: PDFDocument,
	input: { totalPages: number; certificatePages?: number; layoutVersion?: number | null }
): Promise<void> {
	await drawNotarialFrame(
		pdf,
		{ notary: null, sealImage: null, verifyUrl: "", ...input },
		{ chrome: true, cardBox: true, cardBody: false, eraseCardBody: false }
	)
}

/**
 * Repaint the seal cards' CONTENTS from the act's snapshot. Nothing else.
 *
 * The v3 seal path's only frame work. The logos and page labels are already in
 * the bytes from registration and must not be drawn again; the cards are
 * erased and redrawn even when registration already filled them, for the same
 * reason the certificate's own notary block is — the profile may have been
 * edited between upload and the act, and the sealed document has to agree with
 * `notary_snapshot`, including the QR, which only now has a code to carry.
 */
export async function redrawNotarialSealCards(
	pdf: PDFDocument,
	input: NotarialFrameInput,
	embedded?: PreEmbeddedNotarialImages
): Promise<void> {
	await drawNotarialFrame(
		pdf,
		input,
		{ chrome: false, cardBox: false, cardBody: true, eraseCardBody: true },
		embedded
	)
}

async function drawNotarialFrame(
	pdf: PDFDocument,
	input: FrameDrawInput,
	layers: FrameLayers,
	embedded?: PreEmbeddedNotarialImages
): Promise<void> {
	if (layers.cardBody && !embedded?.seal) {
		const sealKind = input.sealImage ? imageKindFromMagic(input.sealImage) : null
		if (!sealKind) {
			throw new NotarialRenderError("Seal image must be a PNG or JPEG")
		}
	}

	const assets = loadNotarialAssets()
	const leftSize = pngSize(assets.notarioPhLogo)
	const rightSize = pngSize(assets.quanbyLegalLogo)
	const compliantSeal = (input.layoutVersion ?? 0) >= CERTIFICATE_RULE_I_LAYOUT_VERSION
	for (const page of pdf.getPages()) {
		const { width, height } = page.getSize()
		// Throws before any embed or draw when the page cannot hold the frame.
		layoutNotarialFrame(width, height, leftSize, rightSize)
		// The legacy check sizes the 230 × 58 card. The Rule I seal is 216 × 108
		// and is not scaled, so a page that holds the old card can still be too
		// narrow for it. Refuse before anything is painted.
		if (compliantSeal) assertRuleISealPage(width, height)
	}
	if (compliantSeal && layers.cardBody && input.notary?.name) {
		assertRuleISealText({
			fullName: input.notary.name,
			rollNumber: input.notary.rollNumber,
		})
	}

	// Embedded only for the layers that draw them. A pass that repaints the
	// cards must not add logo XObjects it never shows: the sealed copy would
	// carry two of each, and the only symptom is file size. A caller that
	// already embedded the pair, including the v10 certificate header, passes
	// those objects or gets them back from `embedNotarialLogos`.
	const supplied =
		embedded?.notarioLogo && embedded.quanbyLogo
			? { notario: embedded.notarioLogo, quanby: embedded.quanbyLogo }
			: null
	const logos = layers.chrome ? (supplied ?? (await embedNotarialLogos(pdf))) : null
	const notario = logos?.notario ?? null
	const quanby = logos?.quanby ?? null
	const seal =
		layers.cardBody && input.sealImage
			? (embedded?.seal ?? (await embedKnown(pdf, input.sealImage, "Seal image")))
			: (embedded?.seal ?? null)
	// Times-Roman is embedded only for the Rule I card. Embedding it on the
	// legacy path would add a font resource and change bytes that are already
	// sealed. Times-Bold stays, because the legacy card has always embedded it.
	const times = layers.cardBody ? await pdf.embedFont(StandardFonts.TimesRomanBold) : null
	const timesRoman =
		compliantSeal && layers.cardBody ? await pdf.embedFont(StandardFonts.TimesRoman) : null
	const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
	const cardBold = await pdf.embedFont(StandardFonts.HelveticaBold)

	const lines = input.notary
		? [
				`Roll of Attorneys No. ${input.notary.rollNumber}`,
				"Electronic Notary Public",
				"Republic of the Philippines",
			]
		: []

	const pages = pdf.getPages()
	const firstCertificatePage = pages.length - (input.certificatePages ?? 0)
	pages.forEach((page, index) => {
		drawPage(page, index, {
			notario,
			quanby,
			seal,
			times,
			timesRoman,
			cardBold,
			helvetica,
			// Not upper-cased: the reference prints "Simon Simone". The Rule I
			// card keeps that. The certificate seal uppercases, as its identity
			// line always has.
			name: input.notary?.name ?? "",
			rollNumber: input.notary?.rollNumber ?? "",
			lines,
			totalPages: input.totalPages,
			verifyUrl: input.verifyUrl,
			drawCard: index < firstCertificatePage,
			// v10 composed the header onto the certificate page. The frame still
			// labels that page and still paints the logos on every other page.
			certificateOwnsHeader:
				index >= firstCertificatePage && certificatePageHasHeader(input.layoutVersion ?? 0),
			layers,
			compliantSeal,
		})
	})
}

function fitText(text: string, font: PDFFont, size: number, maxWidth: number): string {
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
	const ellipsis = "..."
	let end = text.length
	while (end > 0) {
		const candidate = `${text.slice(0, end)}...`
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) return candidate
		end -= 1
	}
	return ellipsis
}

type Drawn = {
	/** Null when this pass does not draw the chrome layer. */
	notario: PDFImage | null
	quanby: PDFImage | null
	/** Null for a card drawn as an outline only, or a legacy degrade. */
	seal: PDFImage | null
	times: PDFFont | null
	/** Times-Roman. Present only when the Rule I card is drawn. */
	timesRoman: PDFFont | null
	/**
	 * The card's name face.
	 *
	 * Helvetica-Bold, matching the reference, which sets the whole card in one
	 * sans family. `times` is kept because the legacy append path still
	 * embeds it and the field is part of this type's shape.
	 */
	cardBold: PDFFont
	helvetica: PDFFont
	name: string
	rollNumber: string
	lines: string[]
	totalPages: number
	verifyUrl: string
	drawCard: boolean
	/** The certificate page already painted the two header logos. */
	certificateOwnsHeader: boolean
	layers: FrameLayers
	compliantSeal: boolean
}

type ImageSize = { width: number; height: number }

export type NotarialFrameLayout = {
	scale: number
	margin: number
	logoTop: number
	footerBaseline: number
	leftLogo: { x: number; y: number; width: number; height: number }
	rightLogo: { x: number; y: number; width: number; height: number }
	card: { x: number; y: number; width: number; height: number }
}

/**
 * Positions for one page. Insets scale with the elements. Throws when the
 * 0.70 floor still cannot keep the logos apart and the card inside the margins.
 */
export function layoutNotarialFrame(
	pageWidth: number,
	pageHeight: number,
	left: ImageSize,
	right: ImageSize
): NotarialFrameLayout {
	const fit = Math.min(pageWidth / A4_PAGE_WIDTH, pageHeight / A4_PAGE_HEIGHT)
	const scale = Math.max(MIN_FRAME_SCALE, fit)
	const margin = FRAME_MARGIN * scale
	const logoTop = LOGO_TOP * scale
	const footerBaseline = PAGE_LABEL_BASELINE * scale
	let logoHeight = LOGO_HEIGHT * scale
	const leftAspect = left.width / left.height
	const rightAspect = right.width / right.height
	let leftWidth = logoHeight * leftAspect
	let rightWidth = logoHeight * rightAspect
	const inner = pageWidth - margin * 2
	if (leftWidth + rightWidth > inner) {
		logoHeight = inner / (leftAspect + rightAspect)
		leftWidth = logoHeight * leftAspect
		rightWidth = logoHeight * rightAspect
	}
	let cardWidth = SEAL_CARD_WIDTH * scale
	let cardHeight = SEAL_CARD_HEIGHT * scale
	if (cardWidth > inner) {
		cardHeight *= inner / cardWidth
		cardWidth = inner
	}

	const leftX = margin
	const rightX = pageWidth - margin - rightWidth
	const logoY = pageHeight - logoTop - logoHeight
	const cardX = pageWidth - margin - cardWidth
	const cardY = SEAL_CARD_BOTTOM * scale
	const labelTop = footerBaseline + PAGE_LABEL_SIZE * scale

	const logosOverlap = leftX + leftWidth > rightX + 0.05
	const cardOutside = cardX < margin - 0.05 || cardX + cardWidth > pageWidth - margin + 0.05
	const cardHitsFooter = cardY < labelTop
	const cardHitsLogo = cardY + cardHeight > logoY
	const logosTooSmall = logoHeight < LOGO_HEIGHT * MIN_FRAME_SCALE * 0.9
	const cardTooSmall = cardWidth < SEAL_CARD_WIDTH * MIN_FRAME_SCALE * 0.98

	if (
		logosOverlap ||
		cardOutside ||
		cardHitsFooter ||
		cardHitsLogo ||
		logosTooSmall ||
		cardTooSmall
	) {
		throw new NotarialRenderError(
			`Notarial frame does not fit a ${pageWidth} x ${pageHeight} pt page`
		)
	}

	return {
		scale,
		margin,
		logoTop,
		footerBaseline,
		leftLogo: { x: leftX, y: logoY, width: leftWidth, height: logoHeight },
		rightLogo: { x: rightX, y: logoY, width: rightWidth, height: logoHeight },
		card: { x: cardX, y: cardY, width: cardWidth, height: cardHeight },
	}
}

function drawPage(page: PDFPage, index: number, drawn: Drawn) {
	const { width, height } = page.getSize()
	// The logo sizes only shape the logo band, and `pngSize` of the assets is
	// the same answer an embedded image gives — so a pass that draws no logos
	// still measures the same card.
	const assets = loadNotarialAssets()
	const layout = layoutNotarialFrame(
		width,
		height,
		drawn.notario ?? pngSize(assets.notarioPhLogo),
		drawn.quanby ?? pngSize(assets.quanbyLegalLogo)
	)
	const { scale } = layout

	if (drawn.layers.chrome && drawn.notario && drawn.quanby) {
		if (!drawn.certificateOwnsHeader) {
			page.drawImage(drawn.notario, layout.leftLogo)
			page.drawImage(drawn.quanby, layout.rightLogo)
		}

		const label = `Page ${index + 1} of ${drawn.totalPages}`
		const labelSize = PAGE_LABEL_SIZE * scale
		const labelWidth = drawn.helvetica.widthOfTextAtSize(label, labelSize)
		page.drawText(label, {
			x: (width - labelWidth) / 2,
			y: layout.footerBaseline,
			size: labelSize,
			font: drawn.helvetica,
			color: INK,
		})
	}

	if (!drawn.drawCard) return

	if (drawn.compliantSeal) {
		const box = ruleIPageSealBox(width)
		if (drawn.layers.eraseCardBody) {
			page.drawRectangle({
				x: box.x + 1,
				y: box.y + 1,
				width: box.width - 2,
				height: box.height - 2,
				color: PAPER,
			})
		}
		if (drawn.layers.cardBox || drawn.layers.cardBody) {
			drawRuleIElectronicSeal(
				page,
				drawn.timesRoman,
				box,
				drawn.layers.cardBody && drawn.name
					? {
							fullName: drawn.name,
							rollNumber: drawn.rollNumber,
							verification: drawn.verifyUrl,
						}
					: null
			)
		}
		return
	}

	const { x: cardX, y: cardY, width: cardWidth, height: cardHeight } = layout.card
	const border = SEAL_CARD_BORDER * scale
	if (drawn.layers.cardBox) {
		page.drawRectangle({
			x: cardX,
			y: cardY,
			width: cardWidth,
			height: cardHeight,
			color: PAPER,
			borderColor: RULE,
			borderWidth: border,
		})
	}

	if (!drawn.layers.cardBody) return

	// The act's repaint. Inset by the border so the outline composition drew
	// survives: erasing it too would leave a borderless white patch on every
	// content page, and redrawing it from here would mean two passes own the
	// same stroke.
	if (drawn.layers.eraseCardBody) {
		page.drawRectangle({
			x: cardX + border,
			y: cardY + border,
			width: Math.max(0, cardWidth - border * 2),
			height: Math.max(0, cardHeight - border * 2),
			color: PAPER,
		})
	}

	const slot = SEAL_SLOT * scale
	const pad = CARD_PAD * scale
	if (drawn.seal) fitImage(page, drawn.seal, cardX + pad, cardY, slot, cardHeight)
	const qrSize = slot
	const qrX = cardX + cardWidth - pad - qrSize
	const qrY = cardY + (cardHeight - qrSize) / 2
	if (drawn.verifyUrl) drawLinkedQrCode(page, drawn.verifyUrl, { x: qrX, y: qrY, size: qrSize })

	if (!drawn.times || drawn.lines.length === 0) return

	// The name block, measured against the reference's own card (page 1 of
	// `affidavit of loss unencrypted.pdf`).
	//
	// Three corrections, all visible in a side-by-side crop:
	//
	//  - CENTRED between the seal and the QR, not left-aligned off the seal.
	//    Left-aligned, the four lines read as a caption hanging off the seal
	//    rather than as the notary's own block;
	//  - the name is set in the same sans face as the lines under it and is
	//    NOT upper-cased. We drew it in Times-Bold shouting "SIMON SIMONE"
	//    over three lines of Helvetica, which is two typefaces and a register
	//    the reference does not use;
	//  - the block is fitted to the card. The old arithmetic centred a block
	//    of `nameSize + 3 gaps` and then drew four lines in it, so the last
	//    line fell through the card's floor — visible on every content page.
	const nameSize = NAME_SIZE * scale
	const lineSize = CARD_LINE_SIZE * scale
	const textX = cardX + pad + slot + pad
	const column = Math.max(10, qrX - pad - textX)

	const gap = lineSize + 1.5 * scale
	const blockHeight = nameSize + gap * drawn.lines.length
	// Never taller than the card's inner height: a 0.70-scale frame on a small
	// page leaves less room than the nominal budget assumes.
	const inner = cardHeight - pad
	const squeeze = blockHeight > inner ? inner / blockHeight : 1
	const fittedName = nameSize * squeeze
	const fittedLine = lineSize * squeeze
	const fittedGap = gap * squeeze

	const centred = (text: string, font: PDFFont, size: number) =>
		textX + Math.max(0, (column - font.widthOfTextAtSize(text, size)) / 2)

	const name = fitText(drawn.name, drawn.cardBold, fittedName, column)
	let baseline = cardY + (cardHeight + fittedName + fittedGap * drawn.lines.length) / 2 - fittedName
	page.drawText(name, {
		x: centred(name, drawn.cardBold, fittedName),
		y: baseline,
		size: fittedName,
		font: drawn.cardBold,
		color: INK,
	})
	for (const line of drawn.lines) {
		baseline -= fittedGap
		const text = fitText(line, drawn.helvetica, fittedLine, column)
		page.drawText(text, {
			x: centred(text, drawn.helvetica, fittedLine),
			y: baseline,
			size: fittedLine,
			font: drawn.helvetica,
			color: INK,
		})
	}
}

/** Which logo pair a frame draws. `reference` is the owner's page, layout v11. */
export type NotarialLogoSet = "legacy" | "reference"

const notarialLogoCache = new WeakMap<
	PDFDocument,
	Partial<Record<NotarialLogoSet, { notario: PDFImage; quanby: PDFImage }>>
>()

/**
 * The two header logos, embedded once per document and per set.
 *
 * pdf-lib does not dedupe image XObjects. The certificate page and the frame
 * both draw this pair, so the second caller has to receive the objects the
 * first caller created. The default set is the one every version before v11
 * has always drawn; v11 asks for `reference`.
 */
export async function embedNotarialLogos(
	pdf: PDFDocument,
	set: NotarialLogoSet = "legacy"
): Promise<{ notario: PDFImage; quanby: PDFImage }> {
	const perDocument = notarialLogoCache.get(pdf) ?? {}
	const cached = perDocument[set]
	if (cached) return cached
	const assets = loadNotarialAssets()
	const logos =
		set === "reference"
			? {
					notario: await embedHeaderLogo(
						pdf,
						assets.notarioPhReferenceHeaderLogo,
						"NotarioPH reference header logo"
					),
					quanby: await embedHeaderLogo(
						pdf,
						assets.quanbyLegalReferenceHeaderLogo,
						"Quanby Legal reference header logo"
					),
				}
			: {
					notario: await embedHeaderLogo(pdf, assets.notarioPhLogo, "NotarioPH logo"),
					quanby: await embedHeaderLogo(pdf, assets.quanbyLegalLogo, "Quanby Legal logo"),
				}
	perDocument[set] = logos
	notarialLogoCache.set(pdf, perDocument)
	return logos
}

function pngSize(bytes: Uint8Array): { width: number; height: number } {
	const width = Buffer.from(bytes).readUInt32BE(16)
	const height = Buffer.from(bytes).readUInt32BE(20)
	return { width, height }
}

/** Fit the seal inside the left square without stretching it. */
function fitImage(
	page: PDFPage,
	image: PDFImage,
	slotX: number,
	cardY: number,
	slot: number,
	cardHeight: number
) {
	const aspect = image.width / image.height
	const width = aspect >= 1 ? slot : slot * aspect
	const height = aspect >= 1 ? slot / aspect : slot
	const x = slotX + (slot - width) / 2
	const y = cardY + (cardHeight - height) / 2
	page.drawImage(image, { x, y, width, height })
}

/**
 * Header logos keep their alpha. They sit on the page, including a gray or
 * watermarked background, so compositing them onto white would paint a white
 * rectangle behind the mark. pdf-lib stores the alpha as a soft-mask XObject.
 */
async function embedHeaderLogo(
	pdf: PDFDocument,
	bytes: Uint8Array,
	label: string
): Promise<PDFImage> {
	const kind = imageKindFromMagic(bytes)
	if (kind !== "png") throw new NotarialRenderError(`${label} must be a PNG or JPEG`)
	return pdf.embedPng(bytes)
}

export async function embedKnown(
	pdf: PDFDocument,
	bytes: Uint8Array,
	label: string
): Promise<PDFImage> {
	const kind = imageKindFromMagic(bytes)
	if (kind === "png") return pdf.embedPng(opaquePng(bytes, label))
	if (kind === "jpeg") return pdf.embedJpg(bytes)
	throw new NotarialRenderError(`${label} must be a PNG or JPEG`)
}

/**
 * Composite a PNG onto white and drop the alpha channel.
 *
 * Used for the notary seal, which is drawn on the white seal card. Header
 * logos must not go through this path — see `embedHeaderLogo`.
 */
function opaquePng(bytes: Uint8Array, label: string): Uint8Array {
	const source = decodeRgba(bytes, label)
	const raw = Buffer.alloc(source.height * (1 + source.width * 3))
	for (let y = 0; y < source.height; y++) {
		const row = y * (1 + source.width * 3)
		raw[row] = 0
		for (let x = 0; x < source.width; x++) {
			const p = (y * source.width + x) * 4
			const alpha = source.rgba[p + 3]! / 255
			const o = row + 1 + x * 3
			raw[o] = Math.round(source.rgba[p]! * alpha + 255 * (1 - alpha))
			raw[o + 1] = Math.round(source.rgba[p + 1]! * alpha + 255 * (1 - alpha))
			raw[o + 2] = Math.round(source.rgba[p + 2]! * alpha + 255 * (1 - alpha))
		}
	}
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(source.width, 0)
	ihdr.writeUInt32BE(source.height, 4)
	ihdr[8] = 8
	ihdr[9] = 2
	const crc = (body: Buffer) => crc32(body)
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data])
		const out = Buffer.alloc(12 + data.length)
		out.writeUInt32BE(data.length, 0)
		body.copy(out, 4)
		out.writeUInt32BE(crc(body), 8 + data.length)
		return out
	}
	return new Uint8Array(
		Buffer.concat([
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk("IHDR", ihdr),
			chunk("IDAT", deflateSync(raw)),
			chunk("IEND", Buffer.alloc(0)),
		])
	)
}

/**
 * Largest PNG the seal decoder will expand, on either side.
 *
 * Shared with the seal form as `SEAL_MAX_SIDE_PX`. Checked before inflate
 * or the pixel buffer is allocated.
 */
export const MAX_PNG_SIDE = SEAL_MAX_SIDE_PX

function unsupportedPng(label: string, reason: string, cause?: unknown): never {
	const what = label === "Seal image" ? "seal" : label
	throw new NotarialRenderError(
		`Unsupported PNG ${what}: ${reason}`,
		cause === undefined ? undefined : { cause }
	)
}

function pngTooLarge(label: string, cause?: unknown): never {
	const subject = label === "Seal image" ? "Seal image" : label
	throw new NotarialRenderError(
		`${subject} is too large: each side must be ${MAX_PNG_SIDE} pixels or less.`,
		cause === undefined ? undefined : { cause }
	)
}

function pngDataTooLarge(label: string, cause?: unknown): never {
	const subject = label === "Seal image" ? "Seal image" : label
	throw new NotarialRenderError(
		`${subject} could not be read: its pixel data is larger than its size allows.`,
		cause === undefined ? undefined : { cause }
	)
}

/** Node reports an inflate past `maxOutputLength` as ERR_BUFFER_TOO_LARGE. */
function inflateLimitExceeded(error: unknown): boolean {
	if (error instanceof RangeError) return true
	if (typeof error !== "object" || error === null || !("code" in error)) return false
	return (error as { code?: unknown }).code === "ERR_BUFFER_TOO_LARGE"
}

/**
 * Reject a PNG the notarial renderer cannot decode. JPEG is left to pdf-lib.
 *
 * Seal upload calls this so a corrupt file is a bad request, not a 500 at
 * notarize time.
 */
export function assertRenderableSeal(bytes: Uint8Array): void {
	if (imageKindFromMagic(bytes) !== "png") return
	decodeRgba(bytes, "Seal image")
}

/**
 * Crop a signature PNG to its ink.
 *
 * A pad export is the whole canvas: a signer who drew small in one corner
 * hands us an image that is mostly blank, and drawing that image into the
 * certificate's ink slot puts the blank where the ink should be — the
 * signature floats far above the "Digitally signed on" line it is meant to
 * sit on. Cropping to the ink's bounding box (plus a 2% margin) makes the
 * slot placement about the SIGNATURE, not about where on the pad it was
 * drawn.
 *
 * Ink = a pixel that is meaningfully opaque AND not near-white, so both
 * transparent-background and white-background pad exports trim the same way.
 * Returns the original bytes when there is no ink to find (the refusal for an
 * empty signature lives elsewhere) or when cropping would change nothing.
 * JPEG callers must not call this — the decoder is PNG-only by design.
 */
export function trimSignaturePngToInk(bytes: Uint8Array): Uint8Array {
	const source = decodeRgba(bytes, "Notary signature")
	let minX = source.width
	let minY = source.height
	let maxX = -1
	let maxY = -1
	for (let y = 0; y < source.height; y++) {
		for (let x = 0; x < source.width; x++) {
			const p = (y * source.width + x) * 4
			const alpha = source.rgba[p + 3]!
			if (alpha < 16) continue
			const brightness = source.rgba[p]! + source.rgba[p + 1]! + source.rgba[p + 2]!
			if (brightness > 720) continue
			if (x < minX) minX = x
			if (x > maxX) maxX = x
			if (y < minY) minY = y
			if (y > maxY) maxY = y
		}
	}
	if (maxX < 0) return bytes
	const marginX = Math.max(1, Math.round((maxX - minX + 1) * 0.02))
	const marginY = Math.max(1, Math.round((maxY - minY + 1) * 0.02))
	minX = Math.max(0, minX - marginX)
	minY = Math.max(0, minY - marginY)
	maxX = Math.min(source.width - 1, maxX + marginX)
	maxY = Math.min(source.height - 1, maxY + marginY)
	const width = maxX - minX + 1
	const height = maxY - minY + 1
	if (width === source.width && height === source.height) return bytes

	// Re-encode the crop as RGBA (colour type 6), KEEPING the alpha channel —
	// flattening to white here would paint a white card over whatever the slot
	// sits on, which for the certificate is ruled paper.
	const raw = Buffer.alloc(height * (1 + width * 4))
	for (let y = 0; y < height; y++) {
		const row = y * (1 + width * 4)
		raw[row] = 0
		for (let x = 0; x < width; x++) {
			const p = ((y + minY) * source.width + (x + minX)) * 4
			const o = row + 1 + x * 4
			raw[o] = source.rgba[p]!
			raw[o + 1] = source.rgba[p + 1]!
			raw[o + 2] = source.rgba[p + 2]!
			raw[o + 3] = source.rgba[p + 3]!
		}
	}
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(width, 0)
	ihdr.writeUInt32BE(height, 4)
	ihdr[8] = 8
	ihdr[9] = 6
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data])
		const out = Buffer.alloc(12 + data.length)
		out.writeUInt32BE(data.length, 0)
		body.copy(out, 4)
		out.writeUInt32BE(crc32(body), 8 + data.length)
		return out
	}
	return new Uint8Array(
		Buffer.concat([
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk("IHDR", ihdr),
			chunk("IDAT", deflateSync(raw)),
			chunk("IEND", Buffer.alloc(0)),
		])
	)
}

/** RGB after compositing onto white. Specs pin palette and tRNS colours here. */
export function compositedSealRgb(bytes: Uint8Array): {
	width: number
	height: number
	rgb: Uint8Array
} {
	const source = decodeRgba(bytes, "Seal image")
	const rgb = new Uint8Array(source.width * source.height * 3)
	for (let i = 0; i < source.width * source.height; i++) {
		const p = i * 4
		const alpha = source.rgba[p + 3]! / 255
		rgb[i * 3] = Math.round(source.rgba[p]! * alpha + 255 * (1 - alpha))
		rgb[i * 3 + 1] = Math.round(source.rgba[p + 1]! * alpha + 255 * (1 - alpha))
		rgb[i * 3 + 2] = Math.round(source.rgba[p + 2]! * alpha + 255 * (1 - alpha))
	}
	return { width: source.width, height: source.height, rgb }
}

function decodeRgba(
	bytes: Uint8Array,
	label: string
): { width: number; height: number; rgba: Buffer } {
	const buf = Buffer.from(bytes)
	if (buf.length < 29 || buf.readUInt32BE(0) !== 0x89504e47) {
		throw new NotarialRenderError(`${label} must be a PNG or JPEG`)
	}
	let off = 8
	const chunks: Array<{ type: string; data: Buffer }> = []
	while (off + 12 <= buf.length) {
		const len = buf.readUInt32BE(off)
		if (off + 12 + len > buf.length) unsupportedPng(label, "truncated")
		const type = buf.subarray(off + 4, off + 8).toString("ascii")
		const data = buf.subarray(off + 8, off + 8 + len)
		const stored = buf.readUInt32BE(off + 8 + len)
		if (crc32(buf.subarray(off + 4, off + 8 + len)) !== stored) {
			unsupportedPng(label, "bad crc")
		}
		chunks.push({ type, data })
		off += 12 + len
		if (type === "IEND") break
	}
	const ihdr = chunks.find(item => item.type === "IHDR")?.data
	if (!ihdr || ihdr.length < 13) throw new NotarialRenderError(`${label} must be a PNG or JPEG`)
	const width = ihdr.readUInt32BE(0)
	const height = ihdr.readUInt32BE(4)
	const bitDepth = ihdr[8] ?? 0
	const color = ihdr[9] ?? 0
	const interlace = ihdr[12] ?? 0
	if (width === 0 || height === 0) unsupportedPng(label, "invalid")
	if (width > MAX_PNG_SIDE || height > MAX_PNG_SIDE) pngTooLarge(label)
	if (interlace !== 0) unsupportedPng(label, "interlaced")
	const channels = channelsFor(color)
	if (channels === 0 || !bitDepthAllowed(color, bitDepth)) {
		unsupportedPng(label, `bit depth ${bitDepth}`)
	}

	const bitsPerPixel = channels * bitDepth
	const rowBytes = Math.ceil((width * bitsPerPixel) / 8)
	const expectedRaw = height * (1 + rowBytes)
	let raw: Buffer
	try {
		raw = inflateSync(
			Buffer.concat(chunks.filter(item => item.type === "IDAT").map(item => item.data)),
			{ maxOutputLength: expectedRaw }
		)
	} catch (error) {
		if (inflateLimitExceeded(error)) pngDataTooLarge(label, error)
		unsupportedPng(label, "truncated", error)
	}
	const filterUnit = Math.max(1, bitsPerPixel / 8)
	const pixels = unfilter(raw, height, rowBytes, filterUnit, label)
	const plte = chunks.find(item => item.type === "PLTE")?.data
	const trns = chunks.find(item => item.type === "tRNS")?.data
	if (color === 3 && !plte) unsupportedPng(label, "palette missing PLTE")

	const rgba = Buffer.alloc(width * height * 4)
	for (let y = 0; y < height; y++) {
		const row = pixels.subarray(y * rowBytes, (y + 1) * rowBytes)
		for (let x = 0; x < width; x++) {
			const sample = (channel: number) => readSample(row, bitDepth, x * channels + channel)
			const out = (y * width + x) * 4
			writePixel(rgba, out, color, sample, plte, trns, bitDepth)
		}
	}
	return { width, height, rgba }
}

function channelsFor(color: number): number {
	if (color === 0) return 1
	if (color === 2) return 3
	if (color === 3) return 1
	if (color === 4) return 2
	if (color === 6) return 4
	return 0
}

function bitDepthAllowed(color: number, bitDepth: number): boolean {
	if (color === 0) return [1, 2, 4, 8, 16].includes(bitDepth)
	if (color === 3) return [1, 2, 4, 8].includes(bitDepth)
	if (color === 2 || color === 4 || color === 6) return bitDepth === 8 || bitDepth === 16
	return false
}

function unfilter(
	raw: Buffer,
	height: number,
	rowBytes: number,
	filterUnit: number,
	label: string
) {
	const pixels = Buffer.alloc(height * rowBytes)
	let src = 0
	const paeth = (a: number, b: number, c: number) => {
		const p = a + b - c
		const pa = Math.abs(p - a)
		const pb = Math.abs(p - b)
		const pc = Math.abs(p - c)
		if (pa <= pb && pa <= pc) return a
		if (pb <= pc) return b
		return c
	}
	for (let y = 0; y < height; y++) {
		if (src >= raw.length) unsupportedPng(label, "truncated")
		const filter = raw[src++] ?? 0
		if (filter > 4) unsupportedPng(label, `filter ${filter}`)
		const row = pixels.subarray(y * rowBytes, (y + 1) * rowBytes)
		const prev = y > 0 ? pixels.subarray((y - 1) * rowBytes, y * rowBytes) : null
		for (let i = 0; i < rowBytes; i++) {
			if (src >= raw.length) unsupportedPng(label, "truncated")
			const value = raw[src++] ?? 0
			const left = i >= filterUnit ? row[i - filterUnit]! : 0
			const up = prev ? prev[i]! : 0
			const upLeft = prev && i >= filterUnit ? prev[i - filterUnit]! : 0
			let decoded = value
			if (filter === 1) decoded = (value + left) & 255
			else if (filter === 2) decoded = (value + up) & 255
			else if (filter === 3) decoded = (value + Math.floor((left + up) / 2)) & 255
			else if (filter === 4) decoded = (value + paeth(left, up, upLeft)) & 255
			row[i] = decoded
		}
	}
	return pixels
}

function readSample(row: Buffer, bitDepth: number, index: number): number {
	if (bitDepth === 16) {
		const offset = index * 2
		return ((row[offset] ?? 0) << 8) | (row[offset + 1] ?? 0)
	}
	if (bitDepth === 8) return row[index] ?? 0
	const bitIndex = index * bitDepth
	const byte = row[bitIndex >> 3] ?? 0
	const shift = 8 - bitDepth - (bitIndex & 7)
	return (byte >> shift) & ((1 << bitDepth) - 1)
}

function toByte(sample: number, bitDepth: number): number {
	if (bitDepth === 16) return sample >> 8
	if (bitDepth === 8) return sample
	const max = (1 << bitDepth) - 1
	return Math.round((sample * 255) / max)
}

function writePixel(
	rgba: Buffer,
	out: number,
	color: number,
	sample: (channel: number) => number,
	plte: Buffer | undefined,
	trns: Buffer | undefined,
	bitDepth: number
) {
	if (color === 3) {
		const index = sample(0)
		const palette = plte ?? Buffer.alloc(0)
		rgba[out] = palette[index * 3] ?? 0
		rgba[out + 1] = palette[index * 3 + 1] ?? 0
		rgba[out + 2] = palette[index * 3 + 2] ?? 0
		rgba[out + 3] = trns && index < trns.length ? (trns[index] ?? 255) : 255
		return
	}
	if (color === 0 || color === 4) {
		const gray = toByte(sample(0), bitDepth)
		rgba[out] = gray
		rgba[out + 1] = gray
		rgba[out + 2] = gray
		rgba[out + 3] =
			color === 4 ? toByte(sample(1), bitDepth) : transparency(trns, sample(0), bitDepth)
		return
	}
	rgba[out] = toByte(sample(0), bitDepth)
	rgba[out + 1] = toByte(sample(1), bitDepth)
	rgba[out + 2] = toByte(sample(2), bitDepth)
	rgba[out + 3] = color === 6 ? toByte(sample(3), bitDepth) : 255
}

/** Color types 0 and 2 can name one transparent sample in tRNS. */
function transparency(trns: Buffer | undefined, sample: number, bitDepth: number): number {
	if (!trns || trns.length < 2) return 255
	const key = trns.readUInt16BE(0) & ((1 << Math.min(bitDepth, 16)) - 1)
	return sample === key ? 0 : 255
}
