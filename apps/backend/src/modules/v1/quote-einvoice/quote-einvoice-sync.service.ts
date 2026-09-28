import { Injectable, Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import type { BillerooVoucherRedeemWebhook } from "@repo/contracts"
import { paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { AppointmentsService } from "@/modules/v1/appointments/appointments.service"
import { CtcPaymentService } from "@/modules/v1/signed/ctc-payment.service"
import { WalletService } from "@/modules/v1/wallet/wallet.service"

import { esnappedIntentMetadata, QuoteEinvoiceService } from "./quote-einvoice.service"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

export const BILLEROO_REDEEM_OK_STATUS = "OK.00.00"
/** Stop auto-retrying invoice creation after this many attempts (admins retry manually). */
export const ESNAPPED_MAX_ISSUE_ATTEMPTS = 20

export type EsnappedConfirmOutcome = "confirmed" | "refunded" | "ignored"

export type RedeemWebhookOutcome =
	| { matched: false; reason: "status" | "unmatched" }
	| {
			matched: true
			intentId: string
			outcome: EsnappedConfirmOutcome | "company_mismatch" | "amount_mismatch"
	  }

/**
 * Payment side of e-Snapped quote e-invoices: Billeroo redeem webhook (primary), e-Snapped
 * status polling (backup), and refunds for superseded invoices paid anyway.
 */
@Injectable()
export class QuoteEinvoiceSyncService {
	private readonly log = new Logger(QuoteEinvoiceSyncService.name)

	constructor(
		private readonly quoteEinvoice: QuoteEinvoiceService,
		private readonly appointments: AppointmentsService,
		private readonly ctcPayments: CtcPaymentService,
		private readonly wallet: WalletService
	) {}

	/**
	 * PROVISIONAL (AltPayNet question 2): matches `transactionReference` / `voucherReference`
	 * against our merchantReference, the e-Snapped referenceNo, or invoice id. Unmatched and
	 * mismatched notifications are logged and acknowledged so Billeroo does not retry forever.
	 */
	async handleRedeemWebhook(payload: BillerooVoucherRedeemWebhook): Promise<RedeemWebhookOutcome> {
		if (payload.statusCode.trim().toUpperCase() !== BILLEROO_REDEEM_OK_STATUS) {
			this.log.warn(
				`Billeroo redeem webhook not OK: trx=${payload.transactionReference} status=${payload.statusCode} ${payload.statusDescription}`
			)
			return { matched: false, reason: "status" }
		}

		const intent = await this.quoteEinvoice.findIntentByReference(
			[payload.transactionReference, payload.voucherReference ?? ""].filter(Boolean)
		)
		if (!intent) {
			this.log.log(
				`Billeroo redeem webhook has no e-Snapped quote match: trx=${payload.transactionReference} voucher=${payload.voucherReference ?? "n/a"}`
			)
			return { matched: false, reason: "unmatched" }
		}

		const meta = esnappedIntentMetadata(intent)
		const expectedCode = meta.billerooCompanyCode?.trim().toUpperCase()
		if (expectedCode && expectedCode !== payload.companyCode.trim().toUpperCase()) {
			this.log.warn(
				`Billeroo redeem webhook company mismatch intent=${intent.id} expected=${expectedCode} got=${payload.companyCode}`
			)
			return { matched: true, intentId: intent.id, outcome: "company_mismatch" }
		}
		if (
			typeof payload.voucherAmount === "number" &&
			Math.round(payload.voucherAmount) !== Math.floor(intent.amount)
		) {
			this.log.warn(
				`Billeroo redeem webhook amount mismatch intent=${intent.id} expected=${intent.amount} got=${payload.voucherAmount}`
			)
			return { matched: true, intentId: intent.id, outcome: "amount_mismatch" }
		}

		await this.quoteEinvoice.recordBillerooReferences(intent.id, {
			transactionReference: payload.transactionReference,
			voucherReference: payload.voucherReference,
		})
		const outcome = await this.confirmPaidIntent(intent.id, "billeroo_redeem")
		return { matched: true, intentId: intent.id, outcome }
	}

	/** Idempotent success path shared by the webhook and the status poll. */
	async confirmPaidIntent(intentId: string, source: string): Promise<EsnappedConfirmOutcome> {
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, intentId))
			.limit(1)
		if (!intent || intent.provider !== "esnapped") return "ignored"
		const meta = esnappedIntentMetadata(intent)

		if (intent.status === "cancelled" && meta.supersededAt) {
			if (meta.supersededPaidHandledAt) return "ignored"
			const { creditedPhp } = await this.wallet.creditFromSupersededEsnappedInvoice({
				intent,
				reason: `Paid superseded e-invoice ${meta.esnappedReferenceNo ?? intent.id} (${meta.supersededReason ?? "quote changed"})`,
			})
			await this.quoteEinvoice.markSupersededPaidHandled(intent.id)
			this.log.warn(
				`Superseded e-Snapped invoice was paid: intent=${intent.id} ref=${meta.esnappedReferenceNo ?? "?"} credited=₱${creditedPhp} source=${source}`
			)
			return "refunded"
		}

		if (
			intent.status !== "pending" &&
			intent.status !== "processing" &&
			intent.status !== "succeeded"
		) {
			return "ignored"
		}

		const confirmed =
			intent.purpose === "ctc_request"
				? await this.ctcPayments.confirmEsnappedPayment(intent.id)
				: await this.appointments.confirmEsnappedMeetingPayment(intent.id)
		if (!confirmed) return "ignored"
		if (intent.status !== "succeeded") {
			this.log.log(`e-Snapped quote payment confirmed intent=${intent.id} source=${source}`)
		}
		return "confirmed"
	}

	/** Cron body: retry unsent invoices, poll sent ones, catch paid superseded invoices. */
	async syncOpenIntents(): Promise<{ issued: number; confirmed: number; refunded: number }> {
		const result = { issued: 0, confirmed: 0, refunded: 0 }
		if (!this.quoteEinvoice.isEnabled()) return result

		const intents = await this.quoteEinvoice.listIntentsForSync()
		for (const intent of intents) {
			try {
				await this.syncIntent(intent, result)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`e-Snapped sync failed intent=${intent.id}: ${msg}`)
			}
		}
		return result
	}

	private async syncIntent(
		intent: PaymentIntentRow,
		result: { issued: number; confirmed: number; refunded: number }
	): Promise<void> {
		const meta = esnappedIntentMetadata(intent)
		const open = intent.status === "pending" || intent.status === "processing"

		if (open && !meta.sentAt) {
			if ((meta.issueAttempts ?? 0) >= ESNAPPED_MAX_ISSUE_ATTEMPTS) return
			const updated = await this.quoteEinvoice.attemptIssue(intent.id)
			if (updated && esnappedIntentMetadata(updated).sentAt) result.issued += 1
			return
		}

		const polled = await this.quoteEinvoice.pollIntent(intent, { force: true })
		if (!polled?.paid) return
		const outcome = await this.confirmPaidIntent(intent.id, "esnapped_poll")
		if (outcome === "confirmed") result.confirmed += 1
		if (outcome === "refunded") result.refunded += 1
	}
}
