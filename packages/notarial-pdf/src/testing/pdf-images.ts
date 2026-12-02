/**
 * Image XObject helpers for specs that count logos or inspect their soft masks.
 */
import { decodePDFRawStream, PDFName, PDFRawStream, type PDFDocument, type PDFRef } from "pdf-lib"

/** Indirect objects that another image names as its /SMask. */
export function softMaskRefKeys(pdf: PDFDocument): Set<string> {
	const keys = new Set<string>()
	for (const [, object] of pdf.context.enumerateIndirectObjects()) {
		if (!(object instanceof PDFRawStream)) continue
		const smask = object.dict.get(PDFName.of("SMask"))
		if (smask) keys.add(smask.toString())
	}
	return keys
}

export function isPdfImage(object: unknown): object is PDFRawStream {
	return (
		object instanceof PDFRawStream &&
		object.dict.get(PDFName.of("Subtype"))?.toString() === "/Image"
	)
}

/** Colour (non-mask) image XObjects. Soft masks share the logo's pixel size, so counts must skip them. */
export function colorImageObjects(pdf: PDFDocument): Array<{ ref: PDFRef; image: PDFRawStream }> {
	const masks = softMaskRefKeys(pdf)
	const images: Array<{ ref: PDFRef; image: PDFRawStream }> = []
	for (const [ref, object] of pdf.context.enumerateIndirectObjects()) {
		if (!isPdfImage(object)) continue
		if (masks.has(ref.toString())) continue
		images.push({ ref: ref as PDFRef, image: object })
	}
	return images
}

export function imageSize(image: PDFRawStream): { width: number; height: number } {
	return {
		width: Number(image.dict.get(PDFName.of("Width"))?.toString()),
		height: Number(image.dict.get(PDFName.of("Height"))?.toString()),
	}
}

/** The logo's /SMask samples, or null when the image was flattened (no alpha). */
export function imageSoftMaskBytes(pdf: PDFDocument, image: PDFRawStream): Uint8Array | null {
	const smask = image.dict.get(PDFName.of("SMask"))
	if (!smask) return null
	const stream = pdf.context.lookup(smask)
	if (!(stream instanceof PDFRawStream)) return null
	return Buffer.from(decodePDFRawStream(stream).decode())
}
