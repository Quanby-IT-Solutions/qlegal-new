import { pdfBufferLooksEncrypted } from "@/utils/decrypt-doconchain-pdf"

/**
 * Prefer a fixed `document.pdf` for DocOnChain create-project multipart uploads.
 * This helper remains for DocuSign / display-safe names derived from titles.
 */
export function pdfFilenameForDoconchainUpload(name: string): string {
	const cleaned = (name.trim() || "document")
		.replace(/^.*[/\\]/, "")
		.replace(/[\r\n"\\]+/g, "_")
		.replace(/[^\w.\-]+/g, "_")
		.replace(/_+/g, "_")
		.replace(/^[_.]+|[_.]+$/g, "")
		.slice(0, 80)
	const base = cleaned.replace(/\.pdf$/i, "") || "document"
	return `${base}.pdf`
}

/** Reject empty / non-PDF / password-protected bytes before DocOnChain create-project. */
export function assertDoconchainUploadablePdf(
	pdf: Buffer,
	opts?: { expectedSizeBytes?: number | null }
): void {
	if (!pdf.length) {
		throw new Error("Document file is empty. Re-upload the PDF and try again.")
	}
	if (pdf.length < 5 || pdf.subarray(0, 4).toString("ascii") !== "%PDF") {
		throw new Error(
			"Signing requires a valid PDF. The stored file is not a PDF (or is corrupted). Re-upload a PDF and try again."
		)
	}
	const expected = opts?.expectedSizeBytes
	if (typeof expected === "number" && expected > 0 && pdf.length !== expected) {
		throw new Error(
			`Document download was incomplete (${pdf.length} of ${expected} bytes). Re-upload the PDF and try again.`
		)
	}
	if (pdfBufferLooksEncrypted(pdf)) {
		throw new Error(
			"This PDF is password-protected or encrypted. Remove the password (export an unlocked PDF), re-upload it, then start signing again."
		)
	}
}
