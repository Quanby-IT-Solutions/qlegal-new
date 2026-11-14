/**
 * Why the placement backdrop (the original pages plus the notarial frame and the certificate
 * page) could not be prepared, in words the user can read. The backend sends a stable
 * `data.code` on every failure; anything else (a dropped connection, an expired session, a build
 * that does not know the code) gets a generic line and its own code, so the notice never hides
 * that something failed.
 */
export type QsignBackdropFailure = {
	/** The backend's `data.code`, or one of the client-side codes below. */
	code: string
	/** A sentence for the user. No document contents, no parser text. */
	detail: string
	/**
	 * False when the original file cannot be rendered either, so the viewer must not be handed it
	 * (see `RAW_PDF_UNRENDERABLE_CODES`). True when the original pages are a safe fallback.
	 */
	rawPdfUsable: boolean
}

/**
 * Codes where the original file cannot be shown, so the pages are not loaded into the viewer.
 * Handing such a file to pdf.js is not a harmless fallback: an encrypted PDF makes it ask for a
 * password over and over, and that prompt covers the alert and every control.
 *
 * Chosen from what pdf.js can actually open, not from what the server refused:
 * - `PDF_ENCRYPTED`: pdf.js cannot open it without a password, and prompts in a loop.
 * - `PDF_UNREADABLE`: the server could not read the file as a PDF at all (no header, no page tree,
 *   cut off). Nothing reliable to draw.
 * - `PDF_NO_PAGES`: nothing to draw.
 * - `BACKDROP_ORIGINAL_UNAVAILABLE`: the original could not be opened from storage, and the plain
 *   document URL reads the same stored file.
 *
 * Left out on purpose: `PDF_UNUSUAL_STRUCTURE` means the server loaded and re-saved the file but
 * its signing placeholder could not be added. The file is structurally a valid PDF and pdf.js
 * opens it (these are the files that "preview fine" and only fail at Complete), so the original
 * pages stay a usable fallback, with the alert explaining. Every composition failure
 * (`BACKDROP_LAYOUT_PIN_REFUSED`, `BACKDROP_COMPOSE_FAILED`, ...) and every transport failure,
 * including `BACKDROP_TIMEOUT`, also leaves the original intact.
 */
export const RAW_PDF_UNRENDERABLE_CODES: ReadonlySet<string> = new Set([
	"PDF_ENCRYPTED",
	"PDF_UNREADABLE",
	"PDF_NO_PAGES",
	"BACKDROP_ORIGINAL_UNAVAILABLE",
])

/** True when the viewer must not be given the original file for this failure. */
export function rawPdfBlocked(failure: QsignBackdropFailure | null): boolean {
	return Boolean(failure && !failure.rawPdfUsable)
}

/** Longest the client waits for the backdrop before it aborts the request. */
export const QSIGN_BACKDROP_TIMEOUT_MS = 60_000

/** The backdrop request did not answer within `QSIGN_BACKDROP_TIMEOUT_MS`. */
export class QsignBackdropTimeoutError extends Error {
	constructor(readonly timeoutMs: number) {
		super(`The notarial backdrop did not respond within ${timeoutMs} ms`)
		this.name = "QsignBackdropTimeoutError"
	}
}

/** Codes the client assigns when the backend did not send one. */
export const BACKDROP_CLIENT_CODES = {
	network: "BACKDROP_NETWORK",
	timeout: "BACKDROP_TIMEOUT",
	unauthorized: "BACKDROP_UNAUTHORIZED",
	notFound: "BACKDROP_NOT_FOUND",
	invalid: "BACKDROP_BAD_RESPONSE",
	unknown: "BACKDROP_UNAVAILABLE",
} as const

const DETAIL_BY_CODE: Record<string, string> = {
	PDF_ENCRYPTED:
		"This PDF is password-protected, so it can't be shown or signed here. Upload an unlocked copy.",
	PDF_UNREADABLE:
		"This file could not be read as a PDF, so it can't be shown or signed here. Export it as a new PDF from the source document and upload it again.",
	PDF_UNUSUAL_STRUCTURE:
		"This PDF has an unusual internal structure. Export it as a new PDF and upload it again.",
	PDF_NO_PAGES:
		"This PDF has no pages, so there is nothing to show or sign. Upload a copy that has its pages.",
	BACKDROP_ORIGINAL_UNAVAILABLE:
		"The original file could not be opened from storage, so it can't be shown or signed right now. Try again, and contact support if it keeps happening.",
	BACKDROP_LAYOUT_PIN_REFUSED:
		"The notary signature field on this document does not match any certificate layout. Ask support to review the document.",
	BACKDROP_CERTIFICATE_LAYOUT_OVERFLOW:
		"The certificate page cannot fit this document's signers. Contact support.",
	BACKDROP_PREFILL_FAILED:
		"The certificate details for this document could not be loaded. Try again in a moment.",
	BACKDROP_COMPOSE_FAILED:
		"The certificate page could not be built. Try again, and contact support if it keeps happening.",
	BACKDROP_FRAME_FAILED:
		"The notarial frame could not be added to the pages. Try again, and contact support if it keeps happening.",
	BACKDROP_FIELD_FAILED:
		"The notary signature slot on the certificate page could not be prepared. Try again in a moment.",
	BACKDROP_FAILED: "The server could not prepare the preview. Try again in a moment.",
	[BACKDROP_CLIENT_CODES.network]:
		"The server could not be reached. Check your connection and reload.",
	[BACKDROP_CLIENT_CODES.timeout]:
		"The preview took too long to prepare, so the request was stopped. Try again in a moment.",
	[BACKDROP_CLIENT_CODES.unauthorized]: "Your session may have expired. Sign in again and reload.",
	[BACKDROP_CLIENT_CODES.notFound]:
		"The preview service was not found. The app may be mid-update; reload in a moment.",
	[BACKDROP_CLIENT_CODES.invalid]: "The preview came back in a form the browser could not read.",
	[BACKDROP_CLIENT_CODES.unknown]: "The preview could not be prepared. Try again in a moment.",
}

function failureFor(code: string, detail: string): QsignBackdropFailure {
	return { code, detail, rawPdfUsable: !RAW_PDF_UNRENDERABLE_CODES.has(code) }
}

function record(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" ? (value as Record<string, unknown>) : null
}

/** Reads what an oRPC client error carries: `data.code`, else the oRPC code or HTTP status. */
export function describeBackdropFailure(error: unknown): QsignBackdropFailure {
	const body = record(error)
	const data = record(body?.data)
	const backendCode = typeof data?.code === "string" && data.code ? data.code : null
	if (backendCode) {
		return failureFor(
			backendCode,
			DETAIL_BY_CODE[backendCode] ?? DETAIL_BY_CODE[BACKDROP_CLIENT_CODES.unknown]!
		)
	}
	const status = typeof body?.status === "number" ? body.status : null
	const orpcCode = typeof body?.code === "string" ? body.code : null
	let code: string = BACKDROP_CLIENT_CODES.unknown
	if (error instanceof QsignBackdropTimeoutError) {
		code = BACKDROP_CLIENT_CODES.timeout
	} else if (
		orpcCode === "UNAUTHORIZED" ||
		status === 401 ||
		orpcCode === "FORBIDDEN" ||
		status === 403
	) {
		code = BACKDROP_CLIENT_CODES.unauthorized
	} else if (orpcCode === "NOT_FOUND" || status === 404) {
		code = BACKDROP_CLIENT_CODES.notFound
	} else if (error instanceof Error && error.name === "InvalidCharacterError") {
		code = BACKDROP_CLIENT_CODES.invalid
	} else if (
		error instanceof TypeError ||
		(error instanceof Error && error.name === "AbortError")
	) {
		code = BACKDROP_CLIENT_CODES.network
	}
	return failureFor(code, DETAIL_BY_CODE[code]!)
}

/** The line the plot view and the ceremony show. */
export function backdropFailureHeadline(failure: QsignBackdropFailure): string {
	if (!failure.rawPdfUsable) return `Preview unavailable (code ${failure.code}).`
	return `Preview unavailable: the notarial frame and certificate page could not be prepared (code ${failure.code}).`
}
