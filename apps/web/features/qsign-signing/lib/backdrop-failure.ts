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

/**
 * Longest the client waits for the backdrop before it aborts the request, when nothing overrides it.
 *
 * Kept comfortably under the ~30 s at which the Next proxy gives up on a silent upstream and
 * answers a bodyless plain-text 500 (socket hang up). The client has to abort first, otherwise the
 * proxy's answer arrives before the timeout and the page cannot tell a slow backdrop from a failure.
 */
export const QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS = 25_000

/** The default cap. The cap actually used is `resolveQsignBackdropTimeoutMs(...)`. */
export const QSIGN_BACKDROP_TIMEOUT_MS = QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS

/**
 * The cap in milliseconds, from `NEXT_PUBLIC_QSIGN_BACKDROP_TIMEOUT_MS` when it is a positive
 * number. An unset, blank, non-numeric, zero or negative value is ignored, so a typo in the
 * environment can never turn the cap off or make every backdrop time out at once.
 */
export function resolveQsignBackdropTimeoutMs(raw: string | number | null | undefined): number {
	if (raw === null || raw === undefined) return QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS
	if (typeof raw === "string" && raw.trim() === "") return QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS
	const value = Number(raw)
	if (!Number.isFinite(value) || value <= 0) return QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS
	return Math.max(1, Math.round(value))
}

/** The backdrop request did not answer within the cap (`resolveQsignBackdropTimeoutMs`). */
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

/** Gateway answers that mean the upstream did not answer in time (or at all). */
const GATEWAY_STATUSES: ReadonlySet<number> = new Set([502, 503, 504])

/** Node/undici wording for a connection the other side dropped mid-request. */
const SOCKET_RESET_PATTERN = /socket hang up|econnreset|connection reset|und_err_socket/i

/**
 * A server error that carries no JSON error body: a 5xx whose body is empty or plain text/HTML
 * (the Next proxy's `Internal Server Error` after its ~30 s upstream limit, a load balancer page),
 * or a 502/503/504 gateway answer whatever its body. oRPC hands such a response over with
 * `data: { body?, status, headers }` and no `data.code`; a real JSON error from the backend is
 * either typed (`data.code`, handled before this) or has no such wrapper.
 */
function isBareServerError(status: number | null, data: Record<string, unknown> | null): boolean {
	if (status === null || status < 500) return false
	if (GATEWAY_STATUSES.has(status)) return true
	if (!data) return false
	const body = data.body
	if (body === undefined || body === null || body === "") return true
	if (typeof body === "string") return true
	return typeof body === "object" && Object.keys(body as object).length === 0
}

/**
 * What oRPC throws when it cannot read the response body at all: a plain `Error`, with no `status`
 * and no `data`, so nothing else here can tell it from an unknown failure. A response with no
 * `content-type` header is one (the Next proxy answers an upstream ECONNRESET with a bare
 * `500 Internal Server Error` in a few milliseconds). The status is lost, but a body that could
 * not be read is a server that did not answer properly, not a missing feature or a bad session.
 */
const UNPARSEABLE_RESPONSE_PATTERN = /^Cannot parse response body/

function isUnparseableResponse(error: unknown, status: number | null): boolean {
	return (
		status === null && error instanceof Error && UNPARSEABLE_RESPONSE_PATTERN.test(error.message)
	)
}

/** True when the error, or anything it was caused by, is a reset or hung-up socket. */
function isSocketReset(error: unknown): boolean {
	const seen = new Set<unknown>()
	let current: unknown = error
	for (let depth = 0; depth < 5 && current && typeof current === "object"; depth += 1) {
		if (seen.has(current)) return false
		seen.add(current)
		const node = current as { message?: unknown; code?: unknown; cause?: unknown }
		if (typeof node.message === "string" && SOCKET_RESET_PATTERN.test(node.message)) return true
		if (typeof node.code === "string" && SOCKET_RESET_PATTERN.test(node.code)) return true
		current = node.cause
	}
	return false
}

/**
 * Reads what an oRPC client error carries: `data.code`, else the oRPC code or HTTP status.
 *
 * A request the backend never got to answer is a timeout, not a mystery: the client's own timer
 * firing (`QsignBackdropTimeoutError`), a bodyless or non-JSON 5xx, a response oRPC could not read
 * ("Cannot parse response body", no status), a 502/503/504 and a reset socket all map to
 * `BACKDROP_TIMEOUT`. A genuine offline or fetch failure stays `BACKDROP_NETWORK`, and so does an
 * `AbortError` that the timer did not cause (a navigation or an unmount cancelled the request).
 */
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
		isBareServerError(status, data) ||
		isUnparseableResponse(error, status) ||
		isSocketReset(error)
	) {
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
		// By name, not `instanceof Error`: a DOMException (what fetch rejects with on abort) is not
		// an Error in every realm, and the check must not depend on which one built it.
		body?.name === "AbortError"
	) {
		code = BACKDROP_CLIENT_CODES.network
	}
	return failureFor(code, DETAIL_BY_CODE[code]!)
}

/** The line the plot view and the ceremony show. */
export function backdropFailureHeadline(failure: QsignBackdropFailure): string {
	if (failure.code === BACKDROP_CLIENT_CODES.timeout) {
		return failure.rawPdfUsable
			? `Preview took too long: the notarial frame and certificate page could not be prepared in time (code ${failure.code}). Try again.`
			: `Preview took too long (code ${failure.code}). Try again.`
	}
	if (!failure.rawPdfUsable) return `Preview unavailable (code ${failure.code}).`
	return `Preview unavailable: the notarial frame and certificate page could not be prepared (code ${failure.code}).`
}
