import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib"

import {
	decodeSignatureImageValue,
	signatureValueProblem,
} from "@repo/qsign-contracts/signature-value"

import { providedNotarialFont } from "./font-provider.js"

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
	// Typed marks use the page's default font (standard Helvetica) unless the host supplies an
	// embedded face. Undefined keeps the exact pre-provider drawText call.
	let typedFont: PDFFont | null | undefined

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
		const rotation = signature.rotation ?? 0
		// Top-left origin to bottom-left origin. See the module note.
		const placement = rotatedPlacement(signature, pageHeight, rotation)
		const x = placement.x
		const y = placement.y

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
			const baseline = toPage(placement, { x: 0, y: placement.height * 0.2 })
			if (typedFont === undefined) {
				typedFont = await providedNotarialFont(pdf, StandardFonts.Helvetica)
			}
			page.drawText(signature.signatureValue, {
				x: baseline.x,
				y: baseline.y,
				size: fontSize,
				color: rgb(0, 0, 0),
				...(typedFont ? { font: typedFont } : {}),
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
			// Upright fields keep the exact pre-AD4 call: same operators, same bytes.
			page.drawImage(
				image,
				rotation === 0
					? { x, y, width: signature.width, height: signature.height }
					: {
							x,
							y,
							width: placement.width,
							height: placement.height,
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
