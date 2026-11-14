import { BadRequestException, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { describePdfSanitizeFailure, PdfSanitizeError, sanitizePdfForSigning } from "@repo/signing"

const log = new Logger("PdfSanitize")

/**
 * The one sanitize step for every place the platform reads an uploaded PDF before it is signed:
 * the QuickSign upload, the placement backdrop and Complete. The output is deterministic, so all
 * three see the same bytes.
 *
 * A file that cannot be processed throws `PdfSanitizeError`. The server log gets the stage, the
 * code and a redacted parser note (no document text); the client gets a message and a code.
 */
export async function sanitizePdfBytes(
	bytes: Uint8Array,
	stage: "upload" | "backdrop" | "complete"
): Promise<Uint8Array> {
	try {
		return (await sanitizePdfForSigning(bytes)).bytes
	} catch (error) {
		if (error instanceof PdfSanitizeError) {
			log.warn(
				`Refused a PDF at ${stage}: ${describePdfSanitizeFailure(error)} (${bytes.length} bytes)`
			)
		}
		throw error
	}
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
