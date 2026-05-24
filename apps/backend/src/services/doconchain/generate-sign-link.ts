import { type DoconchainAdapterService } from "./doconchain-adapter.service"

export async function generateDoconchainSignLink(
	dc: DoconchainAdapterService,
	args: {
		projectUuid: string
		signerEmail: string
		projectOwnerEmail: string
	}
): Promise<string> {
	const tokenEmail = args.projectOwnerEmail.trim() || args.signerEmail.trim()
	dc.clearTokenCacheForEmail(tokenEmail)

	let token = await dc.getAccessToken(tokenEmail, { allowOrgFallback: false })
	try {
		return await dc.getSignLink({
			token,
			projectUuid: args.projectUuid,
			email: args.signerEmail,
		})
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e)
		if (!msg.includes("401") && !msg.toLowerCase().includes("unauthorized")) {
			throw e
		}
		dc.clearTokenCacheForEmail(tokenEmail)
		token = await dc.getAccessToken(tokenEmail, { allowOrgFallback: false })
		return dc.getSignLink({
			token,
			projectUuid: args.projectUuid,
			email: args.signerEmail,
		})
	}
}
