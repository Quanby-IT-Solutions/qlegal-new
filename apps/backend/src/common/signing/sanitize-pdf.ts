import { BadRequestException, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import {
	describePdfSanitizeFailure,
	PdfSanitizeError,
	sanitizePdfForSigning,
	type PriorSignatureHandling,
} from "@repo/signing"

import { pdfLimits, StepTimeoutError, withTimeout, type PdfLimitSettings } from "./pdf-limits"

const log = new Logger("PdfSanitize")

/**
 * The one sanitize step for every place the platform reads an uploaded PDF before it is signed:
 * the QuickSign upload, the placement backdrop and Complete. The output is deterministic, so all
 * three see the same bytes.
 *
 * A file that cannot be processed throws `PdfSanitizeError`. The server log gets the stage, the
 * code and a redacted parser note (no document text); the client gets a message and a code.
 *
 * Capped: a file over the size or page cap is `PDF_TOO_LARGE` / `PDF_TOO_MANY_PAGES`, and a repair
 * that runs past the time cap is `PDF_TOO_SLOW`, so one heavy or malformed file cannot stall work
 * that waits on it.
 */
export async function sanitizePdfBytes(
	bytes: Uint8Array,
	stage: "upload" | "backdrop" | "complete",
	limits: Pick<PdfLimitSettings, "maxBytes" | "maxPages" | "sanitizeMs"> = pdfLimits()
): Promise<Uint8Array> {
	try {
		const { maxBytes, maxPages, sanitizeMs } = limits
		// The same cap runs two ways: the repair checks its own clock between stages (so the QUA-653
		// rebuild stops at the cap), and this race gives up on a single stage that never returns.
		return (
			await withTimeout(
				sanitizePdfForSigning(bytes, {
					maxBytes,
					maxPages,
					maxMs: sanitizeMs,
					priorSignatures: priorSignatureHandling(stage),
				}),
				sanitizeMs
			)
		).bytes
	} catch (error) {
		if (error instanceof StepTimeoutError) {
			const slow = new PdfSanitizeError("PDF_TOO_SLOW", { cause: error })
			log.warn(`Refused a PDF at ${stage}: ${slow.pdfCode} (${bytes.length} bytes)`)
			throw slow
		}
		if (error instanceof PdfSanitizeError) {
			log.warn(
				`Refused a PDF at ${stage}: ${describePdfSanitizeFailure(error)} (${bytes.length} bytes)`
			)
		}
		throw error
	}
}

/**
 * Every caller reads the client's uploaded document. At upload a PDF signed elsewhere is stored as
 * it came (it is the evidence, byte for byte); the backdrop and Complete work on a copy with those
 * prior signatures flattened, which is what gets the notarial seal. Both stages flatten the same
 * way, so the backdrop is still the document that is sealed.
 */
function priorSignatureHandling(stage: "upload" | "backdrop" | "complete"): PriorSignatureHandling {
	return stage === "upload" ? "keep" : "flatten"
}

/** A 400 body of `{ code, message }`, which the HTTP filter returns as `error.details.code`. */
export function pdfSanitizeToHttp(error: PdfSanitizeError): BadRequestException {
	return new BadRequestException({ code: error.pdfCode, message: error.message })
}

/** The same refusal for an oRPC procedure: `BAD_REQUEST`, the message and `data.code`. */
export function pdfSanitizeToOrpc(
	error: PdfSanitizeError
): ORPCError<"BAD_REQUEST", { code: string }> {
	return new ORPCError("BAD_REQUEST", { message: error.message, data: { code: error.pdfCode } })
}
