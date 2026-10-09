import type { QlegalFilePurpose } from "../file-buckets"

/** Purposes whose files reach a signing provider, and are therefore worth shrinking. */
const COMPRESSIBLE_PURPOSES = new Set<QlegalFilePurpose>(["qs_original", "appointment_attachment"])

/**
 * Below this, optimising costs a round trip and image quality to save nothing.
 *
 * Well under DocuSign's 25MB ceiling on purpose: our own notarial certificate adds bytes
 * after this point (`render-notarial-stamp.ts` disables object-stream compression so the
 * seal marker stays machine-readable), so a document that squeaks under the limit on upload
 * can still cross it before the envelope is built. Shrinking from 8MB leaves that headroom.
 */
export const COMPRESS_MIN_BYTES = 8 * 1024 * 1024

/**
 * Whether an upload is worth sending to the optimiser.
 *
 * Pure, and separate from the HTTP call, because this is the half that encodes decisions —
 * which documents, how large, which formats — and the half most likely to be wrong. The
 * network round trip has no judgement in it.
 */
export function shouldOptimizeForSigning(args: {
	purpose: QlegalFilePurpose
	mimetype: string
	sizeBytes: number
}): boolean {
	// Only documents that will actually be signed. Compliance exports and AI-analysis
	// inputs never reach a provider, and re-encoding someone's evidence to save storage is
	// not a trade this code is entitled to make.
	if (!COMPRESSIBLE_PURPOSES.has(args.purpose)) return false
	// Word documents arrive here already converted; anything still not a PDF is not ours to
	// re-encode.
	if (args.mimetype.trim().toLowerCase() !== "application/pdf") return false
	return args.sizeBytes >= COMPRESS_MIN_BYTES
}
