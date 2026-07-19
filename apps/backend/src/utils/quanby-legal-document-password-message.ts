export const QUANBY_LEGAL_SYSTEM_SENDER = "Quanby Legal"

export type NotarizationModeLabel = "REN" | "IEN"

export type DocumentPasswordDmOptions = {
	/** REN (remote) or IEN (in-person) electronic notarization. */
	notarizationMode?: NotarizationModeLabel | null
	/** Whether the document was pre-signed before notarization. */
	isPreSigned?: boolean | null
}

function describeNotarizationMode(mode: NotarizationModeLabel): string {
	return mode === "REN"
		? "REN (Remote Electronic Notarization)"
		: "IEN (In-Person Electronic Notarization)"
}

/**
 * Body for Quanby Legal → user system DM threads.
 *
 * One labeled field per line so the client can render the password on its own
 * prominent line. Order: document, password, notarization mode, signing.
 */
export function buildDocumentPasswordDmBody(
	documentTitle: string,
	documentPassword: string,
	options?: DocumentPasswordDmOptions
): string {
	const title = documentTitle.trim() || "Notarized document"
	const password = documentPassword.trim()
	const lines = [title, `Document password: ${password}`]

	if (options?.notarizationMode) {
		lines.push(`Notarization mode: ${describeNotarizationMode(options.notarizationMode)}`)
	}
	if (options?.isPreSigned !== null && options?.isPreSigned !== undefined) {
		lines.push(`Signing: ${options.isPreSigned ? "Pre-signed document" : "Live signing"}`)
	}

	return lines.join("\n")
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
