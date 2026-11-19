import { env } from "@/config/env.config"

/**
 * QSIGN_PDFA_ENABLED (default false). On: the seal converts the composed package to PDF/A-2b
 * with Ghostscript before the ENP and platform signatures, falling back to a plain signed PDF
 * when the conversion fails. Off: the package is signed as composed. Either way the notarized
 * PDF has no open password; the verification-page password is separate and unchanged.
 */
export function isQsignPdfaEnabled(): boolean {
	return env.QSIGN_PDFA_ENABLED === "true"
}
