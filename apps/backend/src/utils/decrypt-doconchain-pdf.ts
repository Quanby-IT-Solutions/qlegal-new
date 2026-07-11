import { PDFDocument } from "pdf-lib"

/** True when the PDF declares standard encryption (DocOnChain `document_password`). */
export function pdfBufferLooksEncrypted(bytes: Buffer): boolean {
	if (!bytes.length) return false
	return bytes.includes(Buffer.from("/Encrypt"))
}

/**
 * @deprecated Do not re-save DocOnChain sealed PDFs with pdf-lib — it breaks signatures.
 * Use PDF.js in the web app with `X-Qlegal-Document-Password` instead.
 */
export async function decryptPasswordProtectedPdf(
	pdf: Buffer,
	_password?: string
): Promise<Buffer> {
	return pdf
}
