import { doconchainOrgEmailFallback, env } from "@/config/env.config"

import { type DoconchainAdapterService } from "./doconchain-adapter.service"

/**
 * Guest signing URLs need `api=true` so DocOnChain opens the signer workspace
 * instead of the login/editor shell.
 *
 * Do **not** apply plot-link params (`user_type=ENTERPRISE_API`, `rm=true`).
 * Those put principals into the ENP enterprise workspace and can trigger
 * DocOnChain "platform updates / LOGIN" modals during live signing.
 *
 * Also do not strip or rewrite other query params — mutating sign links can
 * leave added signers stuck on "SIGNING IN PROGRESS…".
 */
export function normalizeDoconchainSignLink(link: string): string {
	const url = new URL(link.trim())
	if (!url.searchParams.has("page")) {
		url.searchParams.set("page", "1")
	}
	url.searchParams.set("api", "true")
	url.searchParams.delete("user_type")
	url.searchParams.delete("rm")
	return url.toString()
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
		clientKey?: string
		clientSecret?: string
	}
): Promise<string> {
	const ownerEmail = args.projectOwnerEmail.trim()
	const signerEmail = args.signerEmail.trim()
	const orgEmail = doconchainOrgEmailFallback()?.trim()
	const apiCreds =
		args.clientKey?.trim() && args.clientSecret?.trim()
			? { clientKey: args.clientKey.trim(), clientSecret: args.clientSecret.trim() }
			: null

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
				...(apiCreds ?? {}),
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
