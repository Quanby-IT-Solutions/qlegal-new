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

/** Query token/api_token, or path slug + ENTERPRISE_API API workspace (no query tokens). */
function plotLinkHasWorkspaceSession(url: URL): boolean {
	const isEnterpriseApiWorkspace =
		url.searchParams.get("user_type") === "ENTERPRISE_API" && url.searchParams.get("api") === "true"
	if (isEnterpriseApiWorkspace && plotLinkHasPathSession(url) && !plotLinkHasSessionToken(url)) {
		return true
	}
	return plotLinkHasSessionToken(url)
}

const PLOT_LINK_MAX_ATTEMPTS = 2

export const DOCONCHAIN_PLOT_WORKSPACE_PARAM_ERROR =
	"DocOnChain edit-draft plot link is missing ENTERPRISE_API workspace parameters (user_type=ENTERPRISE_API, api=true). Recreate the signing project."

export function isDoconchainShortPlotLink(link: string): boolean {
	try {
		return new URL(link.trim()).hostname === "link.doconchain.com"
	} catch {
		return false
	}
}

/** True when the expanded edit-draft URL matches DocOnChain's ENTERPRISE_API plot workspace. */
export function isDoconchainPlotWorkspaceUrlReady(
	link: string,
	projectOwnerEmail: string
): boolean {
	if (isDoconchainShortPlotLink(link)) return false

	try {
		const url = new URL(link.trim())
		if (plotLinkHasSessionToken(url)) return false
		if (url.searchParams.get("api") !== "true") return false
		if (url.searchParams.get("user_type") !== "ENTERPRISE_API") return false
		if (!plotLinkHasPathSession(url)) return false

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
		msg.includes("signer-shell") ||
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
	"DocOnChain project is not API-integrated (edit-draft link missing user_type=ENTERPRISE_API). Recreate the signing project."

/**
 * Expand a short `link.doconchain.com/…` edit-draft URL, then validate the long URL
 * DocOnChain returns for POST …/projects/:uuid/link?user_type=ENTERPRISE_API.
 */
export function finalizeDoconchainPlotLinkForClient(
	link: string,
	projectOwnerEmail: string
): string {
	assertDoconchainEditDraftPlotLink(link, projectOwnerEmail)
	return link.trim()
}

/**
 * POST edit-draft returns a one-time `link.doconchain.com/…` URL. The browser must follow
 * that redirect (do not expand server-side — the GET burns the token and often lands on the
 * wrong shell without ENTERPRISE_API query params).
 */
export async function materializeDoconchainPlotLinkForClient(
	dc: DoconchainAdapterService,
	link: string,
	projectOwnerEmail: string
): Promise<string> {
	void dc
	const raw = link.trim()
	if (!raw) {
		throw new Error("DocOnChain plot link is empty")
	}
	if (!/^https?:\/\//i.test(raw)) {
		throw new Error(`DocOnChain plot link is not a URL: ${raw.slice(0, 120)}`)
	}
	if (isDoconchainShortPlotLink(raw)) {
		return raw
	}
	return finalizeDoconchainPlotLinkForClient(raw, projectOwnerEmail)
}

/**
 * Validate the long URL from POST …/projects/:uuid/link?user_type=ENTERPRISE_API
 * (after expanding any short link). Expected shape:
 * `…/slug?page=1&user_type=ENTERPRISE_API&email=…&signer_role=Signer&api=true`
 */
export function assertDoconchainEditDraftPlotLink(link: string, projectOwnerEmail: string): void {
	if (isDoconchainShortPlotLink(link)) {
		throw new Error(
			"DocOnChain short plot links must be expanded before open. Retry plot signature fields."
		)
	}

	const url = new URL(link.trim())
	const owner = projectOwnerEmail.trim().toLowerCase()

	if (plotLinkHasSessionToken(url)) {
		throw new Error(
			"DocOnChain returned a signer-shell plot link (query tokens). Recreate the signing project."
		)
	}

	if (url.searchParams.get("user_type") !== "ENTERPRISE_API") {
		throw new Error(DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR)
	}

	if (url.searchParams.get("api") !== "true") {
		throw new Error(
			"DocOnChain edit-draft plot link is missing api=true. Recreate the signing project."
		)
	}

	if (!plotLinkHasPathSession(url)) {
		throw new Error(
			"DocOnChain edit-draft plot link is missing the path session. Recreate the signing project."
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
	 * POST edit-draft with user_type=ENTERPRISE_API, expand short links, validate the long URL.
	 * Short links are returned opaque (browser expands them). Before handing any link out,
	 * confirm `is_api_integration` so we recreate instead of opening the guest/platform shell.
	 */
	const mintPlotLink = async (): Promise<string> => {
		const token = await dc.getAccessToken(ownerEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		const apiIntegrated = await dc.readProjectApiIntegrationFlag({
			token,
			projectUuid: args.projectUuid,
		})
		if (apiIntegrated === false) {
			throw new Error(DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR)
		}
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
				await dc.clearTokenCacheForEmail(ownerEmail)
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
					const apiIntegrated = await dc.readProjectApiIntegrationFlag({
						token,
						projectUuid: args.projectUuid,
					})
					if (apiIntegrated === false) {
						throw new Error(DOCONCHAIN_NON_API_INTEGRATED_PLOT_PROJECT_ERROR)
					}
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
						await dc.clearTokenCacheForEmail(tokenEmail)
						continue
					}
					if (isDoconchainUnauthorizedError(msg)) {
						await dc.clearTokenCacheForEmail(tokenEmail)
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
