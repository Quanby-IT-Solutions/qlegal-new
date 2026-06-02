import { Injectable } from "@nestjs/common"

import { createEasyPaymentLink, type CreateEasyPaymentLinkInput } from "./tlpe-easy-payment-link"
import { parseTlpeNotifyBody, type ParsedTlpeNotify } from "./tlpe-notify"
import { syncTlpePayment, type TlpeSyncResult } from "./tlpe-sync"
import {
	tlpeConfigured,
	tlpeDevTestSimulateEnabled,
	tlpeSecret,
	tlpeTestMode,
} from "./tlpe.client"

@Injectable()
export class TlpeService {
	isConfigured(): boolean {
		return tlpeConfigured()
	}

	isTestMode(): boolean {
		return tlpeTestMode()
	}

	isDevSimulateEnabled(): boolean {
		return tlpeDevTestSimulateEnabled()
	}

	async createEasyPaymentLink(input: CreateEasyPaymentLinkInput) {
		return createEasyPaymentLink(input)
	}

	async syncPayment(transactionId: string): Promise<TlpeSyncResult> {
		return syncTlpePayment(transactionId)
	}

	parseNotifyBody(rawBody: string): ParsedTlpeNotify | null {
		return parseTlpeNotifyBody(rawBody, tlpeSecret())
	}
}
