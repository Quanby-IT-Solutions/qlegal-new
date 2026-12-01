import {
	PDFDocument,
	rgb,
	setCharacterSpacing,
	StandardFonts,
	type PDFFont,
	type PDFImage,
	type PDFPage,
} from "pdf-lib"

import { type NotarialAssets } from "./assets.js"
import { NotarialRenderError } from "./errors.js"
import {
	formatCalendarDate,
	formatManilaSignedStamp,
	formatManilaSwornDate,
} from "./format-dates.js"
import {
	A4_PAGE_HEIGHT,
	A4_PAGE_WIDTH,
	FRAME_MARGIN,
	LOGO_HEIGHT,
	LOGO_TOP,
	SEAL_CARD_BOTTOM,
	SEAL_CARD_HEIGHT,
} from "./frame-geometry.js"
import { decodeSignatureImage, imageKindFromMagic } from "./merge-signatures.js"
import {
	drawPendingField,
	PENDING_CAPTION_INK,
	PENDING_INK,
	type PendingFieldText,
} from "./pending-field.js"
import { trimSignaturePngToInk } from "./render-frame.js"
import {
	type EdstStatus,
	type NotarizationMode,
	type RenderedAffiant,
	type RenderedNotary,
} from "./render-model.js"
import { addLinkAnnotation, drawLinkedQrCode, MUTED } from "./stamp-verification.js"

const SC_PORTALS_URL = "https://sc.judiciary.gov.ph/accredited-enp-verification-portals"
const SC_PORTALS_LABEL = "SC Microsite Page showing the ENP Verification Portals"

/** First page holds the sworn statement, so fewer signer rows fit. */
const FIRST_PAGE_ROWS = 8
const NEXT_PAGE_ROWS = 12

const LEFT = FRAME_MARGIN + 8
const RIGHT = A4_PAGE_WIDTH - FRAME_MARGIN - 8
const TOP = A4_PAGE_HEIGHT - LOGO_TOP - LOGO_HEIGHT - 16
const BOTTOM = SEAL_CARD_BOTTOM + SEAL_CARD_HEIGHT + 16
const WIDTH = RIGHT - LEFT

const HEADER_HEIGHT = 18
const TABLE_GAP = 8
const SIGNER_SIZE = 8
const SIGNER_LINE = 11
const SIGNER_ROW_MIN = 18
const SC_LINK_HEIGHT = 32
/** Top of the SC link box. Closing content ends at or above the box bottom (y=102). */
const SC_LINK_TOP = BOTTOM + SC_LINK_HEIGHT
const VERIFY_QR_SIZE = 90
const NAME_SIZE = 9
const NAME_LINE = 11
const NOTARY_PAD = 8
const NOTARY_SEAL_SLOT = 46
const NOTARY_COLUMN_GAP = 8
/** QR origin, measured from the text origin. Column width is this minus the gap. */
const NOTARY_QR_SHIFT = 158
const NOTARY_QR_SIZE = 46
const NOTARY_SIGNATURE_GAP = 10
const NOTARY_SIGNATURE_WIDTH = 90
const NOTARY_SIGNATURE_HEIGHT = 28
const NOTARY_LINE_SIZE = 8
const NOTARY_LINE_LEADING = 11
/** A pending table cell is sized as this many text lines, so a field fits. */
const PENDING_CELL_LINES = 2
const PENDING_CELL_INSET = 2.5

const NOTARY_BASE_HEIGHT = 78
const NOTARY_BASE_ROLL_LINES = 3

export const INK = rgb(0.08, 0.09, 0.11)
const RULE = rgb(0.35, 0.37, 0.4)
const HEADER_FILL = rgb(0.93, 0.94, 0.95)

const MODE_LABELS: Record<NotarizationMode, string> = {
	REN: "REN (Remote Electronic Notarization)",
	IEN: "IEN (In-person Electronic Notarization)",
}

const EDST_LABELS: Record<EdstStatus, string> = {
	PAID: "eDST PAID",
	NOT_PAID: "eDST NOT PAID",
	EXEMPT: "eDST EXEMPT",
}

export type JuratEnb = {
	docNo: number
	pageNo: number
	month: number
	seriesYear: number
}

/**
 * Everything a PREVIEW cannot know yet, in one visual language.
 *
 * Absent on a real notarization, where every one of these is already decided.
 * Each boxed entry is painted by {@link drawPendingField} inside the exact
 * cell its real value would occupy, so the preview stays an honest picture of
 * the final layout while being unmistakably unfilled.
 *
 * The captions are not interchangeable. A signer's ID cells fill at SIGNING
 * and the notary's cells fill at NOTARIZATION — two different actions by two
 * different people — and saying which is the point of the caption. Getting
 * those the wrong way round would tell a signer that someone else will
 * provide their ID.
 */
export type JuratPreviewText = {
	/** The ENB entry cell. No number has been allocated. */
	enb: PendingFieldText
	/**
	 * The notary's signature slot.
	 *
	 * Their profile signature is deliberately NOT drawn: in the slot it reads
	 * as already-signed, which is the one thing a preview must never imply.
	 * The slot keeps its exact position and size — only its contents change,
	 * from an image to a field.
	 */
	signature: PendingFieldText
	/** The eDST box. Neither status nor reference is chosen until the act. */
	edst: PendingFieldText
	/** A signer's "valid ID and number" cell, before they present one. */
	signerId: PendingFieldText
	/** A signer's "date and place of issuance" cell. */
	signerIssuance: PendingFieldText
	/**
	 * Replaces the underlined sworn-date phrase.
	 *
	 * Inline inside the SUBSCRIBED AND SWORN sentence, where a box would fight
	 * the typography — so it stays bold and underlined and is merely recoloured
	 * into the pending blue, which is enough to read it as part of the system.
	 */
	swornDate: string
	/**
	 * Replaces the `Digitally signed on …` line.
	 *
	 * A status, not a field: it describes the PAdES stamp rather than naming
	 * something that will be drawn in a cell, so it is a caption-coloured line
	 * and not a box.
	 */
	signedStamp: string
}

export type JuratSnapshot = {
	notary: RenderedNotary
	signers: RenderedAffiant[]
	notarizedAt: Date
	ipLocation: string | null
	mode: NotarizationMode
	edstStatus: EdstStatus
	edstReference?: string | null
	/**
	 * The rest of the PAID eDST detail block, as the ACT recorded it.
	 *
	 * Optional because three kinds of act legitimately have none: a NOT_PAID or
	 * EXEMPT one asserts no payment, and a jurat sealed before NI9 recorded none
	 * of this. The composed certificate's box simply prints fewer lines, which
	 * is what it did before the block existed.
	 *
	 * The LEGACY appended renderer (`renderJuratPage`, this file) does not draw
	 * them: its eDST box is its own v1-era geometry, sized from the reference
	 * string, and widening it would move a box on a page whose only remaining
	 * callers are documents whose certificate is appended at the act. They get
	 * the label and the reference, exactly as they always have.
	 */
	edstAmount?: string | null
	edstPaidAt?: Date | null
	edstDsCode?: string | null
	edstDocType?: string | null
	/** Per-stamp amount + ATC when the instrument carries more than one stamp. */
	edstStamps?: ReadonlyArray<{ amount?: string | null; dsCode?: string | null }> | null
	enb: JuratEnb
	/** Live Notarial Registry ID. Carried on the snapshot; the sealed PDF does not print it. */
	notarialRegistryId?: string
	/**
	 * QLegal host patch (T-015b): the host's own clause wording for a non-CTC act, which the
	 * act's resolve redraws instead of the template. `{{pages}}` is filled at draw time.
	 */
	clauseOverride?: string
	verifyUrl: string
	/** PNG or JPEG bytes. The snapshot stores only a storage path. */
	sealImage: Uint8Array
	/**
	 * Set only when rendering a preview. When present, `enb`, `edstStatus` and
	 * `notarizedAt` are NOT drawn — the strings here are drawn in their place.
	 */
	preview?: JuratPreviewText
}

/**
 * Append one or more A4 jurat pages and return how many were added.
 *
 * Logos and the per-page seal card are not drawn here. The caller applies
 * {@link renderNotarialFrame} afterwards so those stay in one place.
 * The page is pure: it paints the snapshot it is given and does not read
 * storage or the network. Signer ID numbers are printed in full.
 */
/**
 * Images already embedded on `pdf`.
 *
 * Phase B embeds the seal, both logos and the signature once, then hands the
 * same objects here and to {@link renderNotarialFrame}. Absent fields fall
 * back to embedding from bytes so a renderer test stays standalone.
 */
export type PreEmbeddedNotarialImages = {
	seal?: PDFImage
	signature?: PDFImage
	notarioLogo?: PDFImage
	quanbyLogo?: PDFImage
}

export async function renderJuratPage(
	pdf: PDFDocument,
	snapshot: JuratSnapshot,
	assets: NotarialAssets,
	embedded?: PreEmbeddedNotarialImages
): Promise<number> {
	if (assets.notarioPhLogo.byteLength === 0 || assets.quanbyLegalLogo.byteLength === 0) {
		throw new NotarialRenderError("Notarial logos are empty")
	}

	// Measure on a throwaway document so a details row that cannot fit leaves
	// the caller's PDF untouched — no fonts, images, or pages.
	const plan = planJurat(snapshot, await loadFonts(await PDFDocument.create()))

	const seal = embedded?.seal ?? (await embedSeal(pdf, snapshot.sealImage))
	// A preview draws a placeholder in the signature slot, so the image is not
	// embedded at all — not embedded and then left unused. The seal still is:
	// the seal is the notary's commission, not their assent.
	const signature = snapshot.preview
		? null
		: (embedded?.signature ?? (await embedSignature(pdf, snapshot.notary.signatureDataUrl)))
	const fonts = await loadFonts(pdf)

	for (const slice of plan) {
		const page = pdf.addPage([A4_PAGE_WIDTH, A4_PAGE_HEIGHT])
		drawSlice(pdf, page, snapshot, fonts, slice, { seal, signature })
	}
	return plan.length
}

async function loadFonts(pdf: PDFDocument): Promise<Fonts> {
	const times = await pdf.embedFont(StandardFonts.TimesRoman)
	const timesBold = await pdf.embedFont(StandardFonts.TimesRomanBold)
	const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
	const helveticaBold = await pdf.embedFont(StandardFonts.HelveticaBold)
	return {
		times,
		timesBold,
		helvetica,
		helveticaBold,
		clean: value => sanitizeWinAnsi(value, helvetica),
	}
}

type Fonts = {
	times: PDFFont
	timesBold: PDFFont
	helvetica: PDFFont
	helveticaBold: PDFFont
	clean: (value: string) => string
}

type Embedded = {
	seal: PDFImage
	/**
	 * Null on a preview, where the slot gets a placeholder instead. Not
	 * "missing": {@link embedSignature} is never reached in preview mode, so a
	 * notary with no usable signature image can still be previewed.
	 */
	signature: PDFImage | null
}

const SIGNER_COLUMNS = [WIDTH * 0.32, WIDTH * 0.36, WIDTH * 0.32]

/** Inner width of a signer column, after the cell padding. */
export function signerColumnInnerWidth(index: number): number {
	return (SIGNER_COLUMNS[index] ?? 0) - 8
}

/** Body-row height for a cell that wraps to `lineCount` lines. */
export function signerRowHeight(lineCount: number): number {
	return Math.max(SIGNER_ROW_MIN, 8 + Math.max(lineCount, 1) * SIGNER_LINE)
}

const DETAIL_HEADER = 18
const DETAIL_BOX_PAD = 8

type DetailRow = { label: string; lines: string[]; height: number }

type JuratSlice = {
	sworn: boolean
	signers: RenderedAffiant[]
	notary: boolean
	details: DetailRow[]
	tail: boolean
}

function blankSlice(): JuratSlice {
	return { sworn: false, signers: [], notary: false, details: [], tail: false }
}

/**
 * Pages of signers, then detail rows. The ENB, eDST, verification QR and SC
 * link are only on the last slice. A row that cannot fit on a fresh
 * continuation page, or that cannot share the last page with the closing
 * block, throws before any page is added.
 */
function planJurat(snapshot: JuratSnapshot, fonts: Fonts): JuratSlice[] {
	const details = preparedDetails(snapshot, fonts)
	const slices: JuratSlice[] = []
	let current: JuratSlice = { ...blankSlice(), sworn: true }
	let y = TOP - swornBlockHeight(snapshot, fonts)
	const signerHeights = snapshot.signers.map(signer => rowHeightFor(signer, snapshot, fonts))
	let signerIndex = 0

	if (snapshot.signers.length === 0) {
		y -= HEADER_HEIGHT + TABLE_GAP
	}

	while (signerIndex < snapshot.signers.length) {
		const cap = slices.length === 0 ? FIRST_PAGE_ROWS : NEXT_PAGE_ROWS
		if (current.signers.length >= cap) {
			slices.push(current)
			current = blankSlice()
			y = TOP
			continue
		}
		const header = current.signers.length === 0 ? HEADER_HEIGHT : 0
		const height = signerHeights[signerIndex] ?? SIGNER_ROW_MIN
		if (y - header - height < BOTTOM && current.signers.length > 0) {
			slices.push(current)
			current = blankSlice()
			y = TOP
			continue
		}
		y -= header + height
		current.signers.push(snapshot.signers[signerIndex]!)
		signerIndex += 1
	}
	if (snapshot.signers.length > 0) y -= TABLE_GAP

	const notaryHeight = notaryBlockHeight(snapshot, fonts)
	if (notaryHeight > TOP - BOTTOM) {
		throw new NotarialRenderError("Jurat notary block does not fit")
	}
	if (y - notaryHeight < BOTTOM) {
		slices.push(current)
		current = blankSlice()
		y = TOP
	}
	current.notary = true
	y -= notaryHeight + TABLE_GAP

	let detailIndex = 0
	let origin = y
	let body = 0
	const drop = tailDrop(snapshot, fonts)
	while (detailIndex < details.length) {
		const remaining = details.slice(detailIndex)
		const remainingBody = remaining.reduce((sum, row) => sum + row.height, 0)
		if (fitsWithTail(origin, body + remainingBody, drop)) {
			current.details.push(...remaining)
			current.tail = true
			break
		}
		const row = remaining[0]!
		if (!fitsRow(origin, body + row.height)) {
			if (body === 0 && origin === TOP) {
				throw new NotarialRenderError("Jurat details do not fit")
			}
			slices.push(current)
			current = blankSlice()
			y = TOP
			origin = y
			body = 0
			continue
		}
		if (remaining.length === 1 && !fitsWithTail(origin, body + row.height, drop)) {
			if (body === 0 && origin === TOP) {
				throw new NotarialRenderError("Jurat details do not fit")
			}
			slices.push(current)
			current = blankSlice()
			y = TOP
			origin = y
			body = 0
			continue
		}
		current.details.push(row)
		body += row.height
		detailIndex += 1
	}
	if (!current.tail) {
		throw new NotarialRenderError("Jurat details do not fit")
	}
	slices.push(current)
	return slices
}

/** Detail box bottom and the verification QR both stay above the SC link. */
function fitsWithTail(origin: number, body: number, drop: number): boolean {
	const detailsBottom = origin - DETAIL_HEADER - body - DETAIL_BOX_PAD
	const qrBottom = origin - drop
	return detailsBottom >= SC_LINK_TOP && qrBottom >= SC_LINK_TOP
}

/** A non-final details slice may use the space down to the seal-card gap. */
function fitsRow(origin: number, body: number): boolean {
	return origin - DETAIL_HEADER - body - DETAIL_BOX_PAD >= BOTTOM
}

function rowHeightFor(signer: RenderedAffiant, snapshot: JuratSnapshot, fonts: Fonts): number {
	return signerRowHeight(Math.max(...cellLineCounts(signer, snapshot, fonts), 1))
}

/**
 * Lines each cell needs. A pending field counts as two, which is what buys it
 * enough height for a label over a caption inside the row.
 */
function cellLineCounts(signer: RenderedAffiant, snapshot: JuratSnapshot, fonts: Fonts): number[] {
	return signerCells(signer, snapshot, fonts).map((cell, index) =>
		cell.kind === "pending"
			? PENDING_CELL_LINES
			: wrapText(cell.text, fonts.helvetica, SIGNER_SIZE, signerColumnInnerWidth(index)).length
	)
}

function drawSlice(
	pdf: PDFDocument,
	page: PDFPage,
	snapshot: JuratSnapshot,
	fonts: Fonts,
	slice: JuratSlice,
	images: Embedded
) {
	let y = TOP
	if (slice.sworn) y = drawSwornStatement(page, snapshot, fonts, y)
	if (slice.sworn || slice.signers.length > 0)
		y = drawSignerTable(page, slice.signers, snapshot, fonts, y)
	if (slice.notary) y = drawNotaryBlock(page, snapshot, fonts, images, y) - TABLE_GAP
	if (slice.details.length > 0) {
		drawDetailSlice(page, slice.details, fonts, y)
		if (slice.tail) {
			drawEnbColumn(page, snapshot, fonts, y)
			drawScLink(pdf, page, fonts)
		}
	}
}

/**
 * The bold, underlined date phrase.
 *
 * One helper because the phrase is measured in {@link swornBlockHeight} and
 * drawn in {@link drawSwornStatement}; a preview override applied in only one
 * of them would plan the page against a different string than it paints.
 */
function swornDatePhrase(snapshot: JuratSnapshot): string {
	return snapshot.preview?.swornDate ?? formatManilaSwornDate(snapshot.notarizedAt)
}

function drawSwornStatement(
	page: PDFPage,
	snapshot: JuratSnapshot,
	fonts: Fonts,
	top: number
): number {
	const title = "JURAT"
	const titleSize = 13
	const titleWidth = fonts.timesBold.widthOfTextAtSize(title, titleSize)
	page.drawText(title, {
		x: LEFT + (WIDTH - titleWidth) / 2,
		y: top - 20,
		size: titleSize,
		font: fonts.timesBold,
		color: INK,
	})

	const datePhrase = fonts.clean(swornDatePhrase(snapshot))
	const pieces: Piece[] = [
		{
			text: "SUBSCRIBED AND SWORN to before me through electronic means this ",
			font: fonts.times,
			size: 10,
			underline: false,
		},
		{
			text: datePhrase,
			font: fonts.timesBold,
			size: 10,
			underline: true,
			// A box here would fight the running sentence it sits inside, so the
			// pending blue is what ties it to the other placeholders.
			color: snapshot.preview ? PENDING_INK : INK,
		},
		{
			text: ", in accordance with the Rules on Electronic Notarization, with the affiant showing the following competent evidence of identity.",
			font: fonts.times,
			size: 10,
			underline: false,
		},
	]
	const textBottom = drawPieces(
		page,
		pieces.map(piece => ({ ...piece, text: fonts.clean(piece.text) })),
		LEFT + 8,
		top - 38,
		WIDTH - 16,
		13
	)
	const boxBottom = textBottom - 6
	strokeBox(page, LEFT, boxBottom, WIDTH, top - boxBottom)
	return boxBottom - 14
}

/** A printed value, or a field waiting for one. */
type SignerCell = { kind: "text"; text: string } | { kind: "pending"; field: PendingFieldText }

/**
 * The three printed columns for one affiant.
 *
 * Every SEALED notarization has all four identity fields — the pending record
 * is not written until it does — so the blank branches only ever run on a
 * PREVIEW. There, a signer who has not presented their ID yet gets a pending
 * FIELD in the cell rather than placeholder prose, with a caption naming
 * SIGNING as the action that fills it. That distinction matters to the person
 * reading it: these two cells are theirs to fill, unlike every other
 * placeholder on the page, which is the notary's.
 */
function signerCells(signer: RenderedAffiant, snapshot: JuratSnapshot, fonts: Fonts): SignerCell[] {
	const idType = signer.idType.trim()
	const idNumber = signer.idNumber.trim()
	const issuedOn = signer.idIssuedOn.trim()
	const issuedPlace = signer.idIssuedPlace.trim()
	const preview = snapshot.preview

	const text = (value: string): SignerCell => ({ kind: "text", text: fonts.clean(value) })

	const identity: SignerCell =
		!idType && !idNumber && preview
			? { kind: "pending", field: preview.signerId }
			: text(idNumber ? `${idType} No. ${idNumber}` : idType)

	const issuance: SignerCell =
		!issuedOn && !issuedPlace && preview
			? { kind: "pending", field: preview.signerIssuance }
			: text(
					[issuedOn ? formatCalendarDate(issuedOn) : "", issuedPlace].filter(Boolean).join(" | ")
				)

	return [text(signer.name), identity, issuance]
}

function drawSignerTable(
	page: PDFPage,
	rows: RenderedAffiant[],
	snapshot: JuratSnapshot,
	fonts: Fonts,
	top: number
): number {
	const headers = ["NAME OF SIGNERS", "VALID ID AND NUMBER", "DATE AND PLACE OF ISSUANCE"]
	let y = top
	drawHeaderRow(page, fonts, y, SIGNER_COLUMNS, headers)
	y -= HEADER_HEIGHT
	for (const signer of rows) {
		const height = drawBodyRow(page, fonts, y, signerCells(signer, snapshot, fonts))
		y -= height
	}
	return y - TABLE_GAP
}

function drawHeaderRow(
	page: PDFPage,
	fonts: Fonts,
	top: number,
	columns: number[],
	headers: string[]
) {
	const height = 18
	let x = LEFT
	headers.forEach((header, index) => {
		const width = columns[index] ?? 0
		page.drawRectangle({
			x,
			y: top - height,
			width,
			height,
			color: HEADER_FILL,
			borderColor: RULE,
			borderWidth: 0.6,
		})
		page.drawText(header, {
			x: x + 4,
			y: top - 12,
			size: 7,
			font: fonts.helveticaBold,
			color: INK,
		})
		x += width
	})
}

function drawBodyRow(page: PDFPage, fonts: Fonts, top: number, cells: SignerCell[]): number {
	const wrapped = cells.map((cell, index) =>
		cell.kind === "pending"
			? null
			: wrapText(cell.text, fonts.helvetica, SIGNER_SIZE, signerColumnInnerWidth(index))
	)
	const lineCounts = wrapped.map(lines => lines?.length ?? PENDING_CELL_LINES)
	const height = signerRowHeight(Math.max(...lineCounts, 1))
	let x = LEFT
	cells.forEach((cell, index) => {
		const width = SIGNER_COLUMNS[index] ?? 0
		page.drawRectangle({
			x,
			y: top - height,
			width,
			height,
			borderColor: RULE,
			borderWidth: 0.4,
		})
		if (cell.kind === "pending") {
			// Inside the cell the value would fill, inset so the pending border
			// does not sit on the table rule.
			drawPendingField(
				page,
				fonts,
				{
					x: x + PENDING_CELL_INSET,
					y: top - height + PENDING_CELL_INSET,
					width: width - PENDING_CELL_INSET * 2,
					height: height - PENDING_CELL_INSET * 2,
				},
				cell.field
			)
		} else {
			wrapped[index]?.forEach((line, lineIndex) => {
				page.drawText(line, {
					x: x + 4,
					y: top - 12 - lineIndex * SIGNER_LINE,
					size: SIGNER_SIZE,
					font: fonts.helvetica,
					color: INK,
				})
			})
		}
		x += width
	})
	return height
}

function notaryTextX(): number {
	return LEFT + NOTARY_PAD + NOTARY_SEAL_SLOT + NOTARY_COLUMN_GAP
}

function notaryQrX(): number {
	return notaryTextX() + NOTARY_QR_SHIFT
}

/** Text column ending one gap before the notary QR. */
function notaryColumnWidth(): number {
	return notaryQrX() - notaryTextX() - NOTARY_COLUMN_GAP
}

function notarySignatureX(): number {
	return notaryQrX() + NOTARY_QR_SIZE + NOTARY_SIGNATURE_GAP
}

function notaryCopy(snapshot: JuratSnapshot, fonts: Fonts) {
	const column = notaryColumnWidth()
	const nameLines = wrapText(
		fonts.clean(snapshot.notary.name.toUpperCase()),
		fonts.timesBold,
		NAME_SIZE,
		column
	)
	const rollLines = [
		`Roll of Attorneys No. ${snapshot.notary.rollNumber}`,
		"Electronic Notary Public",
		"Republic of the Philippines",
	].flatMap(line => wrapText(fonts.clean(line), fonts.helvetica, NOTARY_LINE_SIZE, column))
	const nameExtra = Math.max(0, nameLines.length - 1) * NAME_LINE
	const rollExtra = Math.max(0, rollLines.length - NOTARY_BASE_ROLL_LINES) * NOTARY_LINE_LEADING
	return {
		nameLines,
		rollLines,
		height: NOTARY_BASE_HEIGHT + nameExtra + rollExtra,
		nameExtra,
		rollExtra,
	}
}

/**
 * The unsigned signature slot, styled like a plotted signature FIELD.
 *
 * Borrowed deliberately from the field-placement editor — dashed border,
 * light tint, small centred label — because that is the vocabulary this
 * audience already reads as "somebody signs here later". An empty box would
 * read as a rendering fault, and the real ink signature reads as done.
 *
 * Fills the slot it is given and nothing outside it, so the preview's layout
 * is the notarized layout. The label wraps and is vertically centred; a label
 * too long for the slot is clipped line-wise rather than overflowing onto the
 * QR beside it.
 */
function notaryBlockHeight(snapshot: JuratSnapshot, fonts: Fonts): number {
	return notaryCopy(snapshot, fonts).height
}

function drawNotaryBlock(
	page: PDFPage,
	snapshot: JuratSnapshot,
	fonts: Fonts,
	images: Embedded,
	top: number
): number {
	const copy = notaryCopy(snapshot, fonts)
	const { nameLines, rollLines, height, nameExtra, rollExtra } = copy
	const bottom = top - height
	strokeBox(page, LEFT, bottom, WIDTH, height)
	const aspect = images.seal.width / images.seal.height
	const w = aspect >= 1 ? NOTARY_SEAL_SLOT : NOTARY_SEAL_SLOT * aspect
	const h = aspect >= 1 ? NOTARY_SEAL_SLOT / aspect : NOTARY_SEAL_SLOT
	page.drawImage(images.seal, {
		x: LEFT + NOTARY_PAD + (NOTARY_SEAL_SLOT - w) / 2,
		y: bottom + (height - h) / 2,
		width: w,
		height: h,
	})
	const textX = notaryTextX()
	nameLines.forEach((line, index) => {
		page.drawText(line, {
			x: textX,
			y: bottom + 56 + nameExtra + rollExtra - index * NAME_LINE,
			size: NAME_SIZE,
			font: fonts.timesBold,
			color: INK,
		})
	})
	rollLines.forEach((line, index) => {
		page.drawText(line, {
			x: textX,
			y: bottom + 42 + rollExtra - index * NOTARY_LINE_LEADING,
			size: NOTARY_LINE_SIZE,
			font: fonts.helvetica,
			color: INK,
		})
	})
	const qrX = notaryQrX()
	drawLinkedQrCode(page, snapshot.verifyUrl, { x: qrX, y: bottom + 16, size: NOTARY_QR_SIZE })
	const signatureX = notarySignatureX()
	const signatureSlot = {
		x: signatureX,
		y: bottom + 40,
		width: NOTARY_SIGNATURE_WIDTH,
		height: NOTARY_SIGNATURE_HEIGHT,
	}
	if (images.signature) {
		page.drawImage(images.signature, signatureSlot)
	} else if (snapshot.preview) {
		// Identical geometry, different contents. See
		// `JuratPreviewText.signature`.
		drawPendingField(page, fonts, signatureSlot, snapshot.preview.signature)
	}
	const signed =
		snapshot.preview?.signedStamp ??
		`Digitally signed on ${formatManilaSignedStamp(snapshot.notarizedAt)}`
	const location = `IP Geolocation: ${snapshot.ipLocation?.trim() ? snapshot.ipLocation : "Not available"}`
	const metaSize = 6.5
	const metaWidth = RIGHT - signatureX - NOTARY_COLUMN_GAP
	// Statuses, not fields: a box around either would claim something is going
	// to be drawn in it. On a preview they take the caption colour instead, so
	// they read as part of the pending system without pretending to be cells.
	const metaInk = snapshot.preview ? PENDING_CAPTION_INK : INK
	page.drawText(fit(fonts.clean(signed), fonts.helvetica, metaSize, metaWidth), {
		x: signatureX,
		y: bottom + 26,
		size: metaSize,
		font: fonts.helvetica,
		color: metaInk,
	})
	page.drawText(fit(fonts.clean(location), fonts.helvetica, metaSize, metaWidth), {
		x: signatureX,
		y: bottom + 14,
		size: metaSize,
		font: fonts.helvetica,
		color: metaInk,
	})
	return bottom
}

const DETAIL_VALUE_WIDTH = WIDTH * 0.56 - 130
const DETAIL_ROW = 14

function detailRows(
	snapshot: JuratSnapshot,
	fonts: Fonts
): Array<{ label: string; lines: string[] }> {
	const notary = snapshot.notary
	const ulas = notary.ulasCompliance?.trim() ? notary.ulasCompliance : "N/A"
	const rows: Array<[string, string]> = [
		["Notarial Commission No.", notary.commissionNumber],
		["Commission Validity", `Valid until ${formatCalendarDate(notary.commissionValidUntil)}`],
		["PTR No.", `${notary.ptrNumber} | ${formatCalendarDate(notary.ptrDate)} | ${notary.ptrPlace}`],
		[
			"IBP Membership No.",
			`${notary.ibpNumber} | ${formatCalendarDate(notary.ibpDate, "short")} | ${notary.ibpChapter}`,
		],
		["ENP's Email Address", notary.enpEmail],
		["ENP's Business Address", notary.businessAddress],
		[
			"MCLE Compliance",
			`${notary.mcleComplianceNumber} | ${formatCalendarDate(notary.mcleComplianceDate)}`,
		],
		["ULAS Compliance", ulas],
		["Mode of Notarization", MODE_LABELS[snapshot.mode]],
	]
	return rows.map(([label, value]) => ({
		label: `${label}:`,
		lines: wrapText(fonts.clean(value), fonts.helvetica, 7, DETAIL_VALUE_WIDTH),
	}))
}

function preparedDetails(snapshot: JuratSnapshot, fonts: Fonts): DetailRow[] {
	return detailRows(snapshot, fonts).map(row => ({
		...row,
		height: Math.max(1, row.lines.length) * DETAIL_ROW,
	}))
}

function tailDrop(snapshot: JuratSnapshot, fonts: Fonts): number {
	const columnWidth = RIGHT - (LEFT + WIDTH * 0.6)
	const reference = referenceLines(snapshot, fonts, columnWidth * 0.48 - 16)
	const edstH = reference.length === 0 ? 36 : Math.max(36, 16 + reference.length * 10)
	return Math.max(18 + VERIFY_QR_SIZE + 64, 64 + edstH)
}

function drawDetailSlice(page: PDFPage, rows: DetailRow[], fonts: Fonts, top: number) {
	const columnWidth = WIDTH * 0.56
	const body = rows.reduce((sum, row) => sum + row.height, 0)
	const height = DETAIL_HEADER + body + DETAIL_BOX_PAD
	strokeBox(page, LEFT, top - height, columnWidth, height)
	page.drawRectangle({
		x: LEFT,
		y: top - DETAIL_HEADER,
		width: columnWidth,
		height: DETAIL_HEADER,
		color: HEADER_FILL,
		borderColor: RULE,
		borderWidth: 0.6,
	})
	page.drawText("NOTARY DETAILS", {
		x: LEFT + 6,
		y: top - 12,
		size: 7,
		font: fonts.helveticaBold,
		color: INK,
	})
	let y = top - DETAIL_HEADER - 14
	for (const row of rows) {
		page.drawText(fonts.clean(row.label), {
			x: LEFT + 6,
			y,
			size: 7,
			font: fonts.helvetica,
			color: MUTED,
		})
		row.lines.forEach((line, index) => {
			page.drawText(line, {
				x: LEFT + 118,
				y: y - index * DETAIL_ROW,
				size: 7,
				font: fonts.helvetica,
				color: INK,
			})
		})
		y -= row.height
	}
}

function drawEnbColumn(page: PDFPage, snapshot: JuratSnapshot, fonts: Fonts, top: number) {
	const x = LEFT + WIDTH * 0.6
	const width = RIGHT - x
	strokeBox(page, x, top - 52, width, 52)
	page.drawText("ENB Document Entry No.", {
		x: x + 8,
		y: top - 14,
		size: 8,
		font: fonts.helveticaBold,
		color: INK,
	})
	page.drawText("Doc No. · Page No. · Month No. · Series Year", {
		x: x + 8,
		y: top - 26,
		size: 6.5,
		font: fonts.helvetica,
		color: INK,
	})
	if (snapshot.preview) {
		// Inside the cell the number would occupy, so the preview shows the box
		// at its real size and position — just unfilled.
		drawPendingField(
			page,
			fonts,
			{ x: x + 8, y: top - 50, width: width - 16, height: 20 },
			snapshot.preview.enb
		)
	} else {
		const entry = `${snapshot.enb.docNo} - ${snapshot.enb.pageNo} - ${snapshot.enb.month} - ${snapshot.enb.seriesYear}`
		const entryWidth = fonts.timesBold.widthOfTextAtSize(entry, 12)
		page.drawText(entry, {
			x: x + (width - entryWidth) / 2,
			y: top - 42,
			size: 12,
			font: fonts.timesBold,
			color: INK,
		})
	}

	const edstTop = top - 64
	const reference = referenceLines(snapshot, fonts, width * 0.48 - 16)
	const edstHeight = reference.length === 0 ? 36 : Math.max(36, 16 + reference.length * 10)
	const edstWidth = width * 0.48
	if (snapshot.preview) {
		// Status and reference are decided together at the act, so the whole
		// box is one pending field rather than a pending label over a blank.
		drawPendingField(
			page,
			fonts,
			{ x, y: edstTop - edstHeight, width: edstWidth, height: edstHeight },
			snapshot.preview.edst
		)
	} else {
		strokeBox(page, x, edstTop - edstHeight, edstWidth, edstHeight)
		page.drawText(EDST_LABELS[snapshot.edstStatus], {
			x: x + 8,
			y: edstTop - 16,
			size: 9,
			font: fonts.helveticaBold,
			color: INK,
		})
		reference.forEach((line, index) => {
			page.drawText(line, {
				x: x + 8,
				y: edstTop - 28 - index * 10,
				size: 7,
				font: fonts.helvetica,
				color: INK,
			})
		})
	}

	page.drawText("ENP Document Verification", {
		x: x + width * 0.52,
		y: edstTop - 12,
		size: 7,
		font: fonts.helvetica,
		color: INK,
	})
	// Same top as the previous 46pt code (edstTop - 18); the extra 44pt grows downward.
	drawLinkedQrCode(page, snapshot.verifyUrl, {
		x: x + width * 0.52,
		y: edstTop - 18 - VERIFY_QR_SIZE,
		size: VERIFY_QR_SIZE,
	})
}

function drawScLink(pdf: PDFDocument, page: PDFPage, fonts: Fonts) {
	const width = 268
	const height = SC_LINK_HEIGHT
	const x = RIGHT - width
	const y = BOTTOM
	strokeBox(page, x, y, width, height)
	page.drawText(fonts.clean(SC_PORTALS_LABEL), {
		x: x + 6,
		y: y + 18,
		size: 7,
		font: fonts.helvetica,
		color: INK,
	})
	page.drawText(SC_PORTALS_URL, {
		x: x + 6,
		y: y + 7,
		size: 6,
		font: fonts.helvetica,
		color: rgb(0.1, 0.25, 0.55),
	})
	addLinkAnnotation(pdf, page, SC_PORTALS_URL, [x, y, x + width, y + height])
}

type Piece = {
	text: string
	font: PDFFont
	size: number
	underline: boolean
	/** Defaults to {@link INK}. The preview's sworn date takes the pending blue. */
	color?: ReturnType<typeof rgb>
}

function drawPieces(
	page: PDFPage,
	pieces: Piece[],
	x: number,
	y: number,
	maxWidth: number,
	lineHeight: number
): number {
	const words: Array<Piece & { width: number }> = []
	for (const piece of pieces) {
		for (const word of piece.text.split(/(\s+)/)) {
			if (!word) continue
			words.push({ ...piece, text: word, width: piece.font.widthOfTextAtSize(word, piece.size) })
		}
	}
	let line: Array<Piece & { width: number }> = []
	let lineWidth = 0
	const flush = () => {
		let cursor = x
		let run = ""
		let runFont = line[0]?.font
		let runSize = line[0]?.size ?? 10
		let runUnderline = line[0]?.underline ?? false
		let runColor = line[0]?.color ?? INK
		let runWidth = 0
		const paint = () => {
			if (!run || !runFont) return
			page.drawText(run, { x: cursor, y, size: runSize, font: runFont, color: runColor })
			if (runUnderline && run.trim()) {
				page.drawLine({
					start: { x: cursor, y: y - 1.2 },
					end: { x: cursor + runWidth, y: y - 1.2 },
					thickness: 0.6,
					color: runColor,
				})
			}
			cursor += runWidth
			run = ""
			runWidth = 0
		}
		for (const word of line) {
			if (
				run &&
				(word.font !== runFont ||
					word.size !== runSize ||
					word.underline !== runUnderline ||
					(word.color ?? INK) !== runColor)
			) {
				paint()
			}
			runFont = word.font
			runSize = word.size
			runUnderline = word.underline
			runColor = word.color ?? INK
			run += word.text
			runWidth += word.width
		}
		paint()
		y -= lineHeight
		line = []
		lineWidth = 0
	}
	for (const word of words) {
		if (line.length > 0 && word.text.trim() && lineWidth + word.width > maxWidth) flush()
		line.push(word)
		lineWidth += word.width
	}
	if (line.length > 0) flush()
	return y
}

/** Wrap on spaces, then break a single word that is wider than the column. */
export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const words = text.split(/\s+/).filter(Boolean)
	if (words.length === 0) return [""]
	const lines: string[] = []
	let current = ""
	const push = (word: string) => {
		if (font.widthOfTextAtSize(word, size) > maxWidth) {
			if (current) {
				lines.push(current)
				current = ""
			}
			let chunk = ""
			for (const char of word) {
				const next = chunk + char
				if (chunk && font.widthOfTextAtSize(next, size) > maxWidth) {
					lines.push(chunk)
					chunk = char
				} else {
					chunk = next
				}
			}
			current = chunk
			return
		}
		const next = current ? `${current} ${word}` : word
		if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next
		else {
			if (current) lines.push(current)
			current = word
		}
	}
	for (const word of words) push(word)
	if (current) lines.push(current)
	return lines
}

function referenceLines(snapshot: JuratSnapshot, fonts: Fonts, maxWidth: number): string[] {
	const reference = snapshot.edstReference?.trim() ?? ""
	if (!reference) return []
	return wrapText(fonts.clean(reference), fonts.helvetica, 7, maxWidth)
}

function swornBlockHeight(snapshot: JuratSnapshot, fonts: Fonts): number {
	const datePhrase = fonts.clean(swornDatePhrase(snapshot))
	const pieces: Piece[] = [
		{
			text: "SUBSCRIBED AND SWORN to before me through electronic means this ",
			font: fonts.times,
			size: 10,
			underline: false,
		},
		{
			text: datePhrase,
			font: fonts.timesBold,
			size: 10,
			underline: true,
			// A box here would fight the running sentence it sits inside, so the
			// pending blue is what ties it to the other placeholders.
			color: snapshot.preview ? PENDING_INK : INK,
		},
		{
			text: ", in accordance with the Rules on Electronic Notarization, with the affiant showing the following competent evidence of identity.",
			font: fonts.times,
			size: 10,
			underline: false,
		},
	]
	const lineCount = countPieceLines(
		pieces.map(piece => ({ ...piece, text: fonts.clean(piece.text) })),
		WIDTH - 16
	)
	return 58 + lineCount * 13
}

function countPieceLines(pieces: Piece[], maxWidth: number): number {
	let lines = 0
	let lineWidth = 0
	let pending = false
	for (const piece of pieces) {
		for (const word of piece.text.split(/(\s+)/)) {
			if (!word) continue
			const width = piece.font.widthOfTextAtSize(word, piece.size)
			if (pending && word.trim() && lineWidth + width > maxWidth) {
				lines += 1
				lineWidth = 0
			}
			lineWidth += width
			pending = true
		}
	}
	return pending ? lines + 1 : 1
}

function fit(text: string, font: PDFFont, size: number, maxWidth: number): string {
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
	let end = text.length
	while (end > 0) {
		const candidate = `${text.slice(0, end)}...`
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) return candidate
		end -= 1
	}
	return "..."
}

function strokeBox(page: PDFPage, x: number, y: number, width: number, height: number) {
	page.drawRectangle({ x, y, width, height, borderColor: RULE, borderWidth: 0.7 })
}

export async function embedSeal(pdf: PDFDocument, bytes: Uint8Array): Promise<PDFImage> {
	const kind = imageKindFromMagic(bytes)
	if (kind !== "png" && kind !== "jpeg") {
		throw new NotarialRenderError("Seal image must be a PNG or JPEG")
	}
	try {
		return kind === "png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes)
	} catch (error) {
		const detail = error instanceof Error ? error.message : "unknown error"
		throw new NotarialRenderError(`Seal image could not be embedded: ${detail}`)
	}
}

export type NotarySignatureCheck =
	| { ok: true; bytes: Uint8Array; kind: "png" | "jpeg" }
	| { ok: false; reason: string }

/**
 * Everything {@link embedSignature} checks, without needing a PDF.
 *
 * Split out so the notarize act can refuse an unusable signature BEFORE
 * Phase A — before an ENB number is taken and a PENDING record written.
 *
 * That ordering is not a nicety. `createPendingRecord` returns an existing
 * pending row UNCHANGED, so a signature frozen onto a snapshot in Phase A is
 * the one every later retry renders with: an undecodable signature discovered
 * in Phase B would make the document impossible to notarize ever again, by
 * anyone. Since "does this decode" needs no rendering, it belongs with the
 * other predictable refusals, where the cost of being wrong is nothing.
 *
 * One definition, used by both callers, so the pre-flight answer and the embed
 * cannot drift apart.
 */
export function checkNotarySignature(dataUrl: string | null): NotarySignatureCheck {
	if (!dataUrl?.trim()) return { ok: false, reason: "Notary signature is missing" }
	const decoded = decodeSignatureImage(dataUrl)
	if (!decoded.ok) {
		return { ok: false, reason: `Notary signature could not be decoded: ${decoded.reason}` }
	}
	const kind = imageKindFromMagic(decoded.image.bytes)
	if (kind !== "png" && kind !== "jpeg") {
		return { ok: false, reason: "Notary signature must be a PNG or JPEG" }
	}
	return { ok: true, bytes: decoded.image.bytes, kind }
}

/**
 * Trim if the strict decoder can; embed untouched if it cannot.
 *
 * The trimmer's PNG decoder verifies chunk CRCs; pdf-lib's embedder does not.
 * A signature whose file is sloppy about CRCs embedded fine for years, so the
 * trim — an enhancement — must never become a new reason to refuse it. The
 * genuinely-undecodable refusal stays where it always was, in
 * {@link checkNotarySignature} before any register number is taken.
 */
function tolerantTrim(bytes: Uint8Array): Uint8Array {
	try {
		return trimSignaturePngToInk(bytes)
	} catch {
		return bytes
	}
}

export async function embedSignature(pdf: PDFDocument, dataUrl: string | null): Promise<PDFImage> {
	const checked = checkNotarySignature(dataUrl)
	if (!checked.ok) throw new NotarialRenderError(checked.reason)
	try {
		// Cropped to the ink so the slot shows a signature, not the blank pad
		// around one. JPEG skips it: the trimmer's decoder is PNG-only, and a
		// JPEG signature is an upload, not a pad export, so it is usually
		// already framed by its author.
		return checked.kind === "png"
			? await pdf.embedPng(tolerantTrim(checked.bytes))
			: await pdf.embedJpg(checked.bytes)
	} catch (error) {
		const detail = error instanceof Error ? error.message : "unknown error"
		throw new NotarialRenderError(`Notary signature could not be embedded: ${detail}`)
	}
}

/** Replace characters StandardFonts cannot encode. The test covers this with Ω. */
export function sanitizeWinAnsi(text: string, font: PDFFont): string {
	let out = ""
	for (const char of text) {
		const glyph = char === "\n" || char === "\r" || char === "\t" ? " " : char
		try {
			font.widthOfTextAtSize(glyph, 10)
			out += glyph
		} catch {
			out += "?"
		}
	}
	return out
}
