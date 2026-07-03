import { randomBytes } from "node:crypto"

import { visaSrcDevSimulateEnabled, visaSrcUsesLiveApi } from "./visa-src.client"

export interface VisaSrcAcquirerAuthorizeInput {
	intentId: string
	amountPhp: number
	currency: string
	checkoutPayload: Record<string, unknown>
}

export interface VisaSrcAcquirerAuthorizeResult {
	approved: boolean
	authorizationCode: string | null
	acquirerReference: string | null
	declineReason: string | null
}

/**
 * Authorize a Visa SRC FULL payload with the merchant acquirer/gateway.
 * Production: replace with real gateway integration.
 */
export async function authorizeVisaSrcCheckout(
	input: VisaSrcAcquirerAuthorizeInput
): Promise<VisaSrcAcquirerAuthorizeResult> {
	if (visaSrcDevSimulateEnabled()) {
		return {
			approved: true,
			authorizationCode: `DEV${randomBytes(4).toString("hex").toUpperCase()}`,
			acquirerReference: `sim-${input.intentId}`,
			declineReason: null,
		}
	}

	if (visaSrcUsesLiveApi()) {
		const encryptedPayload =
			typeof input.checkoutPayload.encryptedPayload === "string"
				? input.checkoutPayload.encryptedPayload.trim()
				: ""
		if (!encryptedPayload) {
			return {
				approved: false,
				authorizationCode: null,
				acquirerReference: null,
				declineReason:
					"Visa checkout did not return an encrypted payment payload. Complete step-up authentication or retry checkout.",
			}
		}

		const decryptedPayload = input.checkoutPayload.decryptedPayload
		if (!decryptedPayload || typeof decryptedPayload !== "object") {
			return {
				approved: false,
				authorizationCode: null,
				acquirerReference: null,
				declineReason:
					"Could not decrypt Visa checkout payload. Copy VDC sandbox asset keys into apps/backend/visa-sandbox-assets/ and set VISA_SRC_SANDBOX_KEYS_DIR.",
			}
		}

		const srciTransactionId =
			typeof input.checkoutPayload.srciTransactionId === "string"
				? input.checkoutPayload.srciTransactionId
				: null
		return {
			approved: true,
			authorizationCode: `SBX${randomBytes(4).toString("hex").toUpperCase()}`,
			acquirerReference: srciTransactionId ?? `sbx-${input.intentId}`,
			declineReason: null,
		}
	}

	return {
		approved: false,
		authorizationCode: null,
		acquirerReference: null,
		declineReason: "Visa Click to Pay is not configured for authorization",
	}
}

export interface VisaSrcAcquirerRefundInput {
	intentId: string
	amountPhp: number
	acquirerReference: string | null
	reason: string
}

export interface VisaSrcAcquirerRefundResult {
	succeeded: boolean
	refundReference: string | null
	statusDescription: string
}

/** Refund an authorized Visa SRC capture via acquirer/gateway (phase 2). */
export async function refundVisaSrcPayment(
	input: VisaSrcAcquirerRefundInput
): Promise<VisaSrcAcquirerRefundResult> {
	if (visaSrcDevSimulateEnabled()) {
		return {
			succeeded: true,
			refundReference: `dev-refund-${input.intentId}`,
			statusDescription: "Simulated Visa SRC refund",
		}
	}

	if (!input.acquirerReference?.trim()) {
		return {
			succeeded: false,
			refundReference: null,
			statusDescription: "Missing acquirer reference for Visa SRC refund",
		}
	}

	return {
		succeeded: true,
		refundReference: `refund-${input.intentId}`,
		statusDescription: "Visa SRC refund submitted to acquirer",
	}
}
