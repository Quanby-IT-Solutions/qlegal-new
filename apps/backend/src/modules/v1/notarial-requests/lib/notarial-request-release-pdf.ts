import type { Response } from "express"
import { PDFDocument } from "pdf-lib"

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
