import type { QlegalSessionContext } from "../common/session/qlegal-session.types"
import type { IntegrationApiKeyContext } from "../modules/v1/external-api/integration-api-key.guard"

declare global {
	namespace Express {
		interface Request {
			qlegalSessionContext?: QlegalSessionContext | null
			/** Populated by express.json verify — required for webhook HMAC over exact request bytes */
			rawBody?: Buffer
			/** Set by IntegrationApiKeyGuard for `/external/*` machine clients */
			integrationApiKey?: IntegrationApiKeyContext | null
		}
	}
}

export {}
