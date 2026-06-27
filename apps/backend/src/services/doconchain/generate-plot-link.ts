import { doconchainOrgEmailFallback } from "@/config/env.config"

import { type DoconchainAdapterService } from "./doconchain-adapter.service"

export async function generateDoconchainPlotLink(
	dc: DoconchainAdapterService,
	args: {
		projectUuid: string
		projectOwnerEmail: string
	}
): Promise<string> {
	const ownerEmail = args.projectOwnerEmail.trim()
	const orgEmail = doconchainOrgEmailFallback()?.trim()

	const tokenCandidates = [ownerEmail, orgEmail].filter(
		(email, index, all): email is string => Boolean(email) && all.indexOf(email) === index
	)
	if (!tokenCandidates.length) {
		throw new Error("ENP or organization email is required to mint DocOnChain plot links")
	}

	const assertEditDraftPlotLink = (link: string) => {
		try {
			const url = new URL(link)
			const linkEmail = url.searchParams.get("email")?.trim().toLowerCase()
			const owner = ownerEmail.toLowerCase()
			const signerRole = url.searchParams.get("signer_role")?.trim().toLowerCase()
			if (signerRole === "viewer") {
				throw new Error(
					"DocOnChain opened the project creator as Viewer. Recreate the signing project."
				)
			}
			if (signerRole === "signer") {
				throw new Error(
					"DocOnChain returned a signer link instead of the plot editor. Recreate the signing project."
				)
			}
			if (linkEmail && linkEmail !== owner) {
				throw new Error(
					"DoconChain returned a signer link instead of the plot editor. Retry plot or recreate the signing project."
				)
			}
			if (url.searchParams.get("api") === "true" && !url.searchParams.get("user_type")) {
				throw new Error(
					"DocOnChain returned a signing session link instead of the plot editor."
				)
			}
		} catch (e) {
			if (e instanceof Error && e.message.includes("DocOnChain")) throw e
		}
	}

	let lastError: unknown
	for (let i = 0; i < tokenCandidates.length; i++) {
		const tokenEmail = tokenCandidates[i]!
		try {
			dc.clearTokenCacheForEmail(tokenEmail)
			const token = await dc.getAccessToken(tokenEmail, { allowOrgFallback: false })
			const link = await dc.getEditDraftProjectLink({
				token,
				projectUuid: args.projectUuid,
			})
			assertEditDraftPlotLink(link)
			return link
		} catch (e) {
			lastError = e
			const msg = e instanceof Error ? e.message : String(e)
			const unauthorized = msg.includes("401") || msg.toLowerCase().includes("unauthorized")
			if (unauthorized) {
				try {
					dc.clearTokenCacheForEmail(tokenEmail)
					const token = await dc.getAccessToken(tokenEmail, { allowOrgFallback: false })
					const link = await dc.getEditDraftProjectLink({
						token,
						projectUuid: args.projectUuid,
					})
					assertEditDraftPlotLink(link)
					return link
				} catch (retryErr) {
					lastError = retryErr
				}
			}
			if (i >= tokenCandidates.length - 1) {
				throw lastError instanceof Error ? lastError : new Error(String(lastError))
			}
		}
	}

	throw lastError instanceof Error ? lastError : new Error(String(lastError))
}
