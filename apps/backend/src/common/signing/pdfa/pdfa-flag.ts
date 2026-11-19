import { env } from "@/config/env.config"

/**
 * QSIGN_PDFA_ENABLED (default false): the PDF/A-2b trial. Uploads are converted with
 * Ghostscript, and a package whose original was converted is finalized as PDF/A-2b before the
 * ENP and platform signatures. Off: uploads and seals are exactly what they were.
 */
export function isQsignPdfaEnabled(): boolean {
	return env.QSIGN_PDFA_ENABLED === "true"
}
