import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray } from "drizzle-orm"

import type {
	CreateTokenPurchaseResult,
	MeetingPaymentBrands,
	TokenBalance,
	TokenLedgerEntry,
	TokenPurchaseStatus,
} from "@repo/contracts"
import {
	clientTokenLedger,
	clientTokenWallets,
	paymentIntents,
	users,
	type ClientTokenLedgerEntryType,
} from "@repo/db/schema"

import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeTokenPurchaseCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import { resolveTlpeCheckoutExternalId } from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { EventsService } from "@/modules/v1/events/events.service"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"

import {
	isValidTokenPurchaseAmountPhp,
	shouldCreditTokenPurchase,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	tokensToCreditFromPurchaseAmount,
} from "./lib/token-purchase"

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type PaymentIntentRow = typeof paymentIntents.$inferSelect
type TokenLedgerRow = typeof clientTokenLedger.$inferSelect

function shapeLedger(row: TokenLedgerRow): TokenLedgerEntry {
	return {
		id: row.id,
		amountTokens: row.amountTokens,
		balanceAfterTokens: row.balanceAfterTokens,
		entryType: row.entryType,
		paymentIntentId: row.paymentIntentId,
		createdAt: row.createdAt.toISOString(),
	}
}

function paymentMetadata(row: PaymentIntentRow): {
	checkoutUrl: string | null
	qrCode: string | null
	paymentBrandLabel: string | null
} {
	const meta =
		typeof row.metadata === "object" && row.metadata
			? (row.metadata as Record<string, unknown>)
			: {}
	const checkoutUrl =
		typeof meta.checkoutUrl === "string" ? meta.checkoutUrl.trim() || null : null
	const qrCode = typeof meta.qrCode === "string" ? meta.qrCode.trim() || null : null
	const paymentBrandLabel =
		typeof meta.paymentBrandLabel === "string" ? meta.paymentBrandLabel.trim() || null : null
	return {
		checkoutUrl,
		qrCode: qrCode ?? checkoutUrl,
		paymentBrandLabel,
	}
}

@Injectable()
export class TokensService {
	private readonly log = new Logger(TokensService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService
	) {}

	async getBalance(ctx: QlegalSessionContext | null): Promise<TokenBalance> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		/** Mirror CTC listDocuments: sync in-flight TLPE checkouts before returning balance. */
		await this.syncPendingPurchasesForUser(ctx.userId)
		return this.loadBalance(ctx.userId)
	}

	/**
	 * Poll TLPE for the user's open token_purchase intents (webhook may be delayed).
	 */
	async syncPendingPurchasesForUser(userId: string): Promise<void> {
		if (!this.tlpe.isConfigured()) return
		const rows = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "token_purchase"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(5)
		for (const row of rows) {
			await this.trySyncAndCredit(row)
		}
	}

	async listLedger(
		ctx: QlegalSessionContext | null,
		input: { limit?: number }
	): Promise<{ items: TokenLedgerEntry[] }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const limit = input.limit ?? 50
		const rows = await db
			.select()
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.userId, ctx.userId))
			.orderBy(desc(clientTokenLedger.createdAt))
			.limit(limit)
		return { items: rows.map(shapeLedger) }
	}

	async listPaymentBrands(ctx: QlegalSessionContext | null): Promise<MeetingPaymentBrands> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
		}
		try {
			return await this.tlpe.listPaymentBrands()
		} catch (e) {
			const message = e instanceof Error ? e.message : "Could not load TLPE payment brands"
			throw new ORPCError("BAD_GATEWAY", { message })
		}
	}

	async createPurchase(
		ctx: QlegalSessionContext | null,
		input: { amountPhp: number; paymentOptionCode?: string }
	): Promise<CreateTokenPurchaseResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const amountPhp = Math.floor(input.amountPhp)
		if (!isValidTokenPurchaseAmountPhp(amountPhp)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Amount must be between ₱${TOKEN_PURCHASE_MIN_PHP} and ₱${TOKEN_PURCHASE_MAX_PHP.toLocaleString("en-PH")}`,
			})
		}

		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
		}

		const explicitPreference = input.paymentOptionCode?.trim() || undefined
		if (explicitPreference && isTlpeBrandUnavailableOnTestApi(explicitPreference)) {
			throw new ORPCError("BAD_REQUEST", {
				message: tlpeBrandUnavailableMessage(explicitPreference),
			})
		}
		const tlpeResolvedOption = explicitPreference
			? await resolveTlpePaymentOption(explicitPreference)
			: await resolveTlpePaymentOption()
		if (explicitPreference && !tlpeResolvedOption) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Payment brand "${explicitPreference}" is not available from AltPayNet`,
			})
		}

		const now = new Date()
		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: ctx.userId,
				amount: amountPhp,
				currency: "PHP",
				status: "pending",
				description: `Token purchase · ${amountPhp} tokens`,
				purpose: "token_purchase",
				provider: "tlpe",
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create payment intent" })
		}

		try {
			const tlpeResult = await this.tlpe.createEasyPaymentLink({
				amountPhp,
				transactionId: intent.id,
				description: `QLegal tokens · ${amountPhp}`,
				callbackUrl: tlpeTokenPurchaseCallbackUrl(intent.id),
				customer: {
					email: clientUser?.email,
					name: clientUser?.name,
				},
				paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference,
			})

			const tlpeExternalId = resolveTlpeCheckoutExternalId(tlpeResult.tlpeTransactionId, intent.id)
			const [updated] = await db
				.update(paymentIntents)
				.set({
					...(tlpeExternalId ? { externalId: tlpeExternalId } : {}),
					status: "processing",
					metadata: {
						tokensToCredit: amountPhp,
						checkoutUrl: tlpeResult.link,
						merchantReferenceId: intent.id,
						paymentOptionCode: tlpeResolvedOption?.code ?? null,
						paymentBrandLabel: tlpeResolvedOption?.value ?? null,
					},
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
				.returning()

			const finalRow = updated ?? intent
			const meta = paymentMetadata(finalRow)
			return {
				paymentIntentId: finalRow.id,
				checkoutUrl: meta.checkoutUrl,
				tokensToCredit: amountPhp,
				amountPhp,
				status: finalRow.status,
				qrCode: meta.qrCode,
				selectedPaymentBrand: meta.paymentBrandLabel,
				tlpeTestMode: this.tlpe.isTestMode(),
			}
		} catch (e) {
			await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(paymentIntents.id, intent.id))
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_GATEWAY", {
				message: `AltPayNet payment request failed: ${msg}`,
			})
		}
	}

	async getPurchaseStatus(
		ctx: QlegalSessionContext | null,
		paymentIntentId: string,
		syncFromRemote?: boolean
	): Promise<TokenPurchaseStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.id, paymentIntentId),
					eq(paymentIntents.userId, ctx.userId),
					eq(paymentIntents.purpose, "token_purchase")
				)
			)
			.limit(1)

		if (!intent) {
			throw new ORPCError("NOT_FOUND", { message: "Token purchase not found" })
		}

		let row = intent
		if (row.status === "succeeded") {
			/** Webhook may have marked paid before credit finished — make credit idempotent here. */
			await this.creditFromSucceededPurchase(row)
		} else {
			/** Always sync unpaid intents (same as CTC getPaymentStatus). */
			const synced = await this.trySyncAndCredit(row)
			if (synced) row = synced
		}

		const meta = paymentMetadata(row)
		const amountPhp = Math.max(0, Math.floor(Number(row.amount) || 0))
		const balance =
			row.status === "succeeded" ? await this.loadBalance(ctx.userId) : null

		return {
			paymentIntentId: row.id,
			status: row.status,
			paid: row.status === "succeeded",
			amountPhp,
			tokensToCredit: amountPhp,
			checkoutUrl: meta.checkoutUrl,
			qrCode: meta.qrCode,
			selectedPaymentBrand: meta.paymentBrandLabel,
			availableTokens: balance?.availableTokens,
		}
	}

	/**
	 * Idempotent credit after a succeeded token_purchase intent.
	 * Unique `payment_intent_id` on the ledger prevents double credit on webhook retries.
	 */
	async creditFromSucceededPurchase(
		intent: PaymentIntentRow
	): Promise<{ credited: boolean; availableTokens: number }> {
		const tokensToCredit = tokensToCreditFromPurchaseAmount(Number(intent.amount))
		const precheck = shouldCreditTokenPurchase({
			purpose: intent.purpose,
			status: intent.status,
			tokensToCredit,
			existingLedgerForIntent: false,
		})
		if (!precheck.credit && precheck.reason !== "already_credited") {
			return { credited: false, availableTokens: await this.loadAvailableTokens(intent.userId) }
		}

		const result = await db.transaction(async tx => {
			const [existing] = await tx
				.select({ id: clientTokenLedger.id })
				.from(clientTokenLedger)
				.where(eq(clientTokenLedger.paymentIntentId, intent.id))
				.limit(1)
			const gate = shouldCreditTokenPurchase({
				purpose: intent.purpose,
				status: intent.status,
				tokensToCredit,
				existingLedgerForIntent: Boolean(existing),
			})
			if (!gate.credit) {
				const available = await this.loadAvailableTokensTx(tx, intent.userId)
				return { credited: false, availableTokens: available }
			}

			await this.ensureWalletTx(tx, intent.userId)
			const now = new Date()
			const before = await this.loadAvailableTokensTx(tx, intent.userId)
			const balanceAfter = before + tokensToCredit

			await tx
				.update(clientTokenWallets)
				.set({ availableTokens: balanceAfter, updatedAt: now })
				.where(eq(clientTokenWallets.userId, intent.userId))

			try {
				await tx.insert(clientTokenLedger).values({
					userId: intent.userId,
					amountTokens: tokensToCredit,
					balanceAfterTokens: balanceAfter,
					entryType: "purchase" satisfies ClientTokenLedgerEntryType,
					paymentIntentId: intent.id,
					metadata: {
						amountPhp: tokensToCredit,
						provider: intent.provider,
					},
					createdAt: now,
				})
			} catch (e) {
				/** Concurrent webhook: unique payment_intent_id — abort tx so wallet bump rolls back. */
				const msg = e instanceof Error ? e.message : String(e)
				if (msg.includes("client_token_ledger_payment_intent_uidx") || msg.includes("unique")) {
					throw new Error("TOKEN_PURCHASE_ALREADY_CREDITED")
				}
				throw e
			}

			return { credited: true, availableTokens: balanceAfter }
		}).catch(async e => {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("TOKEN_PURCHASE_ALREADY_CREDITED") || msg.includes("unique")) {
				return {
					credited: false,
					availableTokens: await this.loadAvailableTokens(intent.userId),
				}
			}
			throw e
		})

		if (result.credited) {
			this.events.emitToUser(intent.userId, "tokens:balance-updated", {
				availableTokens: result.availableTokens,
				paymentIntentId: intent.id,
			})
		}

		return result
	}

	private async trySyncAndCredit(
		intent: PaymentIntentRow
	): Promise<PaymentIntentRow | null> {
		if (!this.tlpe.isConfigured()) return null

		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			log: this.log,
			logLabel: "TLPE token purchase sync failed",
			force: true,
		})
		if (!remote) return null

		const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
		const [updated] = await db
			.update(paymentIntents)
			.set({
				...capture,
				...(remote.transactionId && (!intent.externalId || intent.externalId === intent.id)
					? { externalId: remote.transactionId }
					: {}),
			})
			.where(
				and(
					eq(paymentIntents.id, intent.id),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.returning()

		const finalRow = updated ?? { ...intent, status: "succeeded" as const }
		if (finalRow.status === "succeeded") {
			await this.creditFromSucceededPurchase(finalRow)
		}
		return finalRow
	}

	private async loadBalance(userId: string): Promise<TokenBalance> {
		const [wallet] = await db
			.select()
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		const recent = await db
			.select()
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.userId, userId))
			.orderBy(desc(clientTokenLedger.createdAt))
			.limit(20)
		return {
			availableTokens: wallet?.availableTokens ?? 0,
			recentLedger: recent.map(shapeLedger),
			updatedAt: wallet?.updatedAt?.toISOString(),
		}
	}

	private async loadAvailableTokens(userId: string): Promise<number> {
		const [row] = await db
			.select({ availableTokens: clientTokenWallets.availableTokens })
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		return row?.availableTokens ?? 0
	}

	private async loadAvailableTokensTx(tx: DbTx, userId: string): Promise<number> {
		const [row] = await tx
			.select({ availableTokens: clientTokenWallets.availableTokens })
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		return row?.availableTokens ?? 0
	}

	private async ensureWalletTx(tx: DbTx, userId: string): Promise<void> {
		await tx
			.insert(clientTokenWallets)
			.values({
				userId,
				availableTokens: 0,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing()
	}
}
