import { Injectable } from "@nestjs/common"

import {
	createCardRegistrationPage,
	deleteCardRegistration,
	type CreateCardRegistrationPageInput,
} from "./tlpe-card-registration"
import { createTlpeCheckout } from "./tlpe-checkout"
import type { CreateEasyPaymentLinkInput } from "./tlpe-easy-payment-link"
import { parseTlpeNotifyBody, readTlpeNotifyHeader, type ParsedTlpeNotify } from "./tlpe-notify"
import { listTlpePaymentBrands } from "./tlpe-payment-brands"
import { refundTlpePayment, reverseTlpePayment, type TlpeUndoPaymentInput } from "./tlpe-refund"
import {
	buildNearTermOneShotSchedule,
	cancelSchedulePayment,
	createSchedulePayment,
	type CreateSchedulePaymentInput,
} from "./tlpe-schedule-payment"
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

	/** Hosted Card Registration Page — POST /card-registration/page */
	async createCardRegistrationPage(input: CreateCardRegistrationPageInput) {
		return createCardRegistrationPage(input)
	}

	/** Delete Card Registration — DELETE /card-registration */
	async deleteCardRegistration(reference: string) {
		return deleteCardRegistration(reference)
	}

	/**
	 * One-off charge via Schedule Payment (POST /schedule) using a card registration reference.
	 * Defaults to a near-term one-shot CRON schedule when `schedule` is omitted.
	 */
	async createSchedulePayment(
		input: Omit<CreateSchedulePaymentInput, "schedule"> & {
			schedule?: CreateSchedulePaymentInput["schedule"]
		}
	) {
		return createSchedulePayment({
			...input,
			schedule: input.schedule ?? buildNearTermOneShotSchedule(),
		})
	}

	/** Cancel Schedule — DELETE /schedule (call after first successful debit). */
	async cancelSchedulePayment(scheduleReference: string) {
		return cancelSchedulePayment(scheduleReference)
	}

	async syncPayment(transactionId: string): Promise<TlpeSyncResult> {
		return syncTlpePayment(transactionId)
	}

	async reversePayment(input: TlpeUndoPaymentInput) {
		return reverseTlpePayment(input)
	}

	async refundPayment(input: TlpeUndoPaymentInput) {
		return refundTlpePayment(input)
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
