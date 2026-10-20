import { Logger } from "@nestjs/common"

import { DoconchainRateLimitedError } from "./doconchain-rate-limited-error"
import { DoconchainEmailInForeignOrganizationError } from "./is-doconchain-existing-org-email-error"

const log = new Logger("DoconchainUserMessage")

// Users never see the vendor name: every message here says "the signing service".
export const DOCONCHAIN_BUSY_MESSAGE =
	"The signing service is busy right now. Please wait a minute and try again."
export const DOCONCHAIN_ACCOUNT_MESSAGE =
	"We couldn't connect your account to the signing service. Please try again in a minute. If it keeps happening, contact support."
export const DOCONCHAIN_GENERIC_MESSAGE =
	"The signing service couldn't complete this request right now. Please try again in a moment. If it keeps happening, contact support."

/** Replace the vendor name in a message that is otherwise fine to show. */
export function withoutDoconchainBrand(message: string): string {
	return message.replace(/\b(doc ?on ?chain|DOCONCHAIN)\b/gi, "the signing service")
}

/**
 * Text that only makes sense to us: env var names, DocOnChain error codes, our `DC …` log
 * prefixes, HTTP statuses, raw JSON bodies, API paths, credentials, network error codes.
 */
const TECHNICAL_DETAIL = [
	/DOCONCHAIN_[A-Z_]+/,
	/\bE_[A-Z_]{3,}\b/,
	/could not obtain doconchain token/i,
	/generate\/token/i,
	/^DC\s/,
	/\bDC (create|add|move|auto-join|token|organization|sub-org|project|vault|join)\b/i,
	/\bHTTP \d{3}\b/,
	/\b[45]\d{2} \{/,
	/\{"[a-z_]+"\s*:/i,
	/\/api\/v2\//,
	/\bBearer\b/,
	/client_(key|secret)/i,
	/non-JSON/i,
	/\b(ECONNRESET|ETIMEDOUT|ENOTFOUND|ECONNREFUSED|fetch failed|socket hang up)\b/i,
]

function isThrottle(message: string): boolean {
	return /E_TOO_MANY_REQUESTS|too many requests|\b429\b|rate limit/i.test(message)
}

function isTokenRejected(message: string): boolean {
	return (
		/could not obtain doconchain token|generate\/token/i.test(message) &&
		/\b401\b|E_UNAUTHORIZED|unauthorized|user not found/i.test(message)
	)
}

/**
 * The message a user should see for a DocOnChain failure. Throttles and token rejections get a
 * clear explanation; other technical failures get a generic one; our own validation messages
 * (PDF required, commission, roll number, …) pass through unchanged. The raw error is logged.
 */
export function doconchainUserMessage(err: unknown, context: string): string {
	if (err instanceof DoconchainRateLimitedError) return withoutDoconchainBrand(err.message)
	if (err instanceof DoconchainEmailInForeignOrganizationError) {
		return withoutDoconchainBrand(err.message)
	}

	const raw = (err instanceof Error ? err.message : String(err)).trim()
	if (isThrottle(raw)) {
		log.warn(`[${context}] DocOnChain throttled: ${raw.slice(0, 300)}`)
		return DOCONCHAIN_BUSY_MESSAGE
	}
	if (isTokenRejected(raw)) {
		log.warn(`[${context}] DocOnChain token rejected: ${raw.slice(0, 300)}`)
		return DOCONCHAIN_ACCOUNT_MESSAGE
	}
	if (!raw || TECHNICAL_DETAIL.some(pattern => pattern.test(raw))) {
		log.warn(`[${context}] DocOnChain error hidden from user: ${raw.slice(0, 300)}`)
		return DOCONCHAIN_GENERIC_MESSAGE
	}
	return withoutDoconchainBrand(raw.slice(0, 280))
}
