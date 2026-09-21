/**
 * DocuSign's per-document ceiling for an envelope created in one request.
 *
 * 25 MB, from DocuSign's own limits: each document uploaded through the API must be under
 * 25 MB, and anything larger needs the chunked-upload endpoint rather than an inline
 * `documentBase64`. Over that, DocuSign answers `413` — which used to surface here as
 * `Request failed with status code 413`, a sentence that names neither the document, its
 * size, nor the limit it broke.
 *
 * @see https://developers.docusign.com/docs/esign-rest-api/esign101/rules-and-limits/
 */
export const DOCUSIGN_MAX_DOCUMENT_BYTES = 25 * 1024 * 1024

function mb(bytes: number): string {
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Refuses an oversized document **before** it is base64-encoded and sent.
 *
 * **Fails fast rather than after the upload.** The previous behaviour spent the whole HTTP
 * budget pushing a document DocuSign was always going to reject — first as a 60-second
 * timeout, then, once the budget was raised, as a bare `413`. Neither told the ENP what to
 * do, and both cost a minute or more of a notarial session to find out.
 *
 * [sourceBytes] is the size before the notarial certificate was burned in. When the file
 * only crossed the limit *after* stamping, the message says so: our seal adds bytes
 * (`render-notarial-stamp.ts` disables object-stream compression so the seal marker stays
 * machine-readable), and a user who uploaded a legal document under the limit should not be
 * told their file is too big without that being acknowledged.
 */
export function assertDocusignEnvelopeDocumentSize(pdf: Buffer, sourceBytes?: number): void {
	if (pdf.length <= DOCUSIGN_MAX_DOCUMENT_BYTES) return

	const limit = mb(DOCUSIGN_MAX_DOCUMENT_BYTES)
	const stampedByUs =
		typeof sourceBytes === "number" &&
		sourceBytes > 0 &&
		sourceBytes <= DOCUSIGN_MAX_DOCUMENT_BYTES

	if (stampedByUs) {
		throw new Error(
			`This document is ${mb(sourceBytes)} on its own, but ${mb(pdf.length)} once the ` +
				`notarial certificate is added — over the ${limit} limit for signing. ` +
				`Compress the PDF (or split it into separate documents) and upload it again.`
		)
	}

	throw new Error(
		`This document is ${mb(pdf.length)}, over the ${limit} limit for signing. ` +
			`Compress the PDF (or split it into separate documents) and upload it again.`
	)
}
