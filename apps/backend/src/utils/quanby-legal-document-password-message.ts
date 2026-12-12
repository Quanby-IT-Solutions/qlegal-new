export const QUANBY_LEGAL_SYSTEM_SENDER = "Quanby Legal"

export type NotarizationModeLabel = "REN" | "IEN"

export type DocumentReadyDmOptions = {
	/** REN (remote) or IEN (in-person) electronic notarization. */
	notarizationMode?: NotarizationModeLabel | null
	/** Whether the document was pre-signed before notarization. */
	isPreSigned?: boolean | null
}

/** @deprecated Use {@link DocumentReadyDmOptions}. */
export type DocumentPasswordDmOptions = DocumentReadyDmOptions

function describeNotarizationMode(mode: NotarizationModeLabel): string {
	return mode === "REN"
		? "REN (Remote Electronic Notarization)"
		: "IEN (In-Person Electronic Notarization)"
}

/**
 * Body for Quanby Legal → user system DM threads when a notarized document is ready.
 *
 * No document-open password: sealed PDFs are not password-protected, and account holders
 * open them from Signed while signed in.
 */
export function buildDocumentReadyDmBody(
	documentTitle: string,
	options?: DocumentReadyDmOptions
): string {
	const title = documentTitle.trim() || "Notarized document"
	const lines = ["Notarized document ready", title]

	if (options?.notarizationMode) {
		lines.push(`Notarization mode: ${describeNotarizationMode(options.notarizationMode)}`)
	}
	if (options?.isPreSigned !== null && options?.isPreSigned !== undefined) {
		lines.push(`Signing: ${options.isPreSigned ? "Pre-signed document" : "Live signing"}`)
	}
	lines.push("Sign in to Quanby Legal and open Signed to view or download it.")

	return lines.join("\n")
}

/**
 * @deprecated Password is no longer included. Prefer {@link buildDocumentReadyDmBody}.
 */
export function buildDocumentPasswordDmBody(
	documentTitle: string,
	_documentPassword: string,
	options?: DocumentReadyDmOptions
): string {
	return buildDocumentReadyDmBody(documentTitle, options)
}

/** @deprecated Use {@link buildDocumentReadyDmBody} for dedicated Quanby Legal threads. */
export function buildDocumentPasswordSystemMessageBody(
	documentTitle: string,
	documentPassword: string
): string {
	return `Quanby Legal: ${buildDocumentPasswordDmBody(documentTitle, documentPassword)}`
}

export function isQuanbyLegalSystemMessageBody(body: string): boolean {
	return (
		body.startsWith("Notarized document ready") ||
		body.includes("Document password:") ||
		body.startsWith("Quanby Legal: Notarized document ready")
	)
}
