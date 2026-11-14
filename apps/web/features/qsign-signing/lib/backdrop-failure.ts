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
}

/** Codes the client assigns when the backend did not send one. */
export const BACKDROP_CLIENT_CODES = {
	network: "BACKDROP_NETWORK",
	unauthorized: "BACKDROP_UNAUTHORIZED",
	notFound: "BACKDROP_NOT_FOUND",
	invalid: "BACKDROP_BAD_RESPONSE",
	unknown: "BACKDROP_UNAVAILABLE",
} as const

const DETAIL_BY_CODE: Record<string, string> = {
	PDF_ENCRYPTED:
		"This PDF is password-protected. Remove the password, export it as a new PDF and upload it again.",
	PDF_UNREADABLE:
		"This PDF could not be read. Export it as a new PDF from the source document and upload it again.",
	PDF_UNUSUAL_STRUCTURE:
		"This PDF has an unusual internal structure. Export it as a new PDF and upload it again.",
	PDF_NO_PAGES: "This PDF has no pages.",
	BACKDROP_ORIGINAL_UNAVAILABLE:
		"The original file could not be opened from storage. Try again, and contact support if it keeps happening.",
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
	[BACKDROP_CLIENT_CODES.unauthorized]: "Your session may have expired. Sign in again and reload.",
	[BACKDROP_CLIENT_CODES.notFound]:
		"The preview service was not found. The app may be mid-update; reload in a moment.",
	[BACKDROP_CLIENT_CODES.invalid]: "The preview came back in a form the browser could not read.",
	[BACKDROP_CLIENT_CODES.unknown]: "The preview could not be prepared. Try again in a moment.",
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
		return {
			code: backendCode,
			detail: DETAIL_BY_CODE[backendCode] ?? DETAIL_BY_CODE[BACKDROP_CLIENT_CODES.unknown]!,
		}
	}
	const status = typeof body?.status === "number" ? body.status : null
	const orpcCode = typeof body?.code === "string" ? body.code : null
	let code: string = BACKDROP_CLIENT_CODES.unknown
	if (orpcCode === "UNAUTHORIZED" || status === 401 || orpcCode === "FORBIDDEN" || status === 403) {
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
	return { code, detail: DETAIL_BY_CODE[code]! }
}

/** The line the plot view shows. */
export function backdropFailureHeadline(failure: QsignBackdropFailure): string {
	return `Preview unavailable: the notarial frame and certificate page could not be prepared (code ${failure.code}).`
}
