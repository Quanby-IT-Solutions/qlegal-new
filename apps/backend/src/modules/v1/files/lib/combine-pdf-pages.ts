import { PDFDocument } from "pdf-lib"

/** One stored page of a photographed document, as the bytes and mime type on file. */
export type CombineSource = { bytes: Uint8Array; mime: string }

/** The mime types `combinePdfPages` accepts: PDFs, and photographs that become a page each. */
export const COMBINABLE_MIMES = new Set(["application/pdf", "image/jpeg", "image/png"])

/**
 * Joins a client's pages into one PDF, in the order given.
 *
 * A PDF contributes every one of its pages. A JPEG or PNG photograph becomes one page the
 * size of the image, so a document photographed page by page is stored, booked and signed
 * as one instrument rather than one per page.
 *
 * Throws `UnreadablePdfPageError` naming the position of a source that cannot be read, so the
 * caller refuses the set in words rather than storing half of it.
 */
export async function combinePdfPages(sources: CombineSource[]): Promise<Uint8Array> {
	const combined = await PDFDocument.create()
	for (const [index, source] of sources.entries()) {
		try {
			if (source.mime === "application/pdf") {
				const pdf = await PDFDocument.load(source.bytes)
				const pages = await combined.copyPages(pdf, pdf.getPageIndices())
				for (const page of pages) combined.addPage(page)
				continue
			}
			const image =
				source.mime === "image/png"
					? await combined.embedPng(source.bytes)
					: await combined.embedJpg(source.bytes)
			const page = combined.addPage([image.width, image.height])
			page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height })
		} catch {
			throw new UnreadablePdfPageError(index)
		}
	}
	return combined.save()
}

export class UnreadablePdfPageError extends Error {
	constructor(readonly index: number) {
		super(`Source ${index + 1} could not be read`)
	}
}
