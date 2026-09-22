import { env } from "@/config/env.config"

/** HyperVerge IDV API host for link-kyc, output, logs, and /v2/auth/token (PH → Singapore). */
export const HYPERVERGE_IDV_DEFAULT = "https://sgp.idv.hyperverge.co"
export const HYPERVERGE_IDV_IND = "https://ind.idv.hyperverge.co"
export const HYPERVERGE_IDV_FALLBACK_SGP = "https://sgp-state.idv.hyperverge.co"
export const HYPERVERGE_IDV_FALLBACK_IND = "https://ind-state.idv.hyperverge.co"

/** @deprecated Prefer {@link hypervergeIdvFallbackBase}; kept as the PH/SGP default. */
export const HYPERVERGE_IDV_FALLBACK = HYPERVERGE_IDV_FALLBACK_SGP

/**
 * Resolves the IDV API base URL. `HYPERVERGE_API_URL` must be an idv host
 * (e.g. https://sgp.idv.hyperverge.co for PH, https://ind.idv.hyperverge.co for India).
 * Auth-only hosts like https://auth.hyperverge.co are ignored — use `HYPERVERGE_AUTH_BASE_URL` for those.
 */
export function hypervergeIdvApiBase(): string {
	const configured = (env.HYPERVERGE_API_URL?.trim() || HYPERVERGE_IDV_DEFAULT).replace(/\/$/, "")
	// Staging India host maps to production India IDV (not Singapore).
	if (configured === "https://staging.ind.idv.hyperverge.co") {
		return HYPERVERGE_IDV_IND
	}
	if (configured.includes("idv.hyperverge")) {
		return configured
	}
	return HYPERVERGE_IDV_DEFAULT
}

/** State/failover host matching the primary IDV region. */
export function hypervergeIdvFallbackBase(primary = hypervergeIdvApiBase()): string {
	if (primary.includes("ind.idv") || primary.includes("staging.ind")) {
		return HYPERVERGE_IDV_FALLBACK_IND
	}
	return HYPERVERGE_IDV_FALLBACK_SGP
}
