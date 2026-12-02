/**
 * PDFs that were already e-signed elsewhere (Dropbox Sign, DocuSign, Adobe Acrobat Sign, …).
 * They upload byte for byte (never compressed or rebuilt) and the uploader sees the
 * non-blocking `PRESIGNED_PDF_NOTICE`.
 */

import { bytesLookLikePdf, pdfHasSignature } from "@repo/contracts"

export { PRESIGNED_PDF_NOTICE } from "@repo/contracts"

/** True when the file's bytes are a PDF (`%PDF`), whatever its name or MIME type. */
export async function isPdfByContent(file: Blob): Promise<boolean> {
	try {
		return bytesLookLikePdf(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))
	} catch {
		return false
	}
}

/** True when the PDF already carries a digital signature. Never throws. */
export async function pdfFileHasPriorSignature(file: Blob): Promise<boolean> {
	try {
		return pdfHasSignature(new Uint8Array(await file.arrayBuffer()))
	} catch {
		return false
	}
}
