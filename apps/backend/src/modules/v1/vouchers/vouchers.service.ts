import {
	Injectable,
	Logger,
	OnModuleInit,
	UnauthorizedException,
} from "@nestjs/common"
import { timingSafeEqual } from "node:crypto"

import type {
	BillerooVoucherGenerateWebhook,
	BillerooVoucherRedeemWebhook,
} from "@repo/contracts"

import { env } from "@/config/env.config"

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
	 * Stub: acknowledge generate notification. Persist inventory when voucher product lands.
	 */
	async handleGenerateWebhook(payload: BillerooVoucherGenerateWebhook): Promise<{ ok: true }> {
		this.log.log(
			`Billeroo generate webhook: company=${payload.companyCode} invoice=${payload.invoiceReference} count=${payload.voucherCount} amount=${payload.invoiceAmount}`
		)
		return { ok: true }
	}

	/**
	 * Stub: acknowledge redeem notification. Mark voucher redeemed when voucher product lands.
	 */
	async handleRedeemWebhook(payload: BillerooVoucherRedeemWebhook): Promise<{ ok: true }> {
		this.log.log(
			`Billeroo redeem webhook: company=${payload.companyCode} trx=${payload.transactionReference} voucher=${payload.voucherReference ?? "n/a"} status=${payload.statusCode}`
		)
		return { ok: true }
	}
}
