import {
	forwardRef,
	Inject,
	Injectable,
	Logger,
	OnModuleInit,
	UnauthorizedException,
} from "@nestjs/common"
import { timingSafeEqual } from "node:crypto"

import type { BillerooVoucherGenerateWebhook, BillerooVoucherRedeemWebhook } from "@repo/contracts"

import { env } from "@/config/env.config"
import { QuoteEinvoiceSyncService } from "@/modules/v1/quote-einvoice/quote-einvoice-sync.service"
import { SubOrgTokensService } from "@/modules/v1/sub-org-tokens/sub-org-tokens.service"
import { TokensService } from "@/modules/v1/tokens/tokens.service"

function authorizationMatches(actual: string | undefined, expected: string): boolean {
	if (!actual) return false
	const actualBuffer = Buffer.from(actual.trim())
	const expectedBuffer = Buffer.from(expected.trim())
	return (
		actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer)
	)
}

@Injectable()
export class VouchersService implements OnModuleInit {
	private readonly log = new Logger(VouchersService.name)

	constructor(
		@Inject(forwardRef(() => TokensService))
		private readonly tokens: TokensService,
		@Inject(forwardRef(() => SubOrgTokensService))
		private readonly subOrgTokens: SubOrgTokensService,
		private readonly quoteEinvoiceSync: QuoteEinvoiceSyncService
	) {}

	onModuleInit(): void {
		if (!env.BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?.trim()) {
			this.log.warn(
				"BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION is unset; Billeroo voucher webhooks accept any caller. Set a shared Authorization value before production."
			)
		}
	}

	assertWebhookAuthorization(authorizationHeader: string | undefined): void {
		const expected = env.BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?.trim()
		if (!expected) return
		if (!authorizationMatches(authorizationHeader, expected)) {
			throw new UnauthorizedException("Invalid or missing Billeroo voucher webhook Authorization")
		}
	}

	/**
	 * Generate notification = payment success for Billeroo-backed Qredit purchases
	 * (personal ENP buy or firm admin restock).
	 */
	async handleGenerateWebhook(payload: BillerooVoucherGenerateWebhook): Promise<{ ok: true }> {
		this.log.log(
			`Billeroo generate webhook: company=${payload.companyCode} invoice=${payload.invoiceReference} count=${payload.voucherCount} amount=${payload.invoiceAmount}`
		)

		const settlePayload = {
			invoiceReference: payload.invoiceReference,
			invoiceAmount: payload.invoiceAmount,
			voucherCount: payload.voucherCount,
			companyCode: payload.companyCode,
		}

		let result = await this.tokens.settleTokenPurchaseFromBillerooGenerate(settlePayload)
		if (!result.matched) {
			result = await this.subOrgTokens.settleRestockFromBillerooGenerate(settlePayload)
		}

		if (!result.matched) {
			this.log.warn(
				`Billeroo generate webhook unmatched invoice=${payload.invoiceReference} (acked to avoid retry storms)`
			)
		} else if (result.credited) {
			this.log.log(
				`Billeroo generate webhook credited Qredits for invoice=${payload.invoiceReference}`
			)
		} else {
			this.log.log(
				`Billeroo generate webhook matched invoice=${payload.invoiceReference} (idempotent / no new credit)`
			)
		}

		return { ok: true }
	}

	/**
	 * Redeem notification = AltPayNet approved a client payment into the ENP's Billeroo account
	 * (e-Snapped quote e-invoice, AltPayNet "Case 2"). Always acknowledged; failures are logged
	 * and the e-Snapped status cron remains the backup.
	 */
	async handleRedeemWebhook(payload: BillerooVoucherRedeemWebhook): Promise<{ ok: true }> {
		this.log.log(
			`Billeroo redeem webhook: company=${payload.companyCode} trx=${payload.transactionReference} voucher=${payload.voucherReference ?? "n/a"} status=${payload.statusCode}`
		)
		try {
			const result = await this.quoteEinvoiceSync.handleRedeemWebhook(payload)
			if (result.matched) {
				this.log.log(
					`Billeroo redeem webhook trx=${payload.transactionReference} intent=${result.intentId} outcome=${result.outcome}`
				)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(
				`Billeroo redeem webhook processing failed trx=${payload.transactionReference}: ${msg}`
			)
		}
		return { ok: true }
	}
}
