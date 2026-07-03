import { visaSrcClientId, visaSrcRequest } from "./visa-src.client"

export interface VisaSrcConsumerIdentity {
	identityType: "EMAIL_ADDRESS" | "MOBILE_PHONE_NUMBER"
	identityValue: string
}

export interface VisaSrcIdentityLookupResult {
	consumerPresent?: boolean
	consumerPresent1?: boolean
	consumerStatus?: string
	lastUsedCardTimestamp?: string
	idLookupSessionId?: string
}

export async function visaSrcIdentityLookup(
	consumerIdentity: VisaSrcConsumerIdentity
): Promise<VisaSrcIdentityLookupResult> {
	return visaSrcRequest<VisaSrcIdentityLookupResult>("/src/v1/identities/lookup", {
		method: "POST",
		body: JSON.stringify({
			srcClientId: visaSrcClientId(),
			consumerIdentity,
		}),
	})
}
