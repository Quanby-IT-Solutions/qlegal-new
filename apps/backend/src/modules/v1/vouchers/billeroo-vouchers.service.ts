import {
	forwardRef,
	Inject,
	Injectable,
	Logger,
	OnModuleInit,
	UnauthorizedException,
} from "@nestjs/common"
import { timingSafeEqual } from "node:crypto"
import { and, eq, inArray, or, sql } from "drizzle-orm"

import type { BillerooVoucherGenerateWebhook, BillerooVoucherRedeemWebhook } from "@repo/contracts"
import { paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { PostpaidService } from "@/modules/v1/postpaid/postpaid.service"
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

const QREDIT_PURCHASE_PURPOSES = [
	"token_purchase",
	"sub_org_token_allocation",
	"postpaid_statement",
] as const

type GenerateSettlement = {
	invoiceReference: string
	invoiceAmount: number
	voucherCount: number
	companyCode: string
}

function metaText(meta: Record<string, unknown>, key: string): string {
	const v = meta[key]
	return typeof v === "string" ? v.trim() : ""
}

@Injectable()
export class BillerooVouchersService implements OnModuleInit {
	private readonly log = new Logger(BillerooVouchersService.name)

	constructor(
		@Inject(forwardRef(() => TokensService))
		private readonly tokens: TokensService,
		@Inject(forwardRef(() => SubOrgTokensService))
		private readonly subOrgTokens: SubOrgTokensService,
		@Inject(forwardRef(() => PostpaidService))
		private readonly postpaid: PostpaidService
	) {}

	onModuleInit(): void {
		if (!env.BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?.trim()) {
			this.log.warn(
				"BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION is unset; Billeroo voucher webhooks accept any caller. Set a shared Authorization value before production."
			)
		}
	}

	/** Billeroo sends the shared secret as `X-Api-Secret`; `Authorization` is also accepted. */
	assertWebhookAuthorization(
		authorizationHeader: string | undefined,
		apiSecretHeader?: string
	): void {
		const expected = env.BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION?.trim()
		if (!expected) return
		if (
			!authorizationMatches(authorizationHeader, expected) &&
			!authorizationMatches(apiSecretHeader, expected)
		) {
			throw new UnauthorizedException("Invalid or missing Billeroo voucher webhook Authorization")
		}
	}

	/**
	 * Generate notification = payment success for Billeroo-backed Qredit purchases
	 * (personal ENP buy, postpaid statement, or firm admin restock).
	 */
	async handleGenerateWebhook(payload: BillerooVoucherGenerateWebhook): Promise<{ ok: true }> {
		this.log.log(
			`Billeroo generate webhook: reference=${payload.reference ?? "n/a"} status=${payload.status ?? "n/a"} company=${payload.companyCode ?? "n/a"} invoice=${payload.invoiceReference ?? "n/a"} count=${payload.voucherCount ?? "n/a"} amount=${payload.invoiceAmount ?? "n/a"}`
		)

		if (payload.status && payload.status.trim().toUpperCase() !== "PAID") {
			this.log.warn(
				`Billeroo generate webhook reference=${payload.reference ?? payload.invoiceReference} status=${payload.status} is not PAID; no credit`
			)
			return { ok: true }
		}

		const settlePayload = await this.resolveGenerateSettlement(payload)
		if (!settlePayload) {
			this.log.warn(
				`Billeroo generate webhook unmatched reference=${payload.reference ?? payload.invoiceReference} (acked to avoid retry storms)`
			)
			return { ok: true }
		}

		let result = await this.tokens.settleTokenPurchaseFromBillerooGenerate(settlePayload)
		if (!result.matched) {
			result = await this.postpaid.settleStatementFromBillerooGenerate(settlePayload)
		}
		if (!result.matched) {
			result = await this.subOrgTokens.settleRestockFromBillerooGenerate(settlePayload)
		}

		const invoice = settlePayload.invoiceReference
		if (!result.matched) {
			this.log.warn(
				`Billeroo generate webhook unmatched invoice=${invoice} (acked to avoid retry storms)`
			)
		} else if (result.credited) {
			this.log.log(`Billeroo generate webhook credited Qredits for invoice=${invoice}`)
		} else {
			this.log.log(
				`Billeroo generate webhook matched invoice=${invoice} (idempotent / no new credit)`
			)
		}

		return { ok: true }
	}

	/**
	 * Documented payloads carry everything needed. The `{ reference, status }` form only names
	 * our merchant reference, so the invoice, amount, count and company come from the intent.
	 */
	private async resolveGenerateSettlement(
		payload: BillerooVoucherGenerateWebhook
	): Promise<GenerateSettlement | null> {
		if (
			payload.invoiceReference &&
			payload.companyCode &&
			payload.invoiceAmount !== undefined &&
			payload.voucherCount !== undefined
		) {
			return {
				invoiceReference: payload.invoiceReference,
				invoiceAmount: payload.invoiceAmount,
				voucherCount: payload.voucherCount,
				companyCode: payload.companyCode,
			}
		}

		const reference = (payload.reference ?? payload.invoiceReference ?? "").trim()
		if (!reference) return null

		const [intent] = await db
			.select({
				amount: paymentIntents.amount,
				billerooInvoiceReference: paymentIntents.billerooInvoiceReference,
				metadata: paymentIntents.metadata,
			})
			.from(paymentIntents)
			.where(
				and(
					inArray(paymentIntents.purpose, QREDIT_PURCHASE_PURPOSES),
					or(
						sql`${paymentIntents.metadata}->>'billerooMerchantReference' = ${reference}`,
						eq(paymentIntents.billerooInvoiceReference, reference)
					)
				)
			)
			.limit(1)
		if (!intent) return null

		const meta =
			typeof intent.metadata === "object" && intent.metadata
				? (intent.metadata as Record<string, unknown>)
				: {}
		const invoiceReference =
			intent.billerooInvoiceReference?.trim() || metaText(meta, "billerooInvoiceReference")
		const companyCode = payload.companyCode?.trim() || metaText(meta, "billerooCompanyCode")
		const voucherCount =
			payload.voucherCount ?? (Number(meta.voucherCount ?? meta.tokensToCredit) || 0)
		if (!invoiceReference || !companyCode) return null

		return {
			invoiceReference,
			invoiceAmount: payload.invoiceAmount ?? Number(intent.amount),
			voucherCount,
			companyCode,
		}
	}

	/**
	 * Redeem notification = Billeroo confirming a session Qredit redemption we started when the
	 * session ended. Always acknowledged; unmatched or failed notifications are only logged.
	 */
	async handleRedeemWebhook(payload: BillerooVoucherRedeemWebhook): Promise<{ ok: true }> {
		const voucherRefs = [payload.voucherReference ?? []].flat().join(",") || "n/a"
		this.log.log(
			`Billeroo redeem webhook: company=${payload.companyCode} trx=${payload.transactionReference} voucher=${voucherRefs} status=${payload.statusCode}`
		)
		try {
			const result = await this.tokens.confirmSessionRedeemFromWebhook(payload)
			if (!result.matched) {
				this.log.warn(
					`Billeroo redeem webhook trx=${payload.transactionReference} matches no session charge`
				)
			} else if (result.confirmed) {
				this.log.log(`Billeroo redeem confirmed trx=${payload.transactionReference}`)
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
