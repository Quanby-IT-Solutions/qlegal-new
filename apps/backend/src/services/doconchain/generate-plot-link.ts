import { type DoconchainAdapterService } from "./doconchain-adapter.service"

/** Plot links must open the API-integrated signer workspace (`token` + `api=true`), not the raw enterprise editor. */
export function assertDoconchainEditDraftPlotLink(link: string, projectOwnerEmail: string): void {
	const url = new URL(link)
	const owner = projectOwnerEmail.trim().toLowerCase()
	const hasSessionToken =
		url.searchParams.has("token") ||
		url.searchParams.has("api_token") ||
		url.searchParams.has("apiToken")
	const hasApiMode = url.searchParams.get("api") === "true"
	const enterpriseWithoutToken =
		url.searchParams.has("user_type") && !hasSessionToken && !hasApiMode

	if (enterpriseWithoutToken) {
		throw new Error(
			"DocOnChain returned the enterprise project editor without a session token. Recreate the signing project."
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

	const mintPlotLink = async (): Promise<string> => {
		dc.clearTokenCacheForEmail(ownerEmail)
		const token = await dc.getAccessToken(ownerEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		const link = await dc.getEditDraftProjectLink({
			token,
			projectUuid: args.projectUuid,
		})
		assertDoconchainEditDraftPlotLink(link, ownerEmail)
		return link
	}

	try {
		return await mintPlotLink()
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		const unauthorized = msg.includes("401") || msg.toLowerCase().includes("unauthorized")
		if (!unauthorized) throw e
		dc.clearTokenCacheForEmail(ownerEmail)
		return mintPlotLink()
	}
}
