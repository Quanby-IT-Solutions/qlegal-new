import type { Response } from "express"
import {
	embedSignature,
	notarialFrameScale,
	REFERENCE_FRAME,
	referenceDocumentCard,
} from "@repo/notarial-pdf"
import {
	concatTransformationMatrix,
	type PDFFont,
	type PDFImage,
	type PDFPage,
	PDFDocument,
	popGraphicsState,
	pushGraphicsState,
	rgb,
	StandardFonts,
} from "pdf-lib"

/** The approved CTC the client receives: Approval letter pages first, then the attached records. */
export function notarialRequestReleasedCopyFilename(referenceNo: string): string {
	const ref = referenceNo.trim().replace(/[^A-Za-z0-9-]+/g, "-") || "request"
	return `Approved-CTC-${ref}.pdf`
}

/** Whether the "Copy of the electronically notarized document" box was ticked at release. */
export function releaseIncludesSealedCopy(items: readonly string[] | null | undefined): boolean {
	return (items ?? []).includes("notarized_document")
}

/**
 * A standard QSign sealed package is the content pages plus one certificate at the end. A
 * single-page file is treated as all content so the stamp is not skipped.
 */
export function sealedPackageCertificatePages(pageCount: number): number {
	return pageCount > 1 ? 1 : 0
}

/** Caption drawn inside the attached sealed copy's footer seal card. */
export const CTC_SEAL_STAMP_TEXT = "CERTIFIED TRUE COPY"

const CTC_STAMP_INK = rgb(0.1, 0.1, 0.1)
/** Helvetica cap-height as a fraction of the font size. */
const CAP_HEIGHT = 0.72
/** Target signature height as a multiple of the ENP name's font size. */
const SIGNATURE_HEIGHT_FACTOR = 2.75
/** Vertical centre of the signature, as a fraction of the name size above the baseline. */
const SIGNATURE_CENTER_ABOVE_BASELINE = 0.2

/**
 * Overlay "CERTIFIED TRUE COPY" and the ENP's signature onto a *copy* of the
 * sealed notarized PDF, inside each attached page's existing footer seal card.
 * The original registry file is never written.
 *
 * The words sit in the card's middle column, at the top, just above the ENP
 * name. The signature is drawn on top of that name, like a pen signature over
 * a printed name: centred on the name, sized to it, with the PNG's own
 * transparency (no backing rectangle, signature line, or signer label). It may
 * spill a little past the card edge, but it is kept out of the court seal and
 * the QR. Certificate pages are left alone. `totalPages` is the sealed
 * package's own count so the card's "Page X of N" geometry stays aligned
 * after the letter is prepended.
 */
export async function stampCertifiedTrueCopyOnSealedPages(
	sealed: Buffer,
	signatureImageDataUrl?: string | null,
	enpName?: string | null
): Promise<Buffer> {
	const pdf = await PDFDocument.load(sealed)
	const totalPages = pdf.getPageCount()
	const firstCertificate = totalPages - sealedPackageCertificatePages(totalPages)
	const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	let signature: PDFImage | null = null
	if (signatureImageDataUrl?.trim()) {
		try {
			signature = await embedSignature(pdf, signatureImageDataUrl)
		} catch {
			// A bad or unreadable signature must not drop the "CERTIFIED TRUE COPY" stamp.
			signature = null
		}
	}
	for (const [index, page] of pdf.getPages().entries()) {
		if (index >= firstCertificate) continue
		drawInDisplayedPageSpace(page, view => {
			drawCertifiedTrueCopyInSealCard(page, {
				pageIndex: index,
				totalPages,
				visualWidth: view.visualWidth,
				visualHeight: view.visualHeight,
				helvetica,
				bold,
				signature,
				enpName: enpName?.trim() || null,
			})
		})
	}
	return Buffer.from(await pdf.save({ useObjectStreams: false }))
}

type DisplayedPageView = {
	visualWidth: number
	visualHeight: number
	matrix: [number, number, number, number, number, number]
	identity: boolean
}

/**
 * Same displayed-page space as `pageFrameView` / `drawInPageView` in
 * `@repo/notarial-pdf` (CropBox and /Rotate). Reimplemented here because those
 * helpers are not part of the package's public exports.
 */
function displayedPageView(page: PDFPage): DisplayedPageView {
	const crop = page.getCropBox()
	const angle = ((page.getRotation().angle % 360) + 360) % 360
	const rotation: 0 | 90 | 180 | 270 =
		angle === 90 || angle === 180 || angle === 270 ? angle : 0
	const swapped = rotation === 90 || rotation === 270
	const visualWidth = swapped ? crop.height : crop.width
	const visualHeight = swapped ? crop.width : crop.height
	const matrix: DisplayedPageView["matrix"] =
		rotation === 90
			? [0, 1, -1, 0, crop.x + crop.width, crop.y]
			: rotation === 180
				? [-1, 0, 0, -1, crop.x + crop.width, crop.y + crop.height]
				: rotation === 270
					? [0, -1, 1, 0, crop.x, crop.y + crop.height]
					: [1, 0, 0, 1, crop.x, crop.y]
	const media = page.getMediaBox()
	const identity =
		rotation === 0 &&
		Math.abs(crop.x) < 0.01 &&
		Math.abs(crop.y) < 0.01 &&
		Math.abs(crop.width - media.width) < 0.01 &&
		Math.abs(crop.height - media.height) < 0.01
	return { visualWidth, visualHeight, matrix, identity }
}

function drawInDisplayedPageSpace(page: PDFPage, paint: (view: DisplayedPageView) => void) {
	const view = displayedPageView(page)
	if (view.identity) {
		paint(view)
		return
	}
	const [a, b, c, d, e, f] = view.matrix
	page.pushOperators(pushGraphicsState(), concatTransformationMatrix(a, b, c, d, e, f))
	paint(view)
	page.pushOperators(popGraphicsState())
}

function sealCardOnPage(
	visualWidth: number,
	visualHeight: number,
	pageIndex: number,
	totalPages: number,
	helvetica: PDFFont
) {
	const scale = notarialFrameScale(visualWidth, visualHeight)
	const labelSize = REFERENCE_FRAME.labelSize * scale
	const labelWidth = helvetica.widthOfTextAtSize(`Page ${pageIndex + 1} of ${totalPages}`, labelSize)
	const labelRight = (visualWidth + labelWidth) / 2
	return referenceDocumentCard(visualWidth, visualHeight, labelRight)
}

function drawCertifiedTrueCopyInSealCard(
	page: PDFPage,
	drawn: {
		pageIndex: number
		totalPages: number
		visualWidth: number
		visualHeight: number
		helvetica: PDFFont
		bold: PDFFont
		signature: PDFImage | null
		enpName: string | null
	}
) {
	const card = sealCardOnPage(
		drawn.visualWidth,
		drawn.visualHeight,
		drawn.pageIndex,
		drawn.totalPages,
		drawn.helvetica
	)
	if (!card) return

	const scale = card.width / REFERENCE_FRAME.cardWidth
	const textX = card.x + card.width * REFERENCE_FRAME.textX
	const column = card.width * REFERENCE_FRAME.textW
	const nameSize = REFERENCE_FRAME.nameSize * scale
	const border = REFERENCE_FRAME.cardBorder * scale
	const nameBaseline = card.y + card.height * (1 - REFERENCE_FRAME.nameBaselineFromTop)
	const nameCapTop = nameBaseline + nameSize * CAP_HEIGHT

	let ctcSize = nameSize
	const maxTextWidth = Math.max(8, column - 2 * scale)
	while (
		ctcSize > 5 * scale &&
		drawn.bold.widthOfTextAtSize(CTC_SEAL_STAMP_TEXT, ctcSize) > maxTextWidth
	) {
		ctcSize -= 0.25 * scale
	}
	const ctcWidth = drawn.bold.widthOfTextAtSize(CTC_SEAL_STAMP_TEXT, ctcSize)
	const size = ctcWidth > maxTextWidth ? ctcSize * (maxTextWidth / ctcWidth) : ctcSize
	const width = drawn.bold.widthOfTextAtSize(CTC_SEAL_STAMP_TEXT, size)
	const topLimit = card.y + card.height - border - 1.25 * scale
	const aboveName = nameCapTop + 1.25 * scale
	const ctcBaseline = Math.max(aboveName, topLimit - size * CAP_HEIGHT)

	page.drawText(CTC_SEAL_STAMP_TEXT, {
		x: textX + Math.max(0, (column - width) / 2),
		y: ctcBaseline,
		size,
		font: drawn.bold,
		color: CTC_STAMP_INK,
	})

	if (!drawn.signature) return

	// Height first (about 2.5–3× the name), aspect kept. Width may exceed the
	// printed name and spill a little past the card, but is clamped between the
	// court seal and the QR so those stay clear.
	const aspect = drawn.signature.width / Math.max(1, drawn.signature.height)
	let sigHeight = nameSize * SIGNATURE_HEIGHT_FACTOR
	let sigWidth = sigHeight * aspect
	if (sigWidth > column) {
		sigWidth = column
		sigHeight = sigWidth / aspect
	}
	const sigCenterY = nameBaseline + nameSize * SIGNATURE_CENTER_ABOVE_BASELINE
	page.drawImage(drawn.signature, {
		x: textX + (column - sigWidth) / 2,
		y: sigCenterY - sigHeight / 2,
		width: sigWidth,
		height: sigHeight,
	})
}

/**
 * Merge PDFs in order into ONE document (pdf-lib `copyPages`). The first part's pages come
 * first. A part that cannot be read (for example an encrypted package) fails loudly: the
 * client must never receive an approval letter that lists records which are not attached.
 */
export async function mergePdfBuffers(parts: readonly Buffer[]): Promise<Buffer> {
	const out = await PDFDocument.create()
	for (const [index, part] of parts.entries()) {
		let source: PDFDocument
		try {
			source = await PDFDocument.load(part)
		} catch (err) {
			throw new Error(
				`PDF part ${index + 1} of ${parts.length} could not be merged: ${String(err).slice(0, 200)}`
			)
		}
		const pages = await out.copyPages(source, source.getPageIndices())
		for (const page of pages) out.addPage(page)
	}
	return Buffer.from(await out.save())
}

/**
 * An Express-shaped sink that keeps the bytes a streaming service would have sent, so a
 * service that only knows how to answer an HTTP response can be read into memory.
 */
export function createPdfCapture(): { res: Response; bytes: () => Buffer | null } {
	let captured: Buffer | null = null
	const sink = {
		req: undefined,
		headersSent: false,
		setHeader() {
			return sink
		},
		status() {
			return sink
		},
		send(body: Buffer | string) {
			captured = Buffer.isBuffer(body) ? body : Buffer.from(body)
			sink.headersSent = true
			return sink
		},
	}
	return { res: sink as unknown as Response, bytes: () => captured }
}
