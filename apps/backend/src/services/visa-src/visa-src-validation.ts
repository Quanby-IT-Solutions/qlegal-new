import { visaSrcClientId, visaSrcRequest } from "./visa-src.client"
import type { VisaSrcConsumerIdentity } from "./visa-src-identity"

export interface VisaSrcInitiateValidationInput {
	consumerIdentity: VisaSrcConsumerIdentity
	idLookupSessionId?: string
}

export interface VisaSrcInitiateValidationResult {
	idValidationSessionId?: string
	maskedValidationChannel?: {
		validationChannelId?: string
		identityType?: string
		maskedValidationChannel?: string
	}
}

export interface VisaSrcCompleteValidationInput {
	idValidationSessionId: string
	validationData: string
}

export interface VisaSrcCompleteValidationResult {
	idToken?: string
	maskedCard?: {
		srcDigitalCardId?: string
		panLastFour?: string
	}
}

export async function visaSrcInitiateIdentityValidation(
	input: VisaSrcInitiateValidationInput
): Promise<VisaSrcInitiateValidationResult> {
	return visaSrcRequest<VisaSrcInitiateValidationResult>("/src/v1/identities/validation/initiate", {
		method: "POST",
		body: JSON.stringify({
			srcClientId: visaSrcClientId(),
			consumerIdentity: input.consumerIdentity,
			...(input.idLookupSessionId ? { idLookupSessionId: input.idLookupSessionId } : {}),
		}),
	})
}

export async function visaSrcCompleteIdentityValidation(
	input: VisaSrcCompleteValidationInput
): Promise<VisaSrcCompleteValidationResult> {
	return visaSrcRequest<VisaSrcCompleteValidationResult>("/src/v1/identities/validation/complete", {
		method: "POST",
		body: JSON.stringify({
			srcClientId: visaSrcClientId(),
			idValidationSessionId: input.idValidationSessionId,
			validationData: input.validationData,
		}),
	})
}
