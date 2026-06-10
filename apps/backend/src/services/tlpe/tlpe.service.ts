import { Injectable } from "@nestjs/common"

import { createTlpeCheckout } from "./tlpe-checkout"
import { createEasyPaymentLink, type CreateEasyPaymentLinkInput } from "./tlpe-easy-payment-link"
import { listTlpePaymentBrands } from "./tlpe-payment-brands"
import { parseTlpeNotifyBody, type ParsedTlpeNotify } from "./tlpe-notify"
import { syncTlpePayment, type TlpeSyncResult } from "./tlpe-sync"
import {
	tlpeAuthorizationHeader,
	tlpeConfigured,
	tlpeDevTestSimulateEnabled,
	tlpePaymentLinkConfigured,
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

	/**
	 * Create a hosted payment URL. Uses Easy Payment Link when TLPE_PAYMENT_LINK_URL is set,
	 * otherwise Checkout (POST /checkout) per [TLPE docs](https://developers.tlpe.io/).
	 */
	async listPaymentBrands() {
		return listTlpePaymentBrands()
	}

	async createEasyPaymentLink(input: CreateEasyPaymentLinkInput) {
		if (tlpePaymentLinkConfigured()) {
			return createEasyPaymentLink(input)
		}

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

	parseNotifyBody(rawBody: string): ParsedTlpeNotify | null {
		const authorization = tlpeConfigured() ? tlpeAuthorizationHeader() : undefined
		return parseTlpeNotifyBody(rawBody, tlpeSecret(), authorization)
	}
}
