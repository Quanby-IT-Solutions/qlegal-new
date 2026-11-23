import { qsignEngineMode } from "@/common/signing/engine-mode"

/**
 * Provider stamped onto newly created signing rows (`quicksign_projects`,
 * `meeting_signature_requests`). qsign and qsign-remote both stamp "qsign"
 * so row-level readers stay on the in-app ceremony. null keeps the legacy
 * DocOnChain/DocuSign pop-up flow those readers fall back to.
 */
export function defaultSigningProviderForNewProjects(): "qsign" | null {
	return qsignEngineMode() === null ? null : "qsign"
}
