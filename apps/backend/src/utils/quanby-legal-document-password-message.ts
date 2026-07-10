export const QUANBY_LEGAL_SYSTEM_SENDER = "Quanby Legal"

/** Body for Quanby Legal → user system DM threads. */
export function buildDocumentPasswordDmBody(
	documentTitle: string,
	documentPassword: string
): string {
	const title = documentTitle.trim() || "Notarized document"
	const password = documentPassword.trim()
	return `${title} — Document password: ${password}`
}

/** @deprecated Use {@link buildDocumentPasswordDmBody} for dedicated Quanby Legal threads. */
export function buildDocumentPasswordSystemMessageBody(
	documentTitle: string,
	documentPassword: string
): string {
	return `Quanby Legal: ${buildDocumentPasswordDmBody(documentTitle, documentPassword)}`
}

export function isQuanbyLegalSystemMessageBody(body: string): boolean {
	return body.includes("Document password:")
}
