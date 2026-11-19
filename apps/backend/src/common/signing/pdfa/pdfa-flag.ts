import { env } from "@/config/env.config"

/**
 * QSIGN_SC_PDFA_COPY_ENABLED (default false): each seal also builds an unencrypted PDF/A-2b copy
 * for the Supreme Court, signed separately. Off: seals are exactly what they were.
 */
export function isQsignScPdfaCopyEnabled(): boolean {
	return env.QSIGN_SC_PDFA_COPY_ENABLED === "true"
}
