import { doconchainOrgEmailFallback, env } from "@/config/env.config"

import { type DoconchainAdapterService } from "./doconchain-adapter.service"

function isDoconchainUnauthorizedError(message: string): boolean {
	return message.includes("401") || message.toLowerCase().includes("unauthorized")
}

function plotLinkHasSessionToken(url: URL): boolean {
	return (
		url.searchParams.has("token") ||
		url.searchParams.has("api_token") ||
		url.searchParams.has("apiToken")
	)
}

const PLOT_LINK_MAX_ATTEMPTS = 3

/**
 * After a fresh ENP token mint (especially doc 2+), DocOnChain often returns a URL-valid
 * API workspace link whose SPA still boots with Digital Certificate NONE and SAVE/SIGN NOW
 * disabled. Waiting briefly then reminting yields a navigable link against a ready session.
 */
export const PLOT_LINK_SESSION_WARM_MS = 1000

function sleepMs(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

export const DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR =
	"DocOnChain plot link is missing API workspace parameters (user_type=ENTERPRISE_API, rm=true). Recreate the signing project."

export function isDoconchainShortPlotLink(link: string): boolean {
	try {
		return new URL(link.trim()).hostname === "link.doconchain.com"
	} catch {
		return false
	}
}

/** True when the URL has every query param the API plot workspace needs before opening a tab. */
export function isDoconchainPlotWorkspaceUrlReady(
	link: string,
	projectOwnerEmail: string
): boolean {
	if (isDoconchainShortPlotLink(link)) return true

	try {
		const url = new URL(link.trim())
		if (url.searchParams.get("api") !== "true") return false
		if (url.searchParams.get("user_type") !== "ENTERPRISE_API") return false
		if (url.searchParams.get("rm") !== "true") return false
		if (!plotLinkHasSessionToken(url)) return false

		const signerRole = url.searchParams.get("signer_role")?.trim().toLowerCase()
		if (signerRole === "viewer") return false

		const owner = projectOwnerEmail.trim().toLowerCase()
		const linkEmail = url.searchParams.get("email")?.trim().toLowerCase()
		if (linkEmail && owner && linkEmail !== owner) return false

		return true
	} catch {
		return false
	}
}

export function isDoconchainPlotLinkRecreateWorthyError(message: string): boolean {
	return (
		message.includes("signer link") ||
		message.includes("signing session") ||
		message.includes("Viewer") ||
		message.includes("enterprise project editor") ||
		message.includes("session token") ||
		message.includes("missing api=true") ||
		message.includes("API workspace parameters") ||
		message.includes("different user") ||
		message.includes("not API-integrated") ||
		message.includes("ENTERPRISE_API workspace")
	)
}

/**
 * DocOnChain non-API-integrated projects return plot URLs like:
 * `...?token=…&api_token=…&api=true&signer_role=Signer` without `user_type` / `rm=true`.
 * Normalizing query params does not fix the wrong in-app UI — the project must be recreated.
 */
export function rawDoconchainPlotLinkIndicatesNonApiProject(rawLink: string): boolean {
	if (isDoconchainShortPlotLink(rawLink)) return false

	try {
		const url = new URL(rawLink.trim())
		if (!plotLinkHasSessionToken(url)) return false
		if (
			url.searchParams.get("user_type") === "ENTERPRISE_API" &&
			url.searchParams.get("rm") === "true"
		) {
			return false
		}
		const signerRole = url.searchParams.get("signer_role")?.trim().toLowerCase()
		if (signerRole && signerRole !== "signer") return false
		return url.searchParams.get("api") === "true" || plotLinkHasSessionToken(url)
	} catch {
		return false
	}
}

/**
 * Whether a persisted DocOnChain project must be recreated before plotting.
 * `is_api_integration=true` alone is not enough — doc 2+ often still mints signer UI URLs
 * (`signer_role=Signer` without `user_type` / `rm=true`, or wrong `email=`).
 */
export async function doconchainProjectPlotLinkNeedsRecreate(
	dc: DoconchainAdapterService,
	args: { projectUuid: string; enpEmail: string }
): Promise<boolean> {
	const enpEmail = args.enpEmail.trim()
	const projectUuid = args.projectUuid.trim()
	if (!enpEmail || !projectUuid) return true

	const token = await dc.getAccessToken(enpEmail, {
		allowOrgFallback: false,
		preferGenerated: true,
	})
	if (token.startsWith("mock_dc_token_")) return false

	const apiIntegrated = await dc.readProjectApiIntegrationFlag({ token, projectUuid })
	if (apiIntegrated === false) return true

	try {
		const raw = await dc.getEditDraftProjectLink({ token, projectUuid })
		if (rawDoconchainPlotLinkIndicatesNonApiProject(raw)) return true
		if (isDoconchainShortPlotLink(raw)) return false

		const normalized = normalizeDoconchainPlotLink(raw)
		return !isDoconchainPlotWorkspaceUrlReady(normalized, enpEmail)
	} catch {
		return true
	}
}

export const DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR =
	"DocOnChain project is not API-integrated (plot link missing ENTERPRISE_API workspace). Recreate the signing project."

/**
 * DocOnChain plot redirects are inconsistent. The API workspace needs `api=true`, and the "good"
 * URLs also include `user_type=ENTERPRISE_API` and `rm=true` (without relying on api=true alone).
 */
export function normalizeDoconchainPlotLink(link: string): string {
	const url = new URL(link.trim())
	const looksLikePlotLink =
		url.searchParams.get("user_type") === "ENTERPRISE_API" ||
		url.searchParams.get("signer_role")?.trim().toLowerCase() === "signer" ||
		plotLinkHasSessionToken(url)

	if (!looksLikePlotLink) return url.toString()

	if (!url.searchParams.has("page")) {
		url.searchParams.set("page", "1")
	}
	// Always force API workspace params — DocOnChain sometimes omits or strips them.
	url.searchParams.set("api", "true")
	url.searchParams.set("user_type", "ENTERPRISE_API")
	url.searchParams.set("rm", "true")
	return url.toString()
}

/** Client-ready plot URL with every API workspace param set before opening a browser tab. */
export function finalizeDoconchainPlotLinkForClient(
	link: string,
	projectOwnerEmail: string
): string {
	const normalized = isDoconchainShortPlotLink(link)
		? link.trim()
		: normalizeDoconchainPlotLink(link)
	assertDoconchainEditDraftPlotLink(normalized, projectOwnerEmail)
	if (!isDoconchainPlotWorkspaceUrlReady(normalized, projectOwnerEmail)) {
		throw new Error(DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR)
	}
	return normalized
}

/** Plot links must open the API-integrated signer workspace (`token` + `api=true`), not the raw enterprise editor. */
export function assertDoconchainEditDraftPlotLink(link: string, projectOwnerEmail: string): void {
	const url = new URL(link)
	const owner = projectOwnerEmail.trim().toLowerCase()
	const hasSessionToken = plotLinkHasSessionToken(url)
	const hasApiMode = url.searchParams.get("api") === "true"
	const enterpriseWithoutToken =
		url.searchParams.has("user_type") && !hasSessionToken && !hasApiMode

	if (enterpriseWithoutToken) {
		throw new Error(
			"DocOnChain returned the enterprise project editor without a session token. Recreate the signing project."
		)
	}

	if (hasSessionToken && !hasApiMode) {
		throw new Error("DocOnChain plot link is missing api=true. Recreate the signing project.")
	}

	if (url.searchParams.get("user_type") === "ENTERPRISE_API" && !hasApiMode) {
		throw new Error(
			"DocOnChain enterprise plot link is missing api=true. Recreate the signing project."
		)
	}

	const signerRole = url.searchParams.get("signer_role")?.trim().toLowerCase()
	if (signerRole === "viewer") {
		throw new Error(
			"DocOnChain opened the project creator as Viewer. Recreate the signing project."
		)
	}

	const linkEmail = url.searchParams.get("email")?.trim().toLowerCase()
	if (linkEmail && owner && linkEmail !== owner) {
		throw new Error(
			"DocOnChain returned a plot link for a different user. Retry plot or recreate the signing project."
		)
	}

	if (!hasSessionToken && !hasApiMode) {
		throw new Error(
			"DocOnChain plot link is missing the session token. Recreate the signing project."
		)
	}
}

export async function generateDoconchainPlotLink(
	dc: DoconchainAdapterService,
	args: {
		projectUuid: string
		projectOwnerEmail: string
	}
): Promise<string> {
	const ownerEmail = args.projectOwnerEmail.trim()
	if (!ownerEmail) {
		throw new Error("ENP email is required to mint DocOnChain plot links")
	}

	const mintPlotLink = async (refreshToken: boolean): Promise<string> => {
		if (refreshToken) {
			dc.clearTokenCacheForEmail(ownerEmail)
		}
		const token = await dc.getAccessToken(ownerEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		const raw = await dc.getEditDraftProjectLink({
			token,
			projectUuid: args.projectUuid,
		})
		if (isDoconchainShortPlotLink(raw)) {
			const shortLink = raw.trim()
			assertDoconchainEditDraftPlotLink(shortLink, ownerEmail)
			return shortLink
		}
		if (rawDoconchainPlotLinkIndicatesNonApiProject(raw)) {
			throw new Error(DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR)
		}
		const link = normalizeDoconchainPlotLink(raw)
		assertDoconchainEditDraftPlotLink(link, ownerEmail)
		return link
	}

	let lastError: unknown
	let readyLink: string | undefined
	for (let attempt = 0; attempt < PLOT_LINK_MAX_ATTEMPTS; attempt++) {
		const refreshToken = attempt > 0
		try {
			const link = await mintPlotLink(refreshToken)
			if (isDoconchainPlotWorkspaceUrlReady(link, ownerEmail)) {
				readyLink = finalizeDoconchainPlotLinkForClient(link, ownerEmail)
				break
			}
			if (attempt < PLOT_LINK_MAX_ATTEMPTS - 1) {
				dc.clearTokenCacheForEmail(ownerEmail)
				continue
			}
			throw new Error(DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR)
		} catch (e) {
			lastError = e
			const msg = e instanceof Error ? e.message : String(e)
			if (isDoconchainUnauthorizedError(msg) && attempt < PLOT_LINK_MAX_ATTEMPTS - 1) {
				continue
			}
			throw e instanceof Error ? e : new Error(String(e))
		}
	}

	if (!readyLink) {
		throw lastError instanceof Error ? lastError : new Error(String(lastError))
	}

	// First mint warms the ENP session; remint after settle so the opened tab is not half-ready.
	await sleepMs(PLOT_LINK_SESSION_WARM_MS)
	try {
		const warmed = await mintPlotLink(true)
		if (isDoconchainPlotWorkspaceUrlReady(warmed, ownerEmail)) {
			return finalizeDoconchainPlotLinkForClient(warmed, ownerEmail)
		}
	} catch {
		// Prefer the first ready link over failing the plot open.
	}
	return readyLink
}

/**
 * Pre-signed IEN/REN: open the DocOnChain project workspace to apply the notarial seal.
 * Do not use `/link/generate` — that endpoint is for live per-signer signing URLs.
 */
export async function mintPresignedDoconchainAccessLink(
	dc: DoconchainAdapterService,
	args: {
		projectUuid: string
		enpEmail: string
		/** After plot complete, prefer per-signer sign link — edit-draft often opens DC login until DC catches up. */
		afterPlotComplete?: boolean
	}
): Promise<string> {
	const ownerEmail = args.enpEmail.trim()
	const orgEmail = doconchainOrgEmailFallback()?.trim()
	const tokenCandidates = [ownerEmail, orgEmail].filter(
		(email, index, all): email is string => Boolean(email) && all.indexOf(email) === index
	)
	if (!tokenCandidates.length) {
		throw new Error("ENP email is required to open the DocOnChain pre-signed seal workspace")
	}

	const finalizeAccessLink = (link: string): string => {
		if (isDoconchainShortPlotLink(link)) {
			assertDoconchainEditDraftPlotLink(link.trim(), ownerEmail)
			return link.trim()
		}
		return finalizeDoconchainPlotLinkForClient(link, ownerEmail)
	}

	const mintSignLink = async (token: string): Promise<string> => {
		const link = normalizeDoconchainPlotLink(
			await dc.getSignLink({
				token,
				projectUuid: args.projectUuid,
				email: ownerEmail,
			})
		)
		assertDoconchainEditDraftPlotLink(link, ownerEmail)
		return finalizeAccessLink(link)
	}

	const mintEditDraftLink = async (token: string): Promise<string> => {
		const link = normalizeDoconchainPlotLink(
			await dc.getEditDraftProjectLink({
				token,
				projectUuid: args.projectUuid,
			})
		)
		assertDoconchainEditDraftPlotLink(link, ownerEmail)
		return finalizeAccessLink(link)
	}

	const mintAccessLink = async (token: string): Promise<string> => {
		if (args.afterPlotComplete) {
			try {
				return await mintSignLink(token)
			} catch {
				// Fall back to edit-draft when sign link is not ready yet.
				return mintEditDraftLink(token)
			}
		}

		try {
			return await mintEditDraftLink(token)
		} catch {
			// After plotting, DC may reject edit-draft links (401) — use per-signer seal URL instead.
			return mintSignLink(token)
		}
	}

	let lastError: unknown
	for (const tokenEmail of tokenCandidates) {
		for (let attempt = 0; attempt < PLOT_LINK_MAX_ATTEMPTS; attempt++) {
			try {
				if (attempt > 0) {
					dc.clearTokenCacheForEmail(tokenEmail)
				}
				const token = await dc.getAccessToken(tokenEmail, {
					allowOrgFallback: false,
					preferGenerated: true,
				})
				const link = await mintAccessLink(token)
				if (
					isDoconchainShortPlotLink(link) ||
					isDoconchainPlotWorkspaceUrlReady(link, ownerEmail)
				) {
					return link
				}
				if (attempt < PLOT_LINK_MAX_ATTEMPTS - 1) {
					dc.clearTokenCacheForEmail(tokenEmail)
					continue
				}
				throw new Error(DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR)
			} catch (e) {
				lastError = e
				const msg = e instanceof Error ? e.message : String(e)
				if (isDoconchainUnauthorizedError(msg) && attempt < PLOT_LINK_MAX_ATTEMPTS - 1) {
					dc.clearTokenCacheForEmail(tokenEmail)
					continue
				}
				if (isDoconchainUnauthorizedError(msg)) {
					dc.clearTokenCacheForEmail(tokenEmail)
					break
				}
				throw e instanceof Error ? e : new Error(String(e))
			}
		}
	}

	const staticToken = env.DOCONCHAIN_API_TOKEN?.trim()
	const forceGenerated = env.DOCONCHAIN_FORCE_GENERATED_TOKEN === "true"
	if (staticToken && !forceGenerated) {
		try {
			const link = await mintAccessLink(staticToken)
			if (isDoconchainShortPlotLink(link) || isDoconchainPlotWorkspaceUrlReady(link, ownerEmail)) {
				return link
			}
			throw new Error(DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR)
		} catch (e) {
			lastError = e
		}
	}

	throw lastError instanceof Error ? lastError : new Error(String(lastError))
}
