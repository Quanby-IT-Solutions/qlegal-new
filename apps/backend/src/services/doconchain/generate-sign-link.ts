import { doconchainOrgEmailFallback, env } from "@/config/env.config"

import { type DoconchainAdapterService } from "./doconchain-adapter.service"
import { normalizeDoconchainPlotLink } from "./generate-plot-link"

/** DocOnChain sign URLs need the same `api=true` workspace params as plot links or the browser opens the login/editor UI. */
function normalizeDoconchainSignLink(link: string): string {
	return normalizeDoconchainPlotLink(link)
}

function isDoconchainUnauthorizedError(message: string): boolean {
	return message.includes("401") || message.toLowerCase().includes("unauthorized")
}

export async function generateDoconchainSignLink(
	dc: DoconchainAdapterService,
	args: {
		projectUuid: string
		signerEmail: string
		projectOwnerEmail: string
	}
): Promise<string> {
	const ownerEmail = args.projectOwnerEmail.trim()
	const signerEmail = args.signerEmail.trim()
	const orgEmail = doconchainOrgEmailFallback()?.trim()

	const tokenCandidates = [ownerEmail, orgEmail].filter(
		(email, index, all): email is string => Boolean(email) && all.indexOf(email) === index
	)
	if (!tokenCandidates.length) {
		throw new Error("ENP or organization email is required to mint DocOnChain sign links")
	}

	let lastError: unknown
	for (const tokenEmail of tokenCandidates) {
		try {
			dc.clearTokenCacheForEmail(tokenEmail)
			const token = await dc.getAccessToken(tokenEmail, {
				allowOrgFallback: false,
				preferGenerated: true,
			})
			const link = await dc.getSignLink({
				token,
				projectUuid: args.projectUuid,
				email: signerEmail,
			})
			return normalizeDoconchainSignLink(link)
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
			const link = await dc.getSignLink({
				token: staticToken,
				projectUuid: args.projectUuid,
				email: signerEmail,
			})
			return normalizeDoconchainSignLink(link)
		} catch (e) {
			lastError = e
		}
	}

	throw lastError instanceof Error ? lastError : new Error(String(lastError))
}
