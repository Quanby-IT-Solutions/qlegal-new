import { Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { NotarialRenderError } from "@repo/notarial-pdf"
import { PdfSanitizeError } from "@repo/signing"

import { pdfSanitizeToOrpc } from "@/common/signing/sanitize-pdf"

const log = new Logger("QsignNotarialBackdrop")

/**
 * The step of `getNotarialBackdrop` that failed. Each one has one stable code, so a support
 * request can quote it and the web can show it. Codes are a public contract: add, never
 * rename.
 */
export type BackdropStep =
	| "read"
	| "sanitize"
	| "load"
	| "prefill"
	| "layout"
	| "compose"
	| "frame"
	| "field"

/** Stable codes the client may switch on. The three PDF_* codes are the sanitize codes. */
export const BACKDROP_CODES = {
	read: "BACKDROP_ORIGINAL_UNAVAILABLE",
	load: "PDF_UNREADABLE",
	noPages: "PDF_NO_PAGES",
	prefill: "BACKDROP_PREFILL_FAILED",
	layout: "BACKDROP_LAYOUT_PIN_REFUSED",
	compose: "BACKDROP_COMPOSE_FAILED",
	layoutOverflow: "BACKDROP_CERTIFICATE_LAYOUT_OVERFLOW",
	frame: "BACKDROP_FRAME_FAILED",
	field: "BACKDROP_FIELD_FAILED",
	unknown: "BACKDROP_FAILED",
} as const

const STEP_CODE: Record<BackdropStep, string> = {
	read: BACKDROP_CODES.read,
	sanitize: BACKDROP_CODES.load,
	load: BACKDROP_CODES.load,
	prefill: BACKDROP_CODES.prefill,
	layout: BACKDROP_CODES.layout,
	compose: BACKDROP_CODES.compose,
	frame: BACKDROP_CODES.frame,
	field: BACKDROP_CODES.field,
}

const GENERIC_MESSAGE =
	"The notarial frame and certificate page could not be prepared for this document."

function dataCode(error: unknown): string | null {
	if (!(error instanceof ORPCError)) return null
	const data = error.data as { code?: unknown } | undefined
	return typeof data?.code === "string" ? data.code : null
}

/**
 * The typed error a failed backdrop leaves as, and its server log line.
 *
 * An error that is already an `ORPCError` keeps its status and message and gains a `data.code`
 * (the sanitize refusals already have one). Anything else was a bare 500; it now carries a code
 * and a message that names no internals. The log has the step, the code and the error CLASS (and a
 * render error's own code), never an error message from the parser or any document text.
 */
export function backdropFailure(
	step: BackdropStep,
	error: unknown,
	scopeKind: string
): ORPCError<string, { code: string }> {
	const typed = toTyped(step, error)
	const cause =
		error instanceof ORPCError
			? `ORPCError ${error.code}`
			: error instanceof NotarialRenderError
				? `NotarialRenderError${error.code ? ` ${error.code}` : ""}`
				: error instanceof Error
					? error.name
					: typeof error
	const line = `Backdrop failed [${typed.data.code}] at ${step}: ${cause} (${scopeKind})`
	if (typed.status >= 500) log.error(line)
	else log.warn(line)
	return typed
}

function toTyped(step: BackdropStep, error: unknown): ORPCError<string, { code: string }> {
	if (error instanceof PdfSanitizeError) return pdfSanitizeToOrpc(error)
	if (error instanceof ORPCError) {
		const code = dataCode(error)
		if (code) return error as ORPCError<string, { code: string }>
		return new ORPCError(error.code, {
			status: error.status,
			message: error.message,
			data: { code: STEP_CODE[step] },
			cause: error,
		})
	}
	if (error instanceof NotarialRenderError) {
		return new ORPCError("UNPROCESSABLE_CONTENT", {
			message: GENERIC_MESSAGE,
			data: {
				code: error.code === "LAYOUT_OVERFLOW" ? BACKDROP_CODES.layoutOverflow : STEP_CODE[step],
			},
			cause: error,
		})
	}
	return new ORPCError("INTERNAL_SERVER_ERROR", {
		message: GENERIC_MESSAGE,
		data: {
			code: STEP_CODE[step] === BACKDROP_CODES.load ? BACKDROP_CODES.unknown : STEP_CODE[step],
		},
		cause: error,
	})
}

/** Runs one backdrop step; a throw leaves as `backdropFailure`. */
export async function backdropStep<T>(
	step: BackdropStep,
	scopeKind: string,
	run: () => Promise<T> | T
): Promise<T> {
	try {
		return await run()
	} catch (error) {
		throw backdropFailure(step, error, scopeKind)
	}
}
