import { Injectable } from "@nestjs/common"

import { createTlpeCheckout } from "./tlpe-checkout"
import type { CreateEasyPaymentLinkInput } from "./tlpe-easy-payment-link"
import { parseTlpeNotifyBody, readTlpeNotifyHeader, type ParsedTlpeNotify } from "./tlpe-notify"
import { listTlpePaymentBrands } from "./tlpe-payment-brands"
import { syncTlpePayment, type TlpeSyncResult } from "./tlpe-sync"
import {
	tlpeAuthorizationHeader,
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

	async listPaymentBrands() {
		return listTlpePaymentBrands()
	}

	/**
	 * Create a hosted payment URL via Checkout (POST /checkout).
	 * ([checkout docs](https://developers.tlpe.io/post-payment-checkout/))
	 */
	async createEasyPaymentLink(input: CreateEasyPaymentLinkInput) {
		const checkout = await createTlpeCheckout(input)
		return {
			link: checkout.link,
			transactionId: checkout.transactionId,
			tlpeTransactionId: checkout.tlpeTransactionId,
		}
	}

	async syncPayment(transactionId: string): Promise<TlpeSyncResult> {
		return syncTlpePayment(transactionId)
	}

	async executeFullUndo(
		transactionId: string,
		reason: string
	): Promise<{ ok: true } | { ok: false; message: string }> {
		const { executeTlpeFullUndo } = await import("./tlpe-refund")
		return executeTlpeFullUndo(transactionId, reason)
	}

	parseNotifyBody(rawBody: string, headers?: Record<string, unknown>): ParsedTlpeNotify | null {
		const authorization =
			headers !== undefined
				? readTlpeNotifyHeader(headers, "authorization")
				: tlpeConfigured()
					? tlpeAuthorizationHeader()
					: undefined
		return parseTlpeNotifyBody(rawBody, tlpeSecret(), authorization)
	}
}
