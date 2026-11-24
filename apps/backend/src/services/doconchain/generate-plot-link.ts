import { type DoconchainAdapterService } from "./doconchain-adapter.service"
import { generateDoconchainSignLink } from "./generate-sign-link"

function isDoconchainUnauthorizedError(message: string): boolean {
	return message.includes("401") || message.toLowerCase().includes("unauthorized")
}

/**
 * DocOnChain edit-draft often returns HTTP 500 with this NPE when the bearer is revoked /
 * unknown instead of a clean 401 — remint and retry (same recovery as unauthorized).
 */
export function isDoconchainPlotLinkServerTokenNpeError(message: string): boolean {
	const msg = message.toLowerCase()
	return (
		msg.includes("cannot read properties of null (reading 'token')") ||
		msg.includes("cannot read property 'token' of null") ||
		(msg.includes("failed to generate project link") && msg.includes("token"))
	)
}

function shouldRefreshTokenAndRetryPlot(message: string): boolean {
	return isDoconchainUnauthorizedError(message) || isDoconchainPlotLinkServerTokenNpeError(message)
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
 * `?token=` / `?api_token=`. Those URLs still open the plotter when ENTERPRISE_API + api=true.
 */
function plotLinkHasPathSession(url: URL): boolean {
	const segments = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean)
	if (segments.length !== 1) return false
	const slug = segments[0] ?? ""
	if (!slug || slug.startsWith("plot-mock")) return false
	return /^[A-Za-z0-9_-]{6,}$/.test(slug)
}

/** Attempt 1 uses the cached ENP bearer; attempt 2 remints after 401 / server `null.token` NPE. */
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

/** Path slug from a long DocOnChain plot URL (`/fzCLHrGVlfkTcCE`). Short links have none. */
export function doconchainPlotLinkPathSlug(link: string): string | null {
	try {
		const url = new URL(link.trim())
		if (isDoconchainShortPlotLink(link)) return null
		if (!plotLinkHasPathSession(url)) return null
		const segments = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean)
		return segments[0] ?? null
	} catch {
		return null
	}
}

/**
 * FIX-120523: true when the opened long plot URL is the minted project, or the
 * URL has no path slug we can judge (token-query sessions, DocuSign).
 * Unexpanded short links never match.
 */
export function doconchainPlotLinkMatchesProjectUuid(
	link: string,
	projectUuid: string | null | undefined
): boolean {
	const expected = projectUuid?.trim()
	if (!expected) return true
	if (isDoconchainShortPlotLink(link)) return false
	const slug = doconchainPlotLinkPathSlug(link)
	if (!slug) return true
	return slug === expected
}

/**
 * Notario / legacy behavior: force API plot workspace params DocOnChain sometimes omits.
 * Applies to long sb-app/stg-app URLs — not short `link.doconchain.com` redirects.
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
	url.searchParams.set("api", "true")
	url.searchParams.set("user_type", "ENTERPRISE_API")
	url.searchParams.set("rm", "true")
	return url.toString()
}

/** True when the URL has every query param the API plot workspace needs before opening a tab. */
export function isDoconchainPlotWorkspaceUrlReady(
	link: string,
	projectOwnerEmail: string
): boolean {
	// FIX-120523: short links are not workspace-ready until expanded + normalized.
	if (isDoconchainShortPlotLink(link)) return false

	try {
		const url = new URL(link.trim())
		if (url.searchParams.get("api") !== "true") return false
		if (url.searchParams.get("user_type") !== "ENTERPRISE_API") return false
		if (url.searchParams.get("rm") !== "true") return false
		if (!plotLinkHasSessionToken(url) && !plotLinkHasPathSession(url)) return false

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
		msg.includes("different project") ||
		msg.includes("short plot link did not expand") ||
		msg.includes("short redirect and was not expanded") ||
		msg.includes("not api-integrated") ||
		msg.includes("enterprise_api workspace") ||
		msg.includes("signer-shell") ||
		msg.includes("project not found") ||
		isDoconchainPlotLinkServerTokenNpeError(message)
	)
}

/**
 * Raw (pre-normalize) long URLs that look like platform guest shells without ENTERPRISE_API.
 * Short links are never classified here — browser expands them.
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
		// Token/path session without ENTERPRISE_API — normalize may still recover; do not hard-fail.
		return false
	} catch {
		return false
	}
}

/**
 * Whether a persisted DocOnChain project must be recreated before plotting.
 * Do not mint a throwaway plot link just to probe — remint can SESSION-END open tabs.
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
	// Soft: flag=0 alone does not force recreate (prelive often reports 0; normalize + open anyway).
	void apiIntegrated
	return false
}

export const DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR =
	"DocOnChain project is not API-integrated (plot link missing ENTERPRISE_API workspace). Recreate the signing project."

/**
 * Client-ready plot URL with every API workspace param set before opening a browser tab.
 * FIX-120523: short `link.doconchain.com` URLs must already be expanded — never pass them through.
 */
export function finalizeDoconchainPlotLinkForClient(
	link: string,
	projectOwnerEmail: string,
	expectedProjectUuid?: string
): string {
	if (isDoconchainShortPlotLink(link)) {
		throw new Error(
			"DocOnChain plot link is a short redirect and was not expanded. Recreate the signing project."
		)
	}
	const normalized = normalizeDoconchainPlotLink(link)
	assertDoconchainEditDraftPlotLink(normalized, projectOwnerEmail)
	if (!isDoconchainPlotWorkspaceUrlReady(normalized, projectOwnerEmail)) {
		throw new Error(DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR)
	}
	if (!doconchainPlotLinkMatchesProjectUuid(normalized, expectedProjectUuid)) {
		throw new Error(
			"DocOnChain plot link resolved to a different project. Recreate the signing project."
		)
	}
	return normalized
}

/**
 * POST edit-draft often returns a one-time `link.doconchain.com/…` URL.
 * FIX-120523: expand it with GET + `redirect: manual` (Location only; do not follow
 * the body) and normalize workspace params (`api=true`, `user_type=ENTERPRISE_API`,
 * `rm=true`).
 *
 * Trade-off: adapter comments call the short link one-time and previously said not
 * to expand server-side. DocOnChain has no documented "return a long URL" flag on
 * POST /link. Expanding with `redirect: manual` reads Location without loading the
 * workspace HTML. We cannot prove whether that GET consumes the short-link token;
 * the Location is the destination the browser would have opened, and we add the
 * missing API params to it. Returning the short link un-normalized opened the
 * stale full-shell UI.
 */
export async function materializeDoconchainPlotLinkForClient(
	dc: DoconchainAdapterService,
	link: string,
	projectOwnerEmail: string,
	expectedProjectUuid?: string
): Promise<string> {
	const raw = link.trim()
	if (!raw) {
		throw new Error("DocOnChain plot link is empty")
	}
	if (!/^https?:\/\//i.test(raw)) {
		throw new Error(`DocOnChain plot link is not a URL: ${raw.slice(0, 120)}`)
	}
	if (isDoconchainShortPlotLink(raw)) {
		const expanded = String((await dc.expandDoconchainShortPlotLinkOnce(raw)) ?? "").trim()
		if (!expanded || isDoconchainShortPlotLink(expanded)) {
			throw new Error(
				"DocOnChain short plot link did not expand to a workspace URL. Recreate the signing project."
			)
		}
		return finalizeDoconchainPlotLinkForClient(expanded, projectOwnerEmail, expectedProjectUuid)
	}
	return finalizeDoconchainPlotLinkForClient(raw, projectOwnerEmail, expectedProjectUuid)
}

/**
 * Validate plot URL after normalize. Accepts notario-style token+api_token sessions and
 * path-session ENTERPRISE_API URLs.
 */
export function assertDoconchainEditDraftPlotLink(link: string, projectOwnerEmail: string): void {
	if (isDoconchainShortPlotLink(link)) {
		throw new Error(
			"DocOnChain plot link is a short redirect and was not expanded. Recreate the signing project."
		)
	}

	const url = new URL(link.trim())
	const owner = projectOwnerEmail.trim().toLowerCase()
	const hasSessionToken = plotLinkHasSessionToken(url)
	const hasPathSession = plotLinkHasPathSession(url)
	const hasApiMode = url.searchParams.get("api") === "true"
	const enterpriseWithoutSession =
		url.searchParams.has("user_type") && !hasSessionToken && !hasPathSession && !hasApiMode

	if (enterpriseWithoutSession) {
		throw new Error(
			"DocOnChain returned the enterprise project editor without a session token. Recreate the signing project."
		)
	}

	if ((hasSessionToken || hasPathSession) && !hasApiMode) {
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

	if (!hasSessionToken && !hasPathSession && !hasApiMode) {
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
		/** Prefer session Personal vs Firm for DocOnChain branding. */
		activeContext?: "personal" | "firm" | null
	}
): Promise<string> {
	const ownerEmail = args.projectOwnerEmail.trim()
	if (!ownerEmail) {
		throw new Error("ENP email is required to mint DocOnChain plot links")
	}

	const mintPlotLink = async (refreshToken: boolean): Promise<string> => {
		if (refreshToken) {
			await dc.clearTokenCacheForEmail(ownerEmail)
		}
		const token = await dc.getAccessToken(ownerEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
			activeContext: args.activeContext,
		})
		// Do not block on is_api_integration — prelive often reports 0; open like notario.
		const raw = await dc.getEditDraftProjectLink({
			token,
			projectUuid: args.projectUuid,
		})
		if (!isDoconchainShortPlotLink(raw) && rawDoconchainPlotLinkIndicatesNonApiProject(raw)) {
			throw new Error(DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR)
		}
		return materializeDoconchainPlotLinkForClient(dc, raw, ownerEmail, args.projectUuid)
	}

	let lastError: unknown
	for (let attempt = 0; attempt < PLOT_LINK_MAX_ATTEMPTS; attempt++) {
		const refreshToken = attempt > 0
		try {
			const link = await mintPlotLink(refreshToken)
			if (isDoconchainPlotWorkspaceUrlReady(link, ownerEmail)) {
				return link
			}
			if (attempt < PLOT_LINK_MAX_ATTEMPTS - 1) {
				await dc.clearTokenCacheForEmail(ownerEmail)
				continue
			}
			throw new Error(DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR)
		} catch (e) {
			lastError = e
			const msg = e instanceof Error ? e.message : String(e)
			if (shouldRefreshTokenAndRetryPlot(msg) && attempt < PLOT_LINK_MAX_ATTEMPTS - 1) {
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
		let lastError: unknown
		for (let attempt = 0; attempt < PLOT_LINK_MAX_ATTEMPTS; attempt++) {
			try {
				if (attempt > 0) {
					await dc.clearTokenCacheForEmail(ownerEmail)
				}
				const token = await dc.getAccessToken(ownerEmail, {
					allowOrgFallback: false,
					preferGenerated: true,
				})
				const raw = await dc.getEditDraftProjectLink({
					token,
					projectUuid: args.projectUuid,
				})
				return materializeDoconchainPlotLinkForClient(
					dc,
					raw,
					ownerEmail,
					args.projectUuid
				)
			} catch (e) {
				lastError = e
				const msg = e instanceof Error ? e.message : String(e)
				if (isDoconchainProjectAlreadySentError(msg)) {
					throw e instanceof Error ? e : new Error(String(e))
				}
				if (shouldRefreshTokenAndRetryPlot(msg) && attempt < PLOT_LINK_MAX_ATTEMPTS - 1) {
					continue
				}
				throw e instanceof Error ? e : new Error(String(e))
			}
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
		if (isDoconchainProjectAlreadySentError(msg)) {
			return mintSignLink()
		}
		throw e instanceof Error ? e : new Error(String(e))
	}
}
