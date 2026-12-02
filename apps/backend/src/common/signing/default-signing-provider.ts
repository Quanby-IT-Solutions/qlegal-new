import { env } from "@/config/env.config"

/**
 * Provider stamped onto newly created signing rows (`quicksign_projects`,
 * `meeting_signature_requests`). "qsign" routes the document through the
 * in-app qsign ceremony; null keeps the legacy DocOnChain/DocuSign pop-up
 * flow the row-level readers fall back to.
 */
export function defaultSigningProviderForNewProjects(): "qsign" | null {
	return env.DOCUMENT_SIGNING_PROVIDER === "qsign" ? "qsign" : null
}
