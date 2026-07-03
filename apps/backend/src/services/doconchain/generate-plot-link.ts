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

	if (url.searchParams.get("api") !== "true") {
		url.searchParams.set("api", "true")
	}
	if (!url.searchParams.has("user_type")) {
		url.searchParams.set("user_type", "ENTERPRISE_API")
	}
	if (!url.searchParams.has("rm")) {
		url.searchParams.set("rm", "true")
	}
	if (!url.searchParams.has("page")) {
		url.searchParams.set("page", "1")
	}
	return url.toString()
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

	const mintPlotLink = async (refreshToken = false): Promise<string> => {
		if (refreshToken) {
			dc.clearTokenCacheForEmail(ownerEmail)
		}
		const token = await dc.getAccessToken(ownerEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		const link = normalizeDoconchainPlotLink(
			await dc.getEditDraftProjectLink({
				token,
				projectUuid: args.projectUuid,
			})
		)
		assertDoconchainEditDraftPlotLink(link, ownerEmail)
		return link
	}

	try {
		return await mintPlotLink()
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		if (!isDoconchainUnauthorizedError(msg)) throw e
		return mintPlotLink(true)
	}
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

	const mintAccessLink = async (token: string): Promise<string> => {
		try {
			const link = normalizeDoconchainPlotLink(
				await dc.getEditDraftProjectLink({
					token,
					projectUuid: args.projectUuid,
				})
			)
			assertDoconchainEditDraftPlotLink(link, ownerEmail)
			return link
		} catch (editLinkError) {
			const editMsg = editLinkError instanceof Error ? editLinkError.message : String(editLinkError)
			if (!isDoconchainUnauthorizedError(editMsg)) {
				return dc.getSignLink({
					token,
					projectUuid: args.projectUuid,
					email: ownerEmail,
				})
			}
			throw editLinkError
		}
	}

	let lastError: unknown
	for (const tokenEmail of tokenCandidates) {
		try {
			dc.clearTokenCacheForEmail(tokenEmail)
			const token = await dc.getAccessToken(tokenEmail, {
				allowOrgFallback: false,
				preferGenerated: true,
			})
			return await mintAccessLink(token)
		} catch (e) {
			lastError = e
			const msg = e instanceof Error ? e.message : String(e)
			if (isDoconchainUnauthorizedError(msg)) {
				dc.clearTokenCacheForEmail(tokenEmail)
				continue
			}
			throw e instanceof Error ? e : new Error(String(e))
		}
	}

	const staticToken = env.DOCONCHAIN_API_TOKEN?.trim()
	const forceGenerated = env.DOCONCHAIN_FORCE_GENERATED_TOKEN === "true"
	if (staticToken && !forceGenerated) {
		try {
			return await mintAccessLink(staticToken)
		} catch (e) {
			lastError = e
		}
	}

	throw lastError instanceof Error ? lastError : new Error(String(lastError))
}
