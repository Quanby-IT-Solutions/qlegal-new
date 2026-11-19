import { Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"

import { NotarialRenderError } from "@repo/notarial-pdf"
import { diagnosticMessageAllowed, PdfSanitizeError, redactDiagnostic } from "@repo/signing"

import { NOTARIO_PRODUCT_NAME } from "@/common/notarial/qlegal-notarial-render-adapter"
import { StepTimeoutError } from "@/common/signing/pdf-limits"
import { pdfSanitizeToOrpc } from "@/common/signing/sanitize-pdf"

import { sealStageOf } from "./qsign-seal-stage"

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
 * bare error (a 500 with no text) become `SEAL_FAILED` with a plain message and an incident id.
 * The client never sees the cause. The server log gets the step, the error class, and a cleaned
 * message of at most 300 characters — no stack, no file title, no key, no password, no document text.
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
	const incidentId = randomUUID()
	logSealCause(error, file.projectId, incidentId)
	return new ORPCError("INTERNAL_SERVER_ERROR", {
		message: `${NOTARIO_PRODUCT_NAME} could not seal this document.`,
		data: named({ code: SEAL_FAILED, incidentId }),
	})
}

/** The incident id on a generic seal failure, or null for every other error. */
export function sealIncidentId(error: unknown): string | null {
	if (!(error instanceof ORPCError) || !isRecord(error.data)) return null
	if (error.data.code !== SEAL_FAILED) return null
	const incidentId = error.data.incidentId
	return typeof incidentId === "string" && incidentId.trim() ? incidentId : null
}

/** Server-only. The returned oRPC error stays generic and does not carry `cause`. */
function logSealCause(error: unknown, projectId: string, incidentId: string): void {
	const stage = sealStageOf(error)
	const detail = diagnosticChain(error)
	const clipped = detail.length > 300 ? `${detail.slice(0, 297)}...` : detail
	log.error(
		`Seal failed for project ${projectId} at stage ${stage} incident ${incidentId}: ${clipped}`
	)
}

function diagnosticChain(error: unknown): string {
	const parts: string[] = []
	const seen = new Set<unknown>()
	let current: unknown = error
	for (let depth = 0; current !== undefined && current !== null && depth < 8; depth += 1) {
		if (typeof current !== "object" || seen.has(current)) {
			parts.push(redactDiagnostic(String(current)))
			break
		}
		seen.add(current)
		if (current instanceof Error) {
			if (diagnosticMessageAllowed(current)) {
				const message = redactDiagnostic(current.message)
				parts.push(`${current.name}: ${message || "no message"}`)
			} else {
				parts.push(current.name)
			}
			current = current.cause
			continue
		}
		parts.push(redactDiagnostic(String(current)))
		break
	}
	return parts.join(" <- ") || "unknown error"
}
