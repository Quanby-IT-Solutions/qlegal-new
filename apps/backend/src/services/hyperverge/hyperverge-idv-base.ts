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
 * Host for POST /v2/auth/token.
 * Must be an `*.idv.hyperverge.co` host. `HYPERVERGE_AUTH_BASE_URL` is only used when it is
 * already an IDV host — `https://auth.hyperverge.co` is ignored (that host does not mint SDK tokens).
 */
export function hypervergeAuthApiBase(): string {
	const configuredAuth = env.HYPERVERGE_AUTH_BASE_URL?.trim().replace(/\/$/, "")
	if (configuredAuth?.includes("idv.hyperverge")) {
		return configuredAuth
	}
	return hypervergeIdvApiBase()
}

/** Ordered auth-token hosts: configured region first, then the other office (SGP ↔ IND). */
export function hypervergeAuthTokenBases(): string[] {
	const primary = hypervergeAuthApiBase()
	const bases = [primary]

	if (primary.includes("idv.hyperverge")) {
		const regional = hypervergeIdvFallbackBase(primary)
		if (!bases.includes(regional)) bases.push(regional)
	}

	// App credentials are often provisioned in only one office; try the other after regional failover.
	for (const extra of [
		HYPERVERGE_IDV_DEFAULT,
		HYPERVERGE_IDV_FALLBACK_SGP,
		HYPERVERGE_IDV_IND,
		HYPERVERGE_IDV_FALLBACK_IND,
	]) {
		if (!bases.includes(extra)) bases.push(extra)
	}

	return bases
}

/**
 * Hosted workflow start (`/v1/link-kyc/start`) — not Logs/Output.
 * Prefer India first (SGP start is often unhealthy for this app), then Singapore.
 * Skip ind-state (nginx 404 for start).
 */
export function hypervergeHostedStartBases(): string[] {
	const primary = hypervergeIdvApiBase()
	if (primary.includes("ind.idv") || primary.includes("staging.ind")) {
		return [HYPERVERGE_IDV_IND, HYPERVERGE_IDV_DEFAULT, HYPERVERGE_IDV_FALLBACK_SGP]
	}
	if (primary.includes("sgp.idv") || primary.includes("sgp-state")) {
		return [HYPERVERGE_IDV_IND, HYPERVERGE_IDV_DEFAULT, HYPERVERGE_IDV_FALLBACK_SGP]
	}
	return [primary, hypervergeIdvFallbackBase(primary)].filter(
		(host, index, all) => all.indexOf(host) === index
	)
}
