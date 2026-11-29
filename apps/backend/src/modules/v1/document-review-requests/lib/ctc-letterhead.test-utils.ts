import {
	decodePDFRawStream,
	PDFArray,
	type PDFDict,
	type PDFDocument,
	PDFName,
	PDFRawStream,
} from "pdf-lib"

/** RON-140 test helpers for the branded CTC letter PDFs. */

/** Image XObjects drawn on one page (the two letterhead logos, plus any signature). */
export function pageImageCount(pdf: PDFDocument, index: number): number {
	const resources = pdf.getPage(index).node.Resources()
	const xobjects = resources?.lookup(PDFName.of("XObject")) as PDFDict | undefined
	return xobjects ? xobjects.keys().length : 0
}

/** Decoded content stream(s) of one page. pdf-lib writes text as hex strings. */
export function pageContent(pdf: PDFDocument, index: number): string {
	const contents = pdf.getPage(index).node.Contents()
	const streams =
		contents instanceof PDFArray
			? contents.asArray().map(ref => pdf.context.lookup(ref))
			: [contents]
	return streams
		.filter((s): s is PDFRawStream => s instanceof PDFRawStream)
		.map(s => Buffer.from(decodePDFRawStream(s).decode()).toString("latin1"))
		.join("\n")
}

export const hex = (text: string) => Buffer.from(text, "latin1").toString("hex").toUpperCase()

