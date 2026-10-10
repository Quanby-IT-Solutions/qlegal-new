import type { QlegalSessionContext } from "../common/session/qlegal-session.types"
import type { IntegrationApiKeyContext } from "../modules/v1/external-api/integration-api-key.guard"
import type { PartnerDelegationContext } from "../modules/v1/partner/partner-delegation.middleware"

declare global {
	namespace Express {
		interface Request {
			qlegalSessionContext?: QlegalSessionContext | null
			qlegalSessionPlatformMismatch?: {
				userId: string
				userPlatformId: string | null
				requestPlatformId: string
			}
			/** Populated by express.json verify — required for webhook HMAC over exact request bytes */
			rawBody?: Buffer
			/** Set by IntegrationApiKeyGuard for `/external/*` machine clients */
			integrationApiKey?: IntegrationApiKeyContext | null
			/** Set by the partner delegation middleware when a partner acts for a linked user */
			partnerDelegation?: PartnerDelegationContext | null
		}
	}
}

export {}
