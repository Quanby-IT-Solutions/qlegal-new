import { randomUUID } from "node:crypto"

import {
	visaSrcEncryptCardDetails,
	visaSrcEncryptConsumerDetails,
	type VisaSrcCardDetails,
	type VisaSrcConsumerDetails,
} from "./visa-src-card-crypto"
import { visaSrcClientId, visaSrcDpaId, visaSrcRequest } from "./visa-src.client"

export interface VisaSrcEnrollCardInput {
	srcCorrelationId: string
	srciTransactionId?: string
	card: VisaSrcCardDetails
	consumer: VisaSrcConsumerDetails
	acceptedTerms: boolean
}

export interface VisaSrcEnrollCardResult {
	srcCorrelationId?: string
	srcDigitalCardId?: string
	srciTransactionId?: string
	panLastFour?: string
	presentationName?: string
	pendingEvents?: string[]
	maskedCard?: {
		srcDigitalCardId?: string
		panLastFour?: string
		panBin?: string
		digitalCardData?: {
			presentationName?: string
			status?: string
			pendingEvents?: string[]
		}
	}
}

const VISA_TERMS_URI = "https://usa.visa.com/legal/checkout/terms-of-service.html"
const VISA_PRIVACY_URI = "https://usa.visa.com/legal/privacy-policy.html"

export async function visaSrcEnrollCard(
	input: VisaSrcEnrollCardInput
): Promise<VisaSrcEnrollCardResult> {
	if (!input.acceptedTerms) {
		throw new Error("Visa Click to Pay terms must be accepted before enrolling a card")
	}

	const encryptedCard = visaSrcEncryptCardDetails(input.card)
	const encryptedConsumer = visaSrcEncryptConsumerDetails(input.consumer)

	const body: Record<string, unknown> = {
		srcClientId: visaSrcClientId(),
		srcDpaId: visaSrcDpaId(),
		srcCorrelationId: input.srcCorrelationId,
		srciTransactionId: input.srciTransactionId ?? randomUUID(),
		encryptedCard,
		encryptedConsumer,
		complianceSettings: {
			communications: {
				allowEmail: true,
				communicationsOptIn: true,
			},
			complianceResources: [
				{
					complianceType: "TERMSANDCONDITIONS",
					uri: VISA_TERMS_URI,
					version: "1.0",
					datePublished: "2020-01-01T00:00:00Z",
				},
				{
					complianceType: "PRIVACY_POLICY",
					uri: VISA_PRIVACY_URI,
					version: "1.0",
					datePublished: "2020-01-01T00:00:00Z",
				},
			],
		},
	}

	return visaSrcRequest<VisaSrcEnrollCardResult>("/src/v1/cards", {
		method: "POST",
		body: JSON.stringify(body),
	})
}
