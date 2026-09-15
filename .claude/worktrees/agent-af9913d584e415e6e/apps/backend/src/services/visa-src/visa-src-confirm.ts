import { visaSrcClientId, visaSrcDpaId, visaSrcRequest } from "./visa-src.client"

export type VisaSrcConfirmationEventType = "AUTHORIZATION" | "CAPTURE"

export interface VisaSrcConfirmTransactionInput {
	srcCorrelationId: string
	authorizationOutcome: "APPROVED" | "DECLINED"
	authorizationCode?: string
	eventType?: VisaSrcConfirmationEventType
	srciTransactionId?: string
	assuranceData?: Record<string, unknown>
}

export interface VisaSrcConfirmTransactionResult {
	confirmationId?: string
	srcCorrelationId?: string
}

export async function visaSrcConfirmTransaction(
	input: VisaSrcConfirmTransactionInput
): Promise<VisaSrcConfirmTransactionResult> {
	return visaSrcRequest<VisaSrcConfirmTransactionResult>("/src/v1/confirmations", {
		method: "POST",
		body: JSON.stringify({
			srcClientId: visaSrcClientId(),
			srcDpaId: visaSrcDpaId(),
			srcCorrelationId: input.srcCorrelationId,
			eventType: input.eventType ?? "AUTHORIZATION",
			authorizationOutcome: input.authorizationOutcome,
			...(input.authorizationCode ? { authorizationCode: input.authorizationCode } : {}),
			...(input.srciTransactionId ? { srciTransactionId: input.srciTransactionId } : {}),
			...(input.assuranceData ? { assuranceData: input.assuranceData } : {}),
		}),
	})
}
