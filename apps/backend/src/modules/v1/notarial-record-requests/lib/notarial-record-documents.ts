import type { NotarialLetterDocument } from "@repo/contracts"

import { renderLetterPdf } from "@/modules/v1/document-review-requests/lib/ctc-letters"

/**
 * RON-148 — every Inspection / Reproduction document is drawn by the one RON-140 renderer
 * (`renderLetterPdf` on `createBrandedLetter`: NotarioPH logo left, Quanby Legal logo right, real
 * checkboxes, footer on every page). The in-app view, the download and the email attachment are
 * this same buffer. No second renderer.
 */
export function renderNotarialRecordPdf(
	doc: NotarialLetterDocument,
	opts: { signatureImageDataUrl?: string | null } = {}
): Promise<Buffer> {
	return renderLetterPdf(doc, opts)
}
