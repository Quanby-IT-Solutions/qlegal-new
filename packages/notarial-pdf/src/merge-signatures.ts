import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib"

import {
	effectiveSignatureRotation,
	signatureAutoRotation,
	signatureInkBox,
} from "@repo/qsign-contracts/signature-orientation"
import {
	decodeSignatureImageValue,
	signatureValueProblem,
} from "@repo/qsign-contracts/signature-value"

/**
 * Flattening captured signatures onto the PDF they were placed against.
 *
 * Pure: bytes in, bytes out, no database and no storage. That matters because
 * this runs on the hot path of completing a signature and its output is what
 * gets sealed — so it has to be testable in isolation and free of anything
 * that could make the same inputs produce different bytes.
 *
 * ## Coordinate systems
 *
 * Field geometry is stored top-left-origin, the way a browser measures a
 * rendered page. PDF user space is bottom-left-origin. The conversion is
 * `y_pdf = pageHeight - y_field - height`, and getting it wrong produces
 * signatures mirrored vertically about the page centre — which looks plausible
 * on a symmetric test document and is why {@link mergeSignatures} is tested
 * against an asymmetric placement.
 */

/** A captured signature ready to be drawn. */
export type SignatureToMerge = {
	id: string
	signatureValue: string
	signatureType: string
	x: number
	y: number
	width: number
	height: number
	pageNumber: number
	/**
	 * Clockwise rotation of the field's content, in 90° steps (AD4). The box
	 * itself is the axis-aligned rectangle the initiator placed; rotation turns
	 * what is drawn INSIDE it. Absent or 0 means upright — the pre-AD4 path,
	 * drawn with exactly the call it always was.
	 */
	rotation?: FieldRotation
	/**
	 * T-015: keep typed text strictly inside the field box (shrink, then wrap, then clip with
	 * an ellipsis). Set for printed text/date field values; typed signatures leave it unset and
	 * keep their exact single-line call.
	 */
	fitToBox?: boolean
	/** Typed initials use Helvetica Bold so capitals read as a stamp, not a signature script. */
	bold?: boolean
	/**
	 * Stored field type ("signature" / "initials"). Only signature fields auto-rotate a vertical
	 * mark to horizontal; absent is treated as a signature (every image mark merged before this
	 * field existed on initials was typed text, never an image).
	 */
	fieldType?: string
}

export type FieldRotation = 0 | 90 | 180 | 270

/**
 * Where to draw a rotated field's content, in PDF (bottom-left origin) terms.
 *
 * pdf-lib draws an image (or text) from an anchor point and rotates it
 * COUNTER-clockwise about that anchor. A field rotated clockwise by r is
 * therefore drawn with `rotate: -r`, from the corner of the box where the
 * content's own bottom-left ends up after turning, and with its width and
 * height swapped for 90/270 so the content fills the box:
 *
 * | rotation | anchor (PDF coords) | content w × h |
 * |---|---|---|
 * | 0   | left, bottom  | box w × box h |
 * | 90  | left, top     | box h × box w |
 * | 180 | right, top    | box w × box h |
 * | 270 | right, bottom | box h × box w |
 *
 * `box` is the field in the stored top-left-origin coordinates; the y flip is
 * the same `pageHeight - y - height` the upright path has always used.
 */
export function rotatedPlacement(
	box: { x: number; y: number; width: number; height: number },
	pageHeight: number,
	rotation: FieldRotation = 0
): { x: number; y: number; width: number; height: number; rotateDegrees: number } {
	const left = box.x
	const bottom = pageHeight - box.y - box.height
	const right = left + box.width
	const top = bottom + box.height
	switch (rotation) {
		case 90:
			return { x: left, y: top, width: box.height, height: box.width, rotateDegrees: -90 }
		case 180:
			return { x: right, y: top, width: box.width, height: box.height, rotateDegrees: -180 }
		case 270:
			return { x: right, y: bottom, width: box.height, height: box.width, rotateDegrees: -270 }
		default:
			return { x: left, y: bottom, width: box.width, height: box.height, rotateDegrees: 0 }
	}
}

/** Map a point in the content's own (unrotated) frame to page coordinates. */
function toPage(
	placement: ReturnType<typeof rotatedPlacement>,
	local: { x: number; y: number }
): { x: number; y: number } {
	const radians = (placement.rotateDegrees * Math.PI) / 180
	const cos = Math.round(Math.cos(radians))
	const sin = Math.round(Math.sin(radians))
	return {
		x: placement.x + local.x * cos - local.y * sin,
		y: placement.y + local.x * sin + local.y * cos,
	}
}

/**
 * Largest rectangle with the image's aspect ratio that fits inside the box
 * (`scale = min(w / iw, h / ih)`), centred in it. Offsets are in the box's own
 * bottom-left frame, so a caller turns them with {@link rotatedPlacement}.
 *
 * An image whose aspect already matches the box (within 0.1%) returns the box
 * itself, so a signature that fit before is drawn with exactly the same call,
 * and unusable dimensions fall back to the box rather than throwing.
 */
export function containFit(
	imageWidth: number,
	imageHeight: number,
	boxWidth: number,
	boxHeight: number
): { offsetX: number; offsetY: number; width: number; height: number } {
	const whole = { offsetX: 0, offsetY: 0, width: boxWidth, height: boxHeight }
	if (!(imageWidth > 0) || !(imageHeight > 0) || !(boxWidth > 0) || !(boxHeight > 0)) {
		return whole
	}
	const imageAspect = imageWidth / imageHeight
	const boxAspect = boxWidth / boxHeight
	if (Math.abs(imageAspect / boxAspect - 1) < 1e-3) return whole
	const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight)
	const width = imageWidth * scale
	const height = imageHeight * scale
	return { offsetX: (boxWidth - width) / 2, offsetY: (boxHeight - height) / 2, width, height }
}

/** Why one signature could not be drawn. The merge continues regardless. */
export type MergeSkip = {
	fieldId: string
	reason: "PAGE_MISSING" | "INVALID_IMAGE" | "EMBED_FAILED" | "UNSUPPORTED_TYPE"
	detail: string
}

export type MergeResult = {
	bytes: Buffer
	/** How many signatures were actually drawn. */
	merged: number
	/**
	 * Non-empty when something could not be drawn.
	 *
	 * Reported rather than swallowed: the version this was ported from caught
	 * every per-signature failure with an empty `catch` and carried on, so a
	 * signed copy could be generated and sealed with a signature silently
	 * missing from it. The caller records these on the audit trail.
	 */
	skipped: MergeSkip[]
}

type DecodedImage = { mimeType: string; bytes: Uint8Array }

/** Same allow-list and byte checks as ingest, repeated for stored/legacy ink. */
export const decodeSignatureImage = decodeSignatureImageValue

/**
 * Draw every captured signature onto its page and return the new bytes.
 *
 * Throws only when the source PDF itself cannot be parsed — a document that
 * cannot be opened has no signed copy, and the caller must not seal the
 * original in its place. Per-signature problems are collected into
 * `skipped` instead, because one unusable image should not discard the other
 * nine signatures that are fine.
 */
export async function mergeSignatures(
	originalPdf: Buffer | Uint8Array,
	signatures: SignatureToMerge[]
): Promise<MergeResult> {
	const pdf = await PDFDocument.load(originalPdf)
	const pages = pdf.getPages()
	const skipped: MergeSkip[] = []
	let merged = 0
	// Only embedded when a fit-to-box text field needs measuring (T-015).
	let fitFont: PDFFont | null = null

	for (const signature of signatures) {
		const page = pages[signature.pageNumber - 1]

		if (!page) {
			skipped.push({
				fieldId: signature.id,
				reason: "PAGE_MISSING",
				detail: `Page ${signature.pageNumber} does not exist in a ${pages.length}-page document`,
			})
			continue
		}

		const { height: pageHeight } = page.getSize()
		// A vertical signature image in a horizontal plotted signature field is turned 90°
		// counter-clockwise (270° clockwise) so it lies horizontally, exactly as the preview draws it.
		const autoRotation =
			signature.signatureType !== "typed" && signature.signatureValue.startsWith("data:image")
				? signatureAutoRotation(
						{
							type: signature.fieldType ?? "signature",
							rotation: signature.rotation ?? 0,
							width: signature.width,
							height: signature.height,
							signatureType: signature.signatureType,
						},
						await signatureInkBox(signature.signatureValue)
					)
				: 0
		const rotation = effectiveSignatureRotation(signature.rotation ?? 0, autoRotation)
		// Top-left origin to bottom-left origin. See the module note.
		const placement = rotatedPlacement(signature, pageHeight, rotation)

		const problem = signatureValueProblem(signature.signatureType, signature.signatureValue)
		if (problem) {
			skipped.push({ fieldId: signature.id, reason: "INVALID_IMAGE", detail: problem })
			continue
		}

		if (signature.signatureType === "typed") {
			// Scaled to the field rather than fixed, so a short field does not
			// overflow into the line above it. Nudged up by a fifth of the field
			// height to sit on the signature line rather than its bottom edge.
			// For a rotated field both are measured across the content, and the
			// baseline offset turns with it.
			const fontSize = Math.min(placement.height * 0.7, 24)
			const typedFont = signature.bold ? pdf.embedStandardFont(StandardFonts.HelveticaBold) : null
			if (signature.fitToBox) {
				fitFont ??= pdf.embedStandardFont(StandardFonts.Helvetica)
				const font = typedFont ?? fitFont
				const layout = fitTextToBox(
					signature.signatureValue,
					(text, size) => font.widthOfTextAtSize(text, size),
					placement.width,
					placement.height,
					fontSize
				)
				if (layout) {
					for (const line of layout.lines) {
						const origin = toPage(placement, { x: 0, y: line.y })
						page.drawText(line.text, {
							x: origin.x,
							y: origin.y,
							size: layout.size,
							font,
							color: rgb(0, 0, 0),
							...(rotation === 0 ? {} : { rotate: degrees(placement.rotateDegrees) }),
						})
					}
					merged += 1
					continue
				}
			}
			const baseline = toPage(placement, { x: 0, y: placement.height * 0.2 })
			page.drawText(signature.signatureValue, {
				x: baseline.x,
				y: baseline.y,
				size: fontSize,
				...(typedFont ? { font: typedFont } : {}),
				color: rgb(0, 0, 0),
				...(rotation === 0 ? {} : { rotate: degrees(placement.rotateDegrees) }),
			})
			merged += 1
			continue
		}

		const decoded = decodeSignatureImage(signature.signatureValue)
		if (!decoded.ok) {
			skipped.push({
				fieldId: signature.id,
				reason: "INVALID_IMAGE",
				detail: decoded.reason,
			})
			continue
		}

		try {
			const image = await embedImage(pdf, decoded.image)
			// Contain-fit: the image keeps its aspect ratio and is centred in the field's
			// content frame (already width/height-swapped for sideways fields), so the seal
			// letterboxes exactly like the signing preview instead of stretching.
			const fit = containFit(image.width, image.height, placement.width, placement.height)
			// Where the fitted image's own bottom-left lands once the rotation is applied:
			// the same local-to-page mapping the typed-text path uses.
			const anchor = toPage(placement, { x: fit.offsetX, y: fit.offsetY })
			// An upright field whose ink already matches the box keeps the exact pre-AD4 call
			// (same operators, same bytes): containFit returns the box untouched in that case.
			page.drawImage(
				image,
				rotation === 0
					? { x: anchor.x, y: anchor.y, width: fit.width, height: fit.height }
					: {
							x: anchor.x,
							y: anchor.y,
							width: fit.width,
							height: fit.height,
							rotate: degrees(placement.rotateDegrees),
						}
			)
			merged += 1
		} catch (error) {
			skipped.push({
				fieldId: signature.id,
				reason: "EMBED_FAILED",
				detail: error instanceof Error ? error.message : "unknown error",
			})
		}
	}

	return { bytes: Buffer.from(await pdf.save()), merged, skipped }
}

/** Smallest size typed field text shrinks to before it wraps onto more lines. */
export const FIT_TEXT_MIN_SIZE = 6
const FIT_TEXT_LINE_HEIGHT = 1.15
const ELLIPSIS = "\u2026"

export type FittedTextLayout = {
	size: number
	/** Lines top to bottom; `y` is each baseline in the box's own bottom-left frame. */
	lines: Array<{ text: string; y: number }>
}

/**
 * Lay typed text out strictly inside a `width` × `height` box (T-015). Returns null when the
 * text already fits on one line at `preferredSize`, so the caller keeps its original call.
 * Otherwise: shrink to fit one line (not below {@link FIT_TEXT_MIN_SIZE}); then wrap at that
 * size, breaking long words; lines that do not fit vertically are dropped and the last kept
 * line ends with an ellipsis. Every returned line measures at most `width`.
 */
export function fitTextToBox(
	value: string,
	measure: (text: string, size: number) => number,
	width: number,
	height: number,
	preferredSize: number
): FittedTextLayout | null {
	const text = value.replace(/\s+/g, " ").trim()
	if (!text || width <= 0 || height <= 0) return null
	const full = measure(text, preferredSize)
	if (full <= width) return null
	const minSize = Math.min(preferredSize, FIT_TEXT_MIN_SIZE, height)
	const shrunk = (preferredSize * width) / full
	if (shrunk >= minSize) {
		const size = Math.min(preferredSize, Math.floor(shrunk * 100) / 100)
		return { size, lines: [{ text, y: Math.max(0, (height - size) / 2) + size * 0.2 }] }
	}
	const size = minSize
	const lineHeight = size * FIT_TEXT_LINE_HEIGHT
	const maxLines = Math.max(1, Math.floor((height - size) / lineHeight) + 1)
	const fits = (candidate: string) => measure(candidate, size) <= width

	const lines: string[] = []
	let current = ""
	const pushWord = (word: string) => {
		const joined = current ? `${current} ${word}` : word
		if (fits(joined)) {
			current = joined
			return
		}
		if (current) lines.push(current)
		current = ""
		// Break a word longer than the box character by character.
		let chunk = ""
		for (const char of Array.from(word)) {
			if (chunk && !fits(chunk + char)) {
				lines.push(chunk)
				chunk = ""
			}
			chunk += char
		}
		current = chunk
	}
	for (const word of text.split(" ")) pushWord(word)
	if (current) lines.push(current)

	let kept = lines
	if (lines.length > maxLines) {
		kept = lines.slice(0, maxLines)
		let last = kept[maxLines - 1] ?? ""
		while (last && !fits(`${last}${ELLIPSIS}`)) last = Array.from(last).slice(0, -1).join("")
		kept[maxLines - 1] = `${last.trimEnd()}${ELLIPSIS}`
	}
	const top = height - size
	return {
		size,
		lines: kept.map((line, index) => ({ text: line, y: Math.max(0, top - index * lineHeight) })),
	}
}

/** PNG or JPEG, decided from the file header rather than a declared MIME type. */
export function imageKindFromMagic(bytes: Uint8Array): "png" | "jpeg" | null {
	if (
		bytes.length >= 8 &&
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47
	) {
		return "png"
	}
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return "jpeg"
	}
	return null
}

/**
 * Embed by declared type, falling back to sniffing.
 *
 * pdf-lib only supports PNG and JPEG. A data URL's declared MIME type comes
 * from whatever produced it and is sometimes wrong, so a mismatch is retried
 * as the other format before giving up — a signature rejected because a canvas
 * mislabelled its own output would be a very confusing bug to be on the
 * receiving end of.
 */
async function embedImage(pdf: PDFDocument, image: DecodedImage) {
	if (image.mimeType === "image/png") {
		return pdf.embedPng(image.bytes)
	}

	if (image.mimeType === "image/jpeg" || image.mimeType === "image/jpg") {
		return pdf.embedJpg(image.bytes)
	}

	const sniffed = imageKindFromMagic(image.bytes)
	if (sniffed === "png") return pdf.embedPng(image.bytes)
	if (sniffed === "jpeg") return pdf.embedJpg(image.bytes)

	try {
		return await pdf.embedPng(image.bytes)
	} catch {
		return pdf.embedJpg(image.bytes)
	}
}
