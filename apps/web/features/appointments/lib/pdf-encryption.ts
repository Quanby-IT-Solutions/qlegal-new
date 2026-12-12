/**
 * Detect PDF encryption from the parsed trailer(s) — the same check as
 * `pdfBufferLooksEncrypted` in the backend (`pdfIsEncrypted` in `@repo/contracts`). Used to reject
 * re-uploads of password-protected PDFs and to explain blank previews.
 *
 * Both open-password and owner-password-only (permissions) PDFs count as encrypted: neither is
 * decrypted on the device, and the notarization pipeline cannot rewrite an encrypted file.
 * A page that merely mentions `/Encrypt` is not encrypted.
 */

import { pdfIsEncrypted } from "@repo/contracts"

export const PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE =
	"This PDF is password-protected or encrypted. Remove the password (export an unlocked PDF) and upload that version. Password-protected notarized downloads (older seals) cannot be re-uploaded as-is."

export const PASSWORD_PROTECTED_PDF_PREVIEW_MESSAGE =
	"This PDF is password-protected or encrypted, so the preview cannot show its contents. Ask the client to re-upload an unlocked PDF — password-protected notarized downloads (older seals) cannot be previewed here."

/** True when a trailer of the PDF declares `/Encrypt` (incremental updates and xref streams included). */
export function pdfBytesLookEncrypted(bytes: ArrayBuffer | Uint8Array): boolean {
	const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
	if (view.length === 0) return false
	return pdfIsEncrypted(view)
}

export async function pdfBlobLooksEncrypted(blob: Blob): Promise<boolean> {
	return pdfBytesLookEncrypted(await blob.arrayBuffer())
}

export async function assertPdfNotPasswordProtected(blob: Blob): Promise<void> {
	if (await pdfBlobLooksEncrypted(blob)) {
		throw new Error(PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE)
	}
}
