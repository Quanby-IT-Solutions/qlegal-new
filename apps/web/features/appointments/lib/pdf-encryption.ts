/**
 * Detect standard PDF encryption (`/Encrypt`) — same heuristic as
 * `pdfBufferLooksEncrypted` in the backend. Used to reject re-uploads of
 * password-protected notarized downloads and to explain blank previews.
 */

export const PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE =
	"This PDF is password-protected or encrypted. Remove the password (export an unlocked PDF) and upload that version. Notarized downloads from this system are password-protected and cannot be re-uploaded as-is."

export const PASSWORD_PROTECTED_PDF_PREVIEW_MESSAGE =
	"This PDF is password-protected or encrypted, so the preview cannot show its contents. Ask the client to re-upload an unlocked PDF — notarized downloads from this system require a password and cannot be previewed here."

/** True when the PDF declares standard encryption (`/Encrypt`). */
export function pdfBytesLookEncrypted(bytes: ArrayBuffer | Uint8Array): boolean {
	const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
	if (view.length === 0) return false
	// Latin-1 keeps raw PDF bytes 1:1 so `/Encrypt` matches the backend Buffer scan.
	return new TextDecoder("latin1").decode(view).includes("/Encrypt")
}

export async function pdfBlobLooksEncrypted(blob: Blob): Promise<boolean> {
	return pdfBytesLookEncrypted(await blob.arrayBuffer())
}

export async function assertPdfNotPasswordProtected(blob: Blob): Promise<void> {
	if (await pdfBlobLooksEncrypted(blob)) {
		throw new Error(PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE)
	}
}
