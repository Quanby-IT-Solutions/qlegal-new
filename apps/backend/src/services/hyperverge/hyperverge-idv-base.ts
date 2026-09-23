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

/**
 * Logs + Output APIs only (HyperVerge PH requirement). Always Singapore — never India.
 * @see https://sgp.idv.hyperverge.co/v1/link-kyc/results
 * @see https://sgp.idv.hyperverge.co/v1/output
 */
export function hypervergeResultsApiBase(): string {
	const configured = (env.HYPERVERGE_API_URL?.trim() || HYPERVERGE_IDV_DEFAULT).replace(/\/$/, "")
	if (
		configured.includes("sgp.idv.hyperverge") ||
		configured.includes("sgp-state.idv.hyperverge")
	) {
		return configured.includes("sgp-state") ? HYPERVERGE_IDV_DEFAULT : configured
	}
	return HYPERVERGE_IDV_DEFAULT
}

/** Singapore state failover for Logs/Output only — never India. */
export function hypervergeResultsFallbackBase(): string {
	return HYPERVERGE_IDV_FALLBACK_SGP
}

/**
 * Host for POST /v2/auth/token. Prefers `HYPERVERGE_AUTH_BASE_URL`, else the IDV API base.
 * Auth-only hosts (auth.hyperverge.co) are valid here — unlike {@link hypervergeIdvApiBase}.
 */
export function hypervergeAuthApiBase(): string {
	const authOnly = env.HYPERVERGE_AUTH_BASE_URL?.trim().replace(/\/$/, "")
	if (authOnly) return authOnly
	return hypervergeIdvApiBase()
}

/** Ordered auth-token hosts to try (primary → regional state → cross-region last resort). */
export function hypervergeAuthTokenBases(): string[] {
	const primary = hypervergeAuthApiBase()
	const bases = [primary]

	if (primary.includes("idv.hyperverge")) {
		const regional = hypervergeIdvFallbackBase(primary)
		if (!bases.includes(regional)) bases.push(regional)
	}

	// SGP often 404s /v2/auth/token until the app is provisioned there; India still mints tokens.
	if (primary.includes("sgp.idv") || primary.includes("sgp-state")) {
		for (const extra of [HYPERVERGE_IDV_IND, HYPERVERGE_IDV_FALLBACK_IND]) {
			if (!bases.includes(extra)) bases.push(extra)
		}
	}

	return bases
}

/**
 * Hosted workflow start (`/v1/link-kyc/start`) — not Logs/Output.
 * Prefer India when SGP is configured: SGP currently 500s start for this app and
 * burning SGP retries then hits India 429. Skip ind-state (nginx 404 for start).
 */
export function hypervergeHostedStartBases(): string[] {
	const primary = hypervergeIdvApiBase()
	if (primary.includes("sgp.idv") || primary.includes("sgp-state")) {
		return [HYPERVERGE_IDV_IND, HYPERVERGE_IDV_DEFAULT, HYPERVERGE_IDV_FALLBACK_SGP]
	}
	if (primary.includes("ind.idv")) {
		return [HYPERVERGE_IDV_IND]
	}
	return [primary, hypervergeIdvFallbackBase(primary)].filter(
		(host, index, all) => all.indexOf(host) === index
	)
}
