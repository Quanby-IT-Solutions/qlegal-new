import { doconchainOrgEmailFallback, env } from "@/config/env.config"

import { type DoconchainAdapterService } from "./doconchain-adapter.service"
import { generateDoconchainSignLink } from "./generate-sign-link"

function isDoconchainUnauthorizedError(message: string): boolean {
	return message.includes("401") || message.toLowerCase().includes("unauthorized")
}

/** DocOnChain rejects edit-draft/plot links once the envelope has been sent for signing. */
export function isDoconchainProjectAlreadySentError(message: string): boolean {
	return /project has already been sent/i.test(message)
}

function plotLinkHasSessionToken(url: URL): boolean {
	return (
		url.searchParams.has("token") ||
		url.searchParams.has("api_token") ||
		url.searchParams.has("apiToken")
	)
}

/**
 * DocOnChain sometimes puts the plot session in the path (`/O9YBBdPZx9ahKpL`) instead of
 * `?token=` / `?api_token=`. Those URLs still open the correct ENTERPRISE_API plotter when
 * `user_type=ENTERPRISE_API` and `api=true` are present.
 */
function plotLinkHasPathSession(url: URL): boolean {
	const segments = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean)
	if (segments.length !== 1) return false
	const slug = segments[0] ?? ""
	if (!slug || slug.startsWith("plot-mock")) return false
	return /^[A-Za-z0-9_-]{6,}$/.test(slug)
}

/** Query token/api_token, or path slug + ENTERPRISE_API API workspace. */
function plotLinkHasWorkspaceSession(url: URL): boolean {
	if (plotLinkHasSessionToken(url)) return true
	const isEnterpriseApiWorkspace =
		url.searchParams.get("user_type") === "ENTERPRISE_API" && url.searchParams.get("api") === "true"
	return isEnterpriseApiWorkspace && plotLinkHasPathSession(url)
}

const PLOT_LINK_MAX_ATTEMPTS = 2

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
	// Short links must be expanded server-side — redirect targets often omit ENTERPRISE_API/rm.
	if (isDoconchainShortPlotLink(link)) return false

	try {
		const url = new URL(link.trim())
		if (url.searchParams.get("api") !== "true") return false
		if (url.searchParams.get("user_type") !== "ENTERPRISE_API") return false
		if (url.searchParams.get("rm") !== "true") return false
		if (!plotLinkHasWorkspaceSession(url)) return false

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
	const msg = message.toLowerCase()
	return (
		msg.includes("signer link") ||
		msg.includes("signing session") ||
		msg.includes("viewer") ||
		msg.includes("enterprise project editor") ||
		msg.includes("session token") ||
		msg.includes("missing api=true") ||
		msg.includes("api workspace parameters") ||
		msg.includes("different user") ||
		msg.includes("not api-integrated") ||
		msg.includes("enterprise_api workspace") ||
		// Stale UUID / project owned by a different DC user (e.g. org vs ENP remint mismatch).
		msg.includes("project not found")
	)
}

/**
 * DocOnChain non-API-integrated projects return plot URLs like:
 * `...?token=…&api_token=…&api=true&signer_role=Signer` without `user_type` / `rm=true`.
 * Normalizing query params does not fix the wrong in-app UI — the project must be recreated.
 *
 * Path-session ENTERPRISE_API URLs (`/slug?user_type=ENTERPRISE_API&api=true`) are valid
 * even when `rm` / query tokens are absent (normalization adds `rm`).
 */
export function rawDoconchainPlotLinkIndicatesNonApiProject(rawLink: string): boolean {
	if (isDoconchainShortPlotLink(rawLink)) return false

	try {
		const url = new URL(rawLink.trim())
		if (
			url.searchParams.get("user_type") === "ENTERPRISE_API" &&
			(url.searchParams.get("rm") === "true" || plotLinkHasPathSession(url))
		) {
			return false
		}
		if (!plotLinkHasSessionToken(url) && !plotLinkHasPathSession(url)) return false
		const signerRole = url.searchParams.get("signer_role")?.trim().toLowerCase()
		if (signerRole && signerRole !== "signer") return false
		return url.searchParams.get("user_type") !== "ENTERPRISE_API"
	} catch {
		return false
	}
}

/**
 * Whether a persisted DocOnChain project must be recreated before plotting.
 * Only the API-integration flag is checked here — do not mint a throwaway plot
 * link (one-time token / extra DC login → SESSION ENDED in the browser).
 * Signer-UI URLs are still caught when the real plot link is minted.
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
	return apiIntegrated === false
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
		plotLinkHasSessionToken(url) ||
		plotLinkHasPathSession(url)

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

/**
 * Prefer path-session ENTERPRISE_API URLs (no query tokens). Token sessions often rewrite into
 * the Create Project / guest shell even when `user_type` was present on the first navigation.
 */
export function preferEnterpriseApiPlotOpenUrl(link: string): string {
	const url = new URL(normalizeDoconchainPlotLink(link))
	const isEnterpriseApi =
		url.searchParams.get("user_type") === "ENTERPRISE_API" &&
		url.searchParams.get("api") === "true"
	if (isEnterpriseApi && plotLinkHasPathSession(url)) {
		url.searchParams.delete("token")
		url.searchParams.delete("api_token")
		url.searchParams.delete("apiToken")
	}
	return url.toString()
}

/** DocOnChain plot sessions must bind to the ENP who owns the project (sub-org accounts vary). */
function injectPlotLinkOwnerEmail(link: string, projectOwnerEmail: string): string {
	const owner = projectOwnerEmail.trim().toLowerCase()
	if (!owner) return link
	const url = new URL(link)
	const linkEmail = url.searchParams.get("email")?.trim().toLowerCase()
	if (!linkEmail || linkEmail !== owner) {
		url.searchParams.set("email", owner)
	}
	return url.toString()
}

/** Client-ready plot URL with every API workspace param set before opening a browser tab. */
export function finalizeDoconchainPlotLinkForClient(
	link: string,
	projectOwnerEmail: string
): string {
	if (isDoconchainShortPlotLink(link)) {
		throw new Error(
			"DocOnChain short plot links must be expanded before open. Retry plot signature fields."
		)
	}

	// Token-only signer shells without a path slug cannot be fixed with query params alone.
	if (
		rawDoconchainPlotLinkIndicatesNonApiProject(link) &&
		!plotLinkHasPathSession(new URL(link.trim()))
	) {
		throw new Error(DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR)
	}

	const opened = injectPlotLinkOwnerEmail(
		preferEnterpriseApiPlotOpenUrl(link),
		projectOwnerEmail
	)
	if (isDoconchainPlotWorkspaceUrlReady(opened, projectOwnerEmail)) {
		assertDoconchainEditDraftPlotLink(opened, projectOwnerEmail)
		return opened
	}
	if (rawDoconchainPlotLinkIndicatesNonApiProject(link)) {
		throw new Error(DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR)
	}
	throw new Error(DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR)
}

/**
 * Expand short links once, reject non-API projects, inject ENTERPRISE_API workspace params.
 * Always returns a long app URL — never `link.doconchain.com` (browser redirect opens the wrong shell).
 */
export async function materializeDoconchainPlotLinkForClient(
	dc: DoconchainAdapterService,
	link: string,
	projectOwnerEmail: string
): Promise<string> {
	let raw = link.trim()
	if (!raw) {
		throw new Error("DocOnChain plot link is empty")
	}
	if (isDoconchainShortPlotLink(raw)) {
		raw = await dc.expandDoconchainShortPlotLinkOnce(raw)
	}
	return finalizeDoconchainPlotLinkForClient(raw, projectOwnerEmail)
}

/**
 * Plot links must open the API-integrated ENTERPRISE_API workspace (`api=true` +
 * session), not the raw enterprise editor or guest signer shell.
 * Callers should run {@link normalizeDoconchainPlotLink} first so `user_type` / `rm` are set.
 */
export function assertDoconchainEditDraftPlotLink(link: string, projectOwnerEmail: string): void {
	if (isDoconchainShortPlotLink(link)) {
		throw new Error(
			"DocOnChain short plot links must be expanded before open. Retry plot signature fields."
		)
	}

	const url = new URL(link)
	const owner = projectOwnerEmail.trim().toLowerCase()
	const hasSessionToken = plotLinkHasSessionToken(url)
	const hasWorkspaceSession = plotLinkHasWorkspaceSession(url)
	const hasApiMode = url.searchParams.get("api") === "true"
	const enterpriseWithoutSession =
		url.searchParams.has("user_type") && !hasWorkspaceSession && !hasApiMode

	if (enterpriseWithoutSession) {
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

	if (!hasWorkspaceSession) {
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

	/**
	 * Mint edit-draft link, expand short redirects, and inject ENTERPRISE_API workspace
	 * params before opening in the browser. Raw signer-shell URLs (token + signer_role
	 * without user_type/rm) open the wrong DocOnChain UI.
	 */
	const mintPlotLink = async (): Promise<string> => {
		const token = await dc.getAccessToken(ownerEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		const raw = await dc.getEditDraftProjectLink({
			token,
			projectUuid: args.projectUuid,
		})
		const link = raw.trim()
		if (!/^https?:\/\//i.test(link)) {
			throw new Error(`DocOnChain plot link is not a URL: ${link.slice(0, 120)}`)
		}
		return materializeDoconchainPlotLinkForClient(dc, link, ownerEmail)
	}

	let lastError: unknown
	for (let attempt = 0; attempt < PLOT_LINK_MAX_ATTEMPTS; attempt++) {
		try {
			return await mintPlotLink()
		} catch (e) {
			lastError = e
			const msg = e instanceof Error ? e.message : String(e)
			if (isDoconchainUnauthorizedError(msg) && attempt < PLOT_LINK_MAX_ATTEMPTS - 1) {
				dc.clearTokenCacheForEmail(ownerEmail)
				continue
			}
			throw e instanceof Error ? e : new Error(String(e))
		}
	}

	throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

/**
 * Pre-signed IEN/REN: open DocOnChain for ENP seal plotting / signing.
 * - Before plot complete: edit-draft (plot workspace).
 * - After plot complete (or DC "already been sent"): per-signer sign link — never edit-draft.
 */
export async function mintPresignedDoconchainAccessLink(
	dc: DoconchainAdapterService,
	args: {
		projectUuid: string
		enpEmail: string
		/** After plot complete, mint a sign link — edit-draft fails with "Project has already been sent." */
		afterPlotComplete?: boolean
	}
): Promise<string> {
	const ownerEmail = args.enpEmail.trim()
	if (!ownerEmail) {
		throw new Error("ENP email is required to open the DocOnChain pre-signed seal workspace")
	}

	const mintSignLink = () =>
		generateDoconchainSignLink(dc, {
			projectUuid: args.projectUuid,
			signerEmail: ownerEmail,
			projectOwnerEmail: ownerEmail,
		})

	const mintEditDraftLink = async (): Promise<string> => {
		const orgEmail = doconchainOrgEmailFallback()?.trim()
		const tokenCandidates = [ownerEmail, orgEmail].filter(
			(email, index, all): email is string => Boolean(email) && all.indexOf(email) === index
		)

		let lastError: unknown
		for (const tokenEmail of tokenCandidates) {
			for (let attempt = 0; attempt < PLOT_LINK_MAX_ATTEMPTS; attempt++) {
				try {
					const token = await dc.getAccessToken(tokenEmail, {
						allowOrgFallback: false,
						preferGenerated: true,
					})
					const raw = await dc.getEditDraftProjectLink({
						token,
						projectUuid: args.projectUuid,
					})
					return materializeDoconchainPlotLinkForClient(dc, raw, ownerEmail)
				} catch (e) {
					lastError = e
					const msg = e instanceof Error ? e.message : String(e)
					if (isDoconchainProjectAlreadySentError(msg)) {
						throw e instanceof Error ? e : new Error(String(e))
					}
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
			const raw = await dc.getEditDraftProjectLink({
				token: staticToken,
				projectUuid: args.projectUuid,
			})
			return materializeDoconchainPlotLinkForClient(dc, raw, ownerEmail)
		}

		throw lastError instanceof Error ? lastError : new Error(String(lastError))
	}

	if (args.afterPlotComplete) {
		return mintSignLink()
	}

	try {
		return await mintEditDraftLink()
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		// Plot finished on DocOnChain (or links already sent) — open signer URL instead.
		if (isDoconchainProjectAlreadySentError(msg) || isDoconchainUnauthorizedError(msg)) {
			return mintSignLink()
		}
		throw e instanceof Error ? e : new Error(String(e))
	}
}
