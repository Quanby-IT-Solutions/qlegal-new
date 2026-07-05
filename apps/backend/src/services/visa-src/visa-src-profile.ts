import { buildVisaSrcDpaTransactionOptions } from "./visa-src-dpa-options"
import { visaSrcClientId, visaSrcDpaId, visaSrcRequest } from "./visa-src.client"

export interface VisaSrcPrepareProfileInput {
	srcCorrelationId: string
	transactionAmountPhp: number
	currencyCode?: string
	consumerEmail?: string
	idToken?: string
}

export interface VisaSrcMaskedCard {
	srcDigitalCardId?: string
	panLastFour?: string
	presentationName?: string
	digitalCardData?: {
		presentationName?: string
	}
}

export interface VisaSrcPrepareProfileResult {
	srcCorrelationId?: string
	profiles?: Array<{
		maskedCards?: VisaSrcMaskedCard[]
		maskedConsumer?: Record<string, unknown>
	}>
}

export async function visaSrcPrepareProfile(
	input: VisaSrcPrepareProfileInput
): Promise<VisaSrcPrepareProfileResult> {
	const currencyCode = input.currencyCode ?? "PHP"
	const consumerIdentities = input.consumerEmail
		? [
				{
					identityProvider: "SRC",
					identityType: "EMAIL_ADDRESS",
					identityValue: input.consumerEmail,
				},
			]
		: undefined

	return visaSrcRequest<VisaSrcPrepareProfileResult>("/src/v1/profiles/prepare", {
		method: "POST",
		body: JSON.stringify({
			srcClientId: visaSrcClientId(),
			srcDpaId: visaSrcDpaId(),
			srcCorrelationId: input.srcCorrelationId,
			...(input.idToken ? { idTokens: [input.idToken] } : {}),
			...(consumerIdentities ? { consumerIdentities } : {}),
			dpaTransactionOptions: buildVisaSrcDpaTransactionOptions({
				amountPhp: input.transactionAmountPhp,
				currencyCode,
			}),
		}),
	})
}
