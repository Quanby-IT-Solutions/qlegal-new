import { PDFDocument } from "pdf-lib"

/**
 * Joins PDFs into one, every page of each in the order given (MUL-2).
 *
 * Throws `UnreadablePdfPageError` naming the position of a source that is not a readable
 * PDF, so the caller can refuse the set in words rather than store half of it.
 */
export async function combinePdfPages(sources: Uint8Array[]): Promise<Uint8Array> {
	const combined = await PDFDocument.create()
	for (const [index, bytes] of sources.entries()) {
		let source: PDFDocument
		try {
			source = await PDFDocument.load(bytes)
		} catch {
			throw new UnreadablePdfPageError(index)
		}
		const pages = await combined.copyPages(source, source.getPageIndices())
		for (const page of pages) combined.addPage(page)
	}
	return combined.save()
}

export class UnreadablePdfPageError extends Error {
	constructor(readonly index: number) {
		super(`Source ${index + 1} is not a readable PDF`)
	}
}
