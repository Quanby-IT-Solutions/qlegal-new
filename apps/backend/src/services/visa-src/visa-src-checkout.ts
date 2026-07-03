import { visaSrcClientId, visaSrcDpaId, visaSrcRequest } from "./visa-src.client"
import { buildVisaSrcDpaTransactionOptions } from "./visa-src-dpa-options"

export interface VisaSrcCheckoutInput {
	srcCorrelationId: string
	srcDigitalCardId?: string
	encryptedCard?: string
	amountPhp: number
	currencyCode?: string
	assuranceData?: Record<string, unknown>
}

export interface VisaSrcUriData {
	uri?: string
	uriType?: string
}

export interface VisaSrcCheckoutResult {
	srcCorrelationId?: string
	srciTransactionId?: string
	encryptedPayload?: string
	assuranceData?: Record<string, unknown>
	maskedCard?: {
		srcDigitalCardId?: string
		panLastFour?: string
		panBin?: string
		digitalCardData?: {
			presentationName?: string
			status?: string
			pendingEvents?: string[]
			authenticationMethods?: Array<{
				authenticationMethodType?: string
				uriData?: VisaSrcUriData
			}>
		}
	}
	checkoutResponseStatus?: string
}

export interface VisaSrcGetPayloadInput {
	srcCorrelationId: string
	srciTransactionId?: string
	payloadTypeIndicator?: string
}

export interface VisaSrcGetPayloadResult {
	encryptedPayload?: string
	payloadResponse?: VisaSrcCheckoutResult
	assuranceData?: Record<string, unknown>
}

export async function visaSrcCheckout(input: VisaSrcCheckoutInput): Promise<VisaSrcCheckoutResult> {
	if (!input.srcDigitalCardId?.trim() && !input.encryptedCard?.trim()) {
		throw new Error("Visa checkout requires srcDigitalCardId or encryptedCard")
	}

	const body: Record<string, unknown> = {
		srcClientId: visaSrcClientId(),
		srcDpaId: visaSrcDpaId(),
		srcCorrelationId: input.srcCorrelationId,
		payloadTypeIndicatorCheckout: "FULL",
		payloadTypeIndicatorPayload: "FULL",
		dpaTransactionOptions: buildVisaSrcDpaTransactionOptions({
			amountPhp: input.amountPhp,
			currencyCode: input.currencyCode,
		}),
	}
	if (input.srcDigitalCardId?.trim()) {
		body.srcDigitalCardId = input.srcDigitalCardId.trim()
	}
	if (input.encryptedCard?.trim()) {
		body.encryptedCard = input.encryptedCard.trim()
	}
	if (input.assuranceData) {
		body.assuranceData = input.assuranceData
	}

	const result = await visaSrcRequest<VisaSrcCheckoutResult & { encryptedPayload?: string }>(
		"/src/v1/transaction/credentials",
		{
			method: "POST",
			body: JSON.stringify(body),
		}
	)

	return {
		...result,
		encryptedPayload: result.encryptedPayload,
	}
}

/** Retrieve FULL payment payload after checkout when not returned inline. */
export async function visaSrcGetCheckoutPayload(
	input: VisaSrcGetPayloadInput
): Promise<VisaSrcGetPayloadResult> {
	const query = new URLSearchParams({
		srcClientId: visaSrcClientId(),
		srcCorrelationId: input.srcCorrelationId,
		payloadTypeIndicator: input.payloadTypeIndicator ?? "FULL",
	})
	if (input.srciTransactionId?.trim()) {
		query.set("srciTransactionId", input.srciTransactionId.trim())
	}

	return visaSrcRequest<VisaSrcGetPayloadResult>(
		`/src/v1/transaction/credentials?${query.toString()}`,
		{ method: "GET" }
	)
}

export function extractVisaSrcStepUpAuth(
	checkout: VisaSrcCheckoutResult
): { uri: string; uriType?: string } | null {
	const methods = checkout.maskedCard?.digitalCardData?.authenticationMethods ?? []
	for (const method of methods) {
		const uri = method.uriData?.uri?.trim()
		if (uri) {
			return { uri, uriType: method.uriData?.uriType }
		}
	}
	return null
}
