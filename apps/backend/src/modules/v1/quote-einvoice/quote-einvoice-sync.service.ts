import { Injectable, Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { AppointmentsService } from "@/modules/v1/appointments/appointments.service"
import { CtcPaymentService } from "@/modules/v1/signed/ctc-payment.service"
import { WalletService } from "@/modules/v1/wallet/wallet.service"

import { esnappedIntentMetadata, QuoteEinvoiceService } from "./quote-einvoice.service"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

/** Stop auto-retrying invoice creation after this many attempts (admins retry manually). */
export const ESNAPPED_MAX_ISSUE_ATTEMPTS = 20

export type EsnappedConfirmOutcome = "confirmed" | "refunded" | "ignored"

/**
 * Payment side of e-Snapped quote e-invoices: status polling with each intent's issuing ENP
 * account, and refunds for superseded invoices paid anyway.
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

	/** Idempotent success path for the status poll (and admin retries). */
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
