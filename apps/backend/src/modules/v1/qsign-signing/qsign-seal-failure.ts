import { Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { NotarialRenderError } from "@repo/notarial-pdf"
import { PdfSanitizeError } from "@repo/signing"

import { NOTARIO_PRODUCT_NAME } from "@/common/notarial/qlegal-notarial-render-adapter"
import { StepTimeoutError } from "@/common/signing/pdf-limits"
import { pdfSanitizeToOrpc } from "@/common/signing/sanitize-pdf"

/** Stable codes, beside the PDF_* codes from the sanitize step. Public contract: add, never rename. */
export const SEAL_TIMEOUT = "SEAL_TIMEOUT"
export const SEAL_FAILED = "SEAL_FAILED"

export const SEAL_TIMEOUT_MESSAGE =
	"Sealing this document took too long, so nothing was changed. Try again in a moment. If it keeps happening, export it as a new, smaller PDF."

const log = new Logger("QsignNotarizeSeal")

/**
 * A file name safe to show back to the person who owns it: no control characters, one line,
 * bounded. It is shown in the error, never written to a log.
 */
export function displayFileName(title: string | null | undefined): string | null {
	const clean = (title ?? "")
		.replace(/[\u0000-\u001f\u007f]+/g, " ")
		.replace(/\s+/g, " ")
		.trim()
	if (!clean) return null
	return clean.length > 120 ? `${clean.slice(0, 117)}...` : clean
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null
}

/**
 * Whatever stopped one document's seal, as an oRPC error that says which file failed and why:
 * the same code, status and message the step raised, plus `data.fileName`. Steps that raised a
 * bare error (a 500 with no text) become `SEAL_FAILED` with a plain message, and the cause goes to
 * the server log by class name only, never its message (it can quote document text).
 */
export function sealFailure(
	error: unknown,
	file: { projectId: string; title: string | null | undefined }
): ORPCError<string, Record<string, unknown>> {
	const fileName = displayFileName(file.title)
	const named = (data: Record<string, unknown>) => (fileName ? { ...data, fileName } : data)

	if (error instanceof StepTimeoutError) {
		log.warn(`Seal timed out for project ${file.projectId} after ${error.ms} ms`)
		return new ORPCError("UNPROCESSABLE_CONTENT", {
			message: SEAL_TIMEOUT_MESSAGE,
			data: named({ code: SEAL_TIMEOUT }),
		})
	}
	if (error instanceof PdfSanitizeError) {
		return sealFailure(pdfSanitizeToOrpc(error), file)
	}
	if (error instanceof ORPCError) {
		const data = isRecord(error.data) ? error.data : {}
		return new ORPCError(error.code, {
			status: error.status,
			message: error.message,
			data: named(data),
			cause: error,
		})
	}
	if (error instanceof NotarialRenderError) {
		return new ORPCError("UNPROCESSABLE_CONTENT", {
			message: `${NOTARIO_PRODUCT_NAME} could not render the notarial certificate. ${error.message}`,
			data: named({ code: SEAL_FAILED }),
		})
	}
	const cause = error instanceof Error ? error.name : "unknown error"
	log.error(`Seal failed for project ${file.projectId}: ${cause}`)
	return new ORPCError("INTERNAL_SERVER_ERROR", {
		message: `${NOTARIO_PRODUCT_NAME} could not seal this document.`,
		data: named({ code: SEAL_FAILED }),
	})
}
