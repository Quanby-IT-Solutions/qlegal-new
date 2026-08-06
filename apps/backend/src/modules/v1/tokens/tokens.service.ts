import { Injectable, Logger, Inject, forwardRef } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, count, desc, eq, inArray, isNotNull } from "drizzle-orm"

import type {
	CreateTokenPurchaseResult,
	MeetingPaymentBrands,
	SessionTokenChargePreview,
	TokenApplyToQuoteResult,
	TokenBalance,
	TokenLedgerEntry,
	TokenPayerRole,
	TokenPurchaseStatus,
	TokenRemoveFromQuoteResult,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientTokenLedger,
	clientTokenWallets,
	enpProfiles,
	meetingSignatureRequests,
	paymentIntents,
	sessionRoomGuests,
	sessionRooms,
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
import {
	extractTlpeTransactionIdFromCheckoutUrl,
	resolveTlpeCheckoutExternalId,
} from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { tryConfirmAppointmentAfterOnlineBookingPayment } from "@/modules/v1/appointments/lib/confirm-booking-quote-payment"
import { computeMeetingPaymentBreakdown } from "@/modules/v1/appointments/lib/meeting-payment-breakdown"
import { resolveMeetingSessionFeeTotal } from "@/modules/v1/appointments/lib/resolve-meeting-session-fee-total"
import { tryFinalizeDocumentReviewAfterQuotePayment } from "@/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment"
import { EventsService } from "@/modules/v1/events/events.service"
import { WalletService } from "@/modules/v1/wallet/wallet.service"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"

import {
	allocateTokenCreditPhp,
	applySessionTokenDebit,
	applyTokenCreditAgainstDebt,
	buildSessionTokenDebits,
	CLIENT_TOKEN_PHP_PER_TOKEN,
	isValidTokenPurchaseAmountPhp,
	phpFromTokens,
	phpPerTokenForRole,
	resolveOutstandingTokenDebts,
	shouldCreditTokenPurchase,
	splitPhpIntoTokensAndResidual,
	summarizeSessionTokenDebits,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_SIGNUP_BONUS,
	tokensToCreditFromPurchaseAmount,
	type SessionTokenDebit,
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
		appointmentId: row.appointmentId,
		hypervergeTransactionId: row.hypervergeTransactionId,
		metadata: row.metadata ?? null,
		createdAt: row.createdAt.toISOString(),
	}
}

function outstandingDebtLabel(entryType: string): string {
	switch (entryType) {
		case "session_liveness":
			return "Session liveness"
		case "session_livekit":
			return "Session LiveKit"
		case "session_documents":
			return "Session documents"
		case "session_fee":
			return "Session fee"
		case "kyc":
			return "Identity verification (KYC)"
		case "cancel_credit":
			return "Credited from cancelled booking"
		case "quote_apply":
			return "Applied to booking quote"
		case "quote_apply_reversal":
			return "Restored from cancelled quote"
		case "wallet_migration":
			return "Migrated from Quanby Legal Wallet"
		case "unspecified":
			return "Earlier token charges"
		default:
			return entryType.replaceAll("_", " ")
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
	const checkoutUrl = typeof meta.checkoutUrl === "string" ? meta.checkoutUrl.trim() || null : null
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
		private readonly events: EventsService,
		@Inject(forwardRef(() => WalletService))
		private readonly wallet: WalletService
	) {}

	async getBalance(ctx: QlegalSessionContext | null): Promise<TokenBalance> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.syncPendingPurchasesForUser(ctx.userId)
		await db.transaction(async tx => {
			await this.ensureWalletTx(tx, ctx.userId)
		})
		return this.loadBalance(ctx.userId)
	}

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
		const payerRole = await this.resolvePayerRole(ctx.userId)
		const phpPerToken = phpPerTokenForRole(payerRole)
		if (!isValidTokenPurchaseAmountPhp(amountPhp, phpPerToken)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Amount must be a multiple of ₱${phpPerToken} between ₱${phpPerToken} and ₱${TOKEN_PURCHASE_MAX_PHP.toLocaleString("en-PH")}`,
			})
		}
		const tokensToCredit = tokensToCreditFromPurchaseAmount(amountPhp, phpPerToken)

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
				description: `Token purchase · ${tokensToCredit} tokens`,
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
				description: `QLegal tokens · ${tokensToCredit}`,
				callbackUrl: tlpeTokenPurchaseCallbackUrl(intent.id),
				customer: {
					email: clientUser?.email,
					name: clientUser?.name,
				},
				paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference,
			})

			const tlpeGatewayId =
				tlpeResult.tlpeTransactionId ?? extractTlpeTransactionIdFromCheckoutUrl(tlpeResult.link)
			const tlpeExternalId = resolveTlpeCheckoutExternalId(tlpeGatewayId, intent.id)
			const [updated] = await db
				.update(paymentIntents)
				.set({
					...(tlpeExternalId ? { externalId: tlpeExternalId } : {}),
					status: "processing",
					metadata: {
						tokensToCredit,
						phpPerToken,
						payerRole,
						checkoutUrl: tlpeResult.link,
						merchantReferenceId: intent.id,
						...(tlpeGatewayId ? { tlpeTransactionId: tlpeGatewayId } : {}),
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
				tokensToCredit,
				amountPhp,
				phpPerToken,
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
		opts?: { syncFromRemote?: boolean; tlpeTransactionId?: string | null }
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
			await this.creditFromSucceededPurchase(row)
		} else {
			const synced = await this.trySyncAndCredit(row, {
				force: Boolean(opts?.syncFromRemote) || Boolean(opts?.tlpeTransactionId?.trim()),
				transactionIdHint: opts?.tlpeTransactionId,
			})
			if (synced) row = synced
		}

		const meta = paymentMetadata(row)
		const amountPhp = Math.max(0, Math.floor(Number(row.amount) || 0))
		const payerRole = await this.resolvePayerRole(ctx.userId)
		const phpPerToken = this.phpPerTokenFromIntentMeta(row) ?? phpPerTokenForRole(payerRole)
		const tokensToCredit = tokensToCreditFromPurchaseAmount(amountPhp, phpPerToken)
		const balance = row.status === "succeeded" ? await this.loadBalance(ctx.userId) : null

		return {
			paymentIntentId: row.id,
			status: row.status,
			paid: row.status === "succeeded",
			amountPhp,
			tokensToCredit,
			phpPerToken,
			checkoutUrl: meta.checkoutUrl,
			qrCode: meta.qrCode,
			selectedPaymentBrand: meta.paymentBrandLabel,
			availableTokens: balance?.availableTokens,
			tokenDebt: balance?.tokenDebt,
		}
	}

	async creditFromSucceededPurchase(
		intent: PaymentIntentRow
	): Promise<{ credited: boolean; availableTokens: number; tokenDebt: number }> {
		const phpPerToken =
			this.phpPerTokenFromIntentMeta(intent) ??
			phpPerTokenForRole(await this.resolvePayerRole(intent.userId))
		const tokensToCredit = tokensToCreditFromPurchaseAmount(Number(intent.amount), phpPerToken)
		const precheck = shouldCreditTokenPurchase({
			purpose: intent.purpose,
			status: intent.status,
			tokensToCredit,
			existingLedgerForIntent: false,
		})
		if (!precheck.credit && precheck.reason !== "already_credited") {
			const wallet = await this.loadWalletState(intent.userId)
			return { credited: false, ...wallet }
		}

		const result = await db
			.transaction(async tx => {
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
					const wallet = await this.loadWalletStateTx(tx, intent.userId)
					return { credited: false, ...wallet }
				}

				await this.ensureWalletTx(tx, intent.userId)
				const now = new Date()
				const before = await this.loadWalletStateTx(tx, intent.userId)
				const applied = applyTokenCreditAgainstDebt({
					availableTokens: before.availableTokens,
					tokenDebt: before.tokenDebt,
					creditTokens: tokensToCredit,
				})

				await tx
					.update(clientTokenWallets)
					.set({
						availableTokens: applied.availableTokens,
						tokenDebt: applied.tokenDebt,
						updatedAt: now,
					})
					.where(eq(clientTokenWallets.userId, intent.userId))

				try {
					await tx.insert(clientTokenLedger).values({
						userId: intent.userId,
						amountTokens: tokensToCredit,
						balanceAfterTokens: applied.availableTokens,
						entryType: "purchase" satisfies ClientTokenLedgerEntryType,
						paymentIntentId: intent.id,
						metadata: {
							amountPhp: Number(intent.amount),
							tokensToCredit,
							phpPerToken,
							provider: intent.provider,
							debtRepaid: applied.debtRepaid,
							creditedToBalance: applied.creditedToBalance,
						},
						createdAt: now,
					})
					if (applied.debtRepaid > 0) {
						await tx.insert(clientTokenLedger).values({
							userId: intent.userId,
							amountTokens: 0,
							balanceAfterTokens: applied.availableTokens,
							entryType: "debt_repay" satisfies ClientTokenLedgerEntryType,
							paymentIntentId: null,
							metadata: {
								debtRepaid: applied.debtRepaid,
								fromPurchaseIntentId: intent.id,
								tokenDebtAfter: applied.tokenDebt,
							},
							createdAt: now,
						})
					}
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					if (msg.includes("client_token_ledger_payment_intent_uidx") || msg.includes("unique")) {
						throw new Error("TOKEN_PURCHASE_ALREADY_CREDITED")
					}
					throw e
				}

				return {
					credited: true,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
				}
			})
			.catch(async e => {
				const msg = e instanceof Error ? e.message : String(e)
				if (msg.includes("TOKEN_PURCHASE_ALREADY_CREDITED") || msg.includes("unique")) {
					return { credited: false, ...(await this.loadWalletState(intent.userId)) }
				}
				throw e
			})

		if (result.credited) {
			this.emitBalance(intent.userId, result.availableTokens, result.tokenDebt, {
				paymentIntentId: intent.id,
			})
		}

		return result
	}

	async assertMinimumAvailableTokens(userId: string, minimum: number): Promise<void> {
		const wallet = await this.loadWalletState(userId)
		if (wallet.availableTokens < minimum) {
			throw new ORPCError("FORBIDDEN", {
				message:
					minimum <= 1
						? "Buy at least 1 token (₱30) before starting identity verification."
						: `You need at least ${minimum} tokens. Buy tokens on Profile first.`,
			})
		}
	}

	/**
	 * Charge 1 token for an identity KYC (onboarding) HyperVerge attempt.
	 * Idempotent on hypervergeTransactionId. Blocks when balance is 0.
	 */
	async chargeKycToken(input: {
		userId: string
		hypervergeTransactionId: string
	}): Promise<{ charged: boolean; availableTokens: number; tokenDebt: number }> {
		const hypervergeTransactionId = input.hypervergeTransactionId.trim()
		if (!hypervergeTransactionId) {
			throw new ORPCError("BAD_REQUEST", { message: "HyperVerge transaction id required" })
		}

		const wallet = await this.loadWalletState(input.userId)
		if (wallet.availableTokens < 1) {
			throw new ORPCError("FORBIDDEN", {
				message: "Buy at least 1 token (₱30) before starting identity verification.",
			})
		}

		try {
			const result = await db.transaction(async tx => {
				const [existing] = await tx
					.select({ id: clientTokenLedger.id })
					.from(clientTokenLedger)
					.where(eq(clientTokenLedger.hypervergeTransactionId, hypervergeTransactionId))
					.limit(1)
				if (existing) {
					const current = await this.loadWalletStateTx(tx, input.userId)
					return { charged: false, ...current }
				}

				await this.ensureWalletTx(tx, input.userId)
				const before = await this.loadWalletStateTx(tx, input.userId)
				if (before.availableTokens < 1) {
					throw new ORPCError("FORBIDDEN", {
						message: "Buy at least 1 token (₱30) before starting identity verification.",
					})
				}

				const now = new Date()
				const availableTokens = before.availableTokens - 1
				await tx
					.update(clientTokenWallets)
					.set({ availableTokens, updatedAt: now })
					.where(eq(clientTokenWallets.userId, input.userId))

				await tx.insert(clientTokenLedger).values({
					userId: input.userId,
					amountTokens: -1,
					balanceAfterTokens: availableTokens,
					entryType: "kyc" satisfies ClientTokenLedgerEntryType,
					hypervergeTransactionId,
					metadata: { reason: "identity_kyc_attempt" },
					createdAt: now,
				})

				return {
					charged: true,
					availableTokens,
					tokenDebt: before.tokenDebt,
				}
			})

			if (result.charged) {
				this.emitBalance(input.userId, result.availableTokens, result.tokenDebt, {
					hypervergeTransactionId,
				})
			}
			return result
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("client_token_ledger_hyperverge_txn_uidx") || msg.includes("unique")) {
				return { charged: false, ...(await this.loadWalletState(input.userId)) }
			}
			throw e
		}
	}

	async assertNoTokenDebt(enpUserId: string): Promise<void> {
		const wallet = await this.loadWalletState(enpUserId)
		if (wallet.tokenDebt > 0) {
			throw new ORPCError("FORBIDDEN", {
				message: `Clear your token debt (${wallet.tokenDebt} token${wallet.tokenDebt === 1 ? "" : "s"}) by purchasing tokens before starting another session.`,
			})
		}
	}

	/**
	 * Live estimate of multi-payer session token charges (same formula as end charge).
	 */
	async getSessionChargePreview(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<SessionTokenChargePreview> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		}
		if (row.enpUserId !== ctx.userId && row.clientUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP or client can view session token charges",
			})
		}

		const computed = await this.computeSessionChargeInputs(appointmentId, row)
		const wallet = await this.loadWalletState(ctx.userId)
		return {
			appointmentId,
			livenessTokens: computed.summary.livenessTokens,
			documentTokens: computed.summary.documentTokens,
			livekitTokens: computed.summary.livekitTokens,
			totalTokens: computed.summary.totalTokens,
			participantCount: computed.summary.payerCount,
			documentCount: computed.documentCount,
			alreadyCharged: computed.alreadyCharged,
			availableTokens: wallet.availableTokens,
			tokenDebt: wallet.tokenDebt,
		}
	}

	/**
	 * Debit each registered participant for liveness + LiveKit, and the client for documents.
	 * Shortfall increases that user's token_debt; idempotent per (appointment, user, entryType).
	 */
	async chargeEnpTokensForCompletedSession(appointmentId: string): Promise<{
		charged: boolean
		totalTokens: number
		availableTokens: number
		tokenDebt: number
	}> {
		return this.chargeSessionTokensForCompletedSession(appointmentId)
	}

	async chargeSessionTokensForCompletedSession(appointmentId: string): Promise<{
		charged: boolean
		totalTokens: number
		availableTokens: number
		tokenDebt: number
	}> {
		const [row] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) {
			this.log.warn(`Token session charge skipped: appointment ${appointmentId} not found`)
			return { charged: false, totalTokens: 0, availableTokens: 0, tokenDebt: 0 }
		}

		const computed = await this.computeSessionChargeInputs(appointmentId, row)
		if (computed.legacyCharged) {
			const wallet = await this.loadWalletState(row.enpUserId)
			return { charged: false, totalTokens: 0, ...wallet }
		}
		if (computed.debits.length === 0) {
			return { charged: false, totalTokens: 0, ...(await this.loadWalletState(row.enpUserId)) }
		}

		const balanceUpdates = new Map<string, { availableTokens: number; tokenDebt: number }>()
		let chargedAny = false
		let chargedTokens = 0

		try {
			await db.transaction(async tx => {
				const now = new Date()
				for (const debit of computed.debits) {
					if (debit.amountTokens <= 0) continue

					const [dup] = await tx
						.select({ id: clientTokenLedger.id })
						.from(clientTokenLedger)
						.where(
							and(
								eq(clientTokenLedger.appointmentId, appointmentId),
								eq(clientTokenLedger.userId, debit.userId),
								eq(clientTokenLedger.entryType, debit.entryType)
							)
						)
						.limit(1)
					if (dup) continue

					await this.ensureWalletTx(tx, debit.userId)
					const before = await this.loadWalletStateTx(tx, debit.userId)
					const applied = applySessionTokenDebit({
						availableTokens: before.availableTokens,
						tokenDebt: before.tokenDebt,
						chargeTokens: debit.amountTokens,
					})

					await tx
						.update(clientTokenWallets)
						.set({
							availableTokens: applied.availableTokens,
							tokenDebt: applied.tokenDebt,
							updatedAt: now,
						})
						.where(eq(clientTokenWallets.userId, debit.userId))

					await tx.insert(clientTokenLedger).values({
						userId: debit.userId,
						amountTokens: -debit.amountTokens,
						balanceAfterTokens: applied.availableTokens,
						entryType: debit.entryType satisfies ClientTokenLedgerEntryType,
						appointmentId,
						metadata: {
							debitedFromBalance: applied.debitedFromBalance,
							addedToDebt: applied.addedToDebt,
							tokenDebtAfter: applied.tokenDebt,
							documentCount:
								debit.entryType === "session_documents" ? computed.documentCount : undefined,
						},
						createdAt: now,
					})

					chargedAny = true
					chargedTokens += debit.amountTokens
					balanceUpdates.set(debit.userId, {
						availableTokens: applied.availableTokens,
						tokenDebt: applied.tokenDebt,
					})
				}
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("client_token_ledger_appt_user_type_uidx") || msg.includes("unique")) {
				return {
					charged: false,
					totalTokens: computed.summary.totalTokens,
					...(await this.loadWalletState(row.enpUserId)),
				}
			}
			throw e
		}

		for (const [userId, bal] of balanceUpdates) {
			this.emitBalance(userId, bal.availableTokens, bal.tokenDebt, { appointmentId })
		}

		const enpWallet =
			balanceUpdates.get(row.enpUserId) ?? (await this.loadWalletState(row.enpUserId))
		return {
			charged: chargedAny,
			totalTokens: chargedTokens,
			availableTokens: enpWallet.availableTokens,
			tokenDebt: enpWallet.tokenDebt,
		}
	}

	private async computeSessionChargeInputs(
		appointmentId: string,
		row: { enpUserId: string; clientUserId: string }
	): Promise<{
		alreadyCharged: boolean
		legacyCharged: boolean
		documentCount: number
		debits: SessionTokenDebit[]
		summary: ReturnType<typeof summarizeSessionTokenDebits>
	}> {
		const existingRows = await db
			.select({ id: clientTokenLedger.id, entryType: clientTokenLedger.entryType })
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.appointmentId, appointmentId))
			.limit(50)

		const alreadyCharged =
			existingRows.length > 0 &&
			existingRows.some(r =>
				["session_fee", "session_liveness", "session_documents", "session_livekit"].includes(
					r.entryType
				)
			)
		const legacyCharged = existingRows.some(r => r.entryType === "session_fee")

		const witnessRows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					isNotNull(meetingSignatureRequests.signerUserId),
					eq(meetingSignatureRequests.signerRole, "witness")
				)
			)

		/** Registered guests who joined LiveKit (invite witnesses often have no signature row yet). */
		const guestRows = await db
			.select({ userId: sessionRoomGuests.userId })
			.from(sessionRoomGuests)
			.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuests.sessionRoomId))
			.where(eq(sessionRooms.appointmentId, appointmentId))

		const witnessUserIds = [
			...new Set(
				[...witnessRows.map(s => s.signerUserId), ...guestRows.map(g => g.userId)].filter(
					(id): id is string =>
						typeof id === "string" &&
						id.trim().length > 0 &&
						id !== row.clientUserId &&
						id !== row.enpUserId
				)
			),
		]

		const [docCountRow] = await db
			.select({ n: count() })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))
		const documentCount = Number(docCountRow?.n ?? 0)

		const debits = buildSessionTokenDebits({
			enpUserId: row.enpUserId,
			clientUserId: row.clientUserId,
			witnessUserIds,
			documentCount,
		})
		const summary = summarizeSessionTokenDebits(debits)

		return {
			alreadyCharged,
			legacyCharged,
			documentCount,
			debits,
			summary,
		}
	}

	private emitBalance(
		userId: string,
		availableTokens: number,
		tokenDebt: number,
		extra?: Record<string, unknown>
	) {
		this.events.emitToUser(userId, "tokens:balance-updated", {
			availableTokens,
			tokenDebt,
			...extra,
		})
	}

	private async trySyncAndCredit(
		intent: PaymentIntentRow,
		opts?: { force?: boolean; transactionIdHint?: string | null }
	): Promise<PaymentIntentRow | null> {
		if (!this.tlpe.isConfigured()) return null

		const hint = opts?.transactionIdHint?.trim() || null
		if (hint && hint !== intent.id) {
			intent = await this.persistTlpeGatewayHint(intent, hint)
		}

		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			transactionIdHint: hint,
			log: this.log,
			logLabel: "TLPE token purchase sync failed",
			force: opts?.force ?? true,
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

	/** Keep return-URL gateway ids on the intent so later polls still sync without the hint. */
	private async persistTlpeGatewayHint(
		intent: PaymentIntentRow,
		gatewayId: string
	): Promise<PaymentIntentRow> {
		const meta =
			typeof intent.metadata === "object" && intent.metadata
				? ({ ...(intent.metadata as Record<string, unknown>) } as Record<string, unknown>)
				: {}
		const already =
			meta.tlpeTransactionId === gatewayId &&
			(intent.externalId === gatewayId ||
				Boolean(intent.externalId && intent.externalId !== intent.id))
		if (already) return intent

		const [updated] = await db
			.update(paymentIntents)
			.set({
				...(!intent.externalId || intent.externalId === intent.id ? { externalId: gatewayId } : {}),
				metadata: {
					...meta,
					tlpeTransactionId: gatewayId,
				},
				updatedAt: new Date(),
			})
			.where(eq(paymentIntents.id, intent.id))
			.returning()
		return updated ?? intent
	}

	/**
	 * Credit client tokens from a cancelled/held meeting payment (replaces QLegal Wallet cancel credits).
	 */
	async creditFromCancelledMeeting(input: {
		userId: string
		appointmentId: string
		intent: PaymentIntentRow
		reason: string
		cancelledBy: "client" | "enp"
	}): Promise<{ creditedPhp: number; creditedTokens: number; availableTokens: number }> {
		const amountPhp = Math.floor(input.intent.amount)
		const rate = CLIENT_TOKEN_PHP_PER_TOKEN
		if (amountPhp <= 0) {
			const wallet = await this.loadWalletState(input.userId)
			return { creditedPhp: 0, creditedTokens: 0, availableTokens: wallet.availableTokens }
		}

		return db.transaction(async tx => {
			const existing = await tx
				.select({ id: clientTokenLedger.id })
				.from(clientTokenLedger)
				.where(
					and(
						eq(clientTokenLedger.paymentIntentId, input.intent.id),
						inArray(clientTokenLedger.entryType, ["cancel_credit", "wallet_migration"])
					)
				)
				.limit(1)
			if (existing[0]) {
				const wallet = await this.loadWalletStateTx(tx, input.userId)
				return {
					creditedPhp: 0,
					creditedTokens: 0,
					availableTokens: wallet.availableTokens,
				}
			}

			const now = new Date()
			const existingMeta =
				input.intent.metadata && typeof input.intent.metadata === "object"
					? (input.intent.metadata as Record<string, unknown>)
					: {}

			await tx
				.update(paymentIntents)
				.set({
					appointmentId: null,
					metadata: {
						...existingMeta,
						tokenCancelCredit: true,
						qlegalWalletCredit: true,
						enpCancelCredit: input.cancelledBy === "enp" ? true : existingMeta.enpCancelCredit,
						releasedFromAppointmentId: input.appointmentId,
						releasedAt: now.toISOString(),
						releaseReason: input.reason.slice(0, 500),
						cancelledBy: input.cancelledBy,
					},
					updatedAt: now,
				})
				.where(eq(paymentIntents.id, input.intent.id))

			await this.ensureWalletTx(tx, input.userId)
			const before = await this.loadWalletStateTx(tx, input.userId)
			const combinedPhp = amountPhp + before.residualPhp
			const { tokens, residualPhp } = splitPhpIntoTokensAndResidual(combinedPhp, rate)
			const applied = applyTokenCreditAgainstDebt({
				availableTokens: before.availableTokens,
				tokenDebt: before.tokenDebt,
				creditTokens: tokens,
			})

			await tx
				.update(clientTokenWallets)
				.set({
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
					residualPhp,
					updatedAt: now,
				})
				.where(eq(clientTokenWallets.userId, input.userId))

			await tx.insert(clientTokenLedger).values({
				userId: input.userId,
				amountTokens: tokens,
				balanceAfterTokens: applied.availableTokens,
				entryType: "cancel_credit",
				paymentIntentId: input.intent.id,
				appointmentId: input.appointmentId,
				metadata: {
					cancelledBy: input.cancelledBy,
					reason: input.reason.slice(0, 500),
					amountPhp,
					phpPerToken: rate,
					tokensCredited: tokens,
					residualPhpAfter: residualPhp,
					debtRepaid: applied.debtRepaid,
				},
				createdAt: now,
			})
			if (applied.debtRepaid > 0) {
				await tx.insert(clientTokenLedger).values({
					userId: input.userId,
					amountTokens: 0,
					balanceAfterTokens: applied.availableTokens,
					entryType: "debt_repay",
					metadata: {
						debtRepaid: applied.debtRepaid,
						fromCancelCreditIntentId: input.intent.id,
						tokenDebtAfter: applied.tokenDebt,
					},
					createdAt: now,
				})
			}

			return {
				creditedPhp: amountPhp,
				creditedTokens: tokens,
				availableTokens: applied.availableTokens,
			}
		})
	}

	async tokenAppliedPhpForAppointment(appointmentId: string): Promise<number> {
		const rows = await db
			.select({
				amountTokens: clientTokenLedger.amountTokens,
				entryType: clientTokenLedger.entryType,
				metadata: clientTokenLedger.metadata,
			})
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.appointmentId, appointmentId),
					inArray(clientTokenLedger.entryType, ["quote_apply", "quote_apply_reversal"])
				)
			)
		let applied = 0
		for (const r of rows) {
			const meta =
				r.metadata && typeof r.metadata === "object"
					? (r.metadata as Record<string, unknown>)
					: {}
			const php =
				typeof meta.appliedPhp === "number"
					? Math.floor(meta.appliedPhp)
					: Math.abs(r.amountTokens) * CLIENT_TOKEN_PHP_PER_TOKEN
			if (r.entryType === "quote_apply") applied += Math.abs(php)
			else applied -= Math.abs(php)
		}
		return Math.max(0, applied)
	}

	async availableCreditPhp(userId: string): Promise<number> {
		await db.transaction(async tx => {
			await this.ensureWalletTx(tx, userId)
		})
		const wallet = await this.loadWalletState(userId)
		const rate = phpPerTokenForRole(await this.resolvePayerRole(userId))
		return phpFromTokens(wallet.availableTokens, rate) + wallet.residualPhp
	}

	async restoreQuoteApplyOnCancel(input: {
		userId: string
		appointmentId: string
		cancelledBy: "client" | "enp"
	}): Promise<number> {
		const rate = CLIENT_TOKEN_PHP_PER_TOKEN
		return db.transaction(async tx => {
			const applies = await tx
				.select()
				.from(clientTokenLedger)
				.where(
					and(
						eq(clientTokenLedger.userId, input.userId),
						eq(clientTokenLedger.appointmentId, input.appointmentId),
						eq(clientTokenLedger.entryType, "quote_apply")
					)
				)
				.orderBy(asc(clientTokenLedger.createdAt))

			if (applies.length === 0) return 0

			const alreadyReversed = await tx
				.select({ id: clientTokenLedger.id, metadata: clientTokenLedger.metadata })
				.from(clientTokenLedger)
				.where(
					and(
						eq(clientTokenLedger.userId, input.userId),
						eq(clientTokenLedger.appointmentId, input.appointmentId),
						eq(clientTokenLedger.entryType, "quote_apply_reversal")
					)
				)
			const reversedApplyIds = new Set(
				alreadyReversed
					.map(r => {
						const meta =
							r.metadata && typeof r.metadata === "object"
								? (r.metadata as Record<string, unknown>)
								: {}
						return typeof meta.sourceLedgerId === "string" ? meta.sourceLedgerId : null
					})
					.filter((id): id is string => Boolean(id))
			)

			await this.ensureWalletTx(tx, input.userId)
			let restoredPhp = 0
			for (const apply of applies) {
				if (reversedApplyIds.has(apply.id)) continue
				const meta =
					apply.metadata && typeof apply.metadata === "object"
						? (apply.metadata as Record<string, unknown>)
						: {}
				const takePhp =
					typeof meta.appliedPhp === "number"
						? Math.abs(Math.floor(meta.appliedPhp))
						: Math.abs(apply.amountTokens) * rate
				if (takePhp <= 0) continue

				const before = await this.loadWalletStateTx(tx, input.userId)
				const combined = takePhp + before.residualPhp
				const { tokens, residualPhp } = splitPhpIntoTokensAndResidual(combined, rate)
				const availableTokens = before.availableTokens + tokens
				const now = new Date()
				await tx
					.update(clientTokenWallets)
					.set({
						availableTokens,
						residualPhp,
						updatedAt: now,
					})
					.where(eq(clientTokenWallets.userId, input.userId))

				await tx.insert(clientTokenLedger).values({
					userId: input.userId,
					amountTokens: tokens,
					balanceAfterTokens: availableTokens,
					entryType: "quote_apply_reversal",
					appointmentId: input.appointmentId,
					metadata: {
						sourceLedgerId: apply.id,
						appliedPhp: takePhp,
						cancelledBy: input.cancelledBy,
						phpPerToken: rate,
						residualPhpAfter: residualPhp,
					},
					createdAt: now,
				})
				restoredPhp += takePhp
			}
			return restoredPhp
		})
	}

	async applyToQuote(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string },
		opts?: { quoteTotalPhp?: number }
	): Promise<TokenApplyToQuoteResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", {
				message: `Appointment ${input.appointmentId} not found`,
			})
		}
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client can apply token credit to this quote",
			})
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Token credit can only be applied while a booking quote is awaiting payment",
			})
		}

		const alreadyApplied =
			(await this.wallet.walletAppliedPhpForAppointment(row.id)) +
			(await this.tokenAppliedPhpForAppointment(row.id))
		const quoteTotal =
			typeof opts?.quoteTotalPhp === "number" && opts.quoteTotalPhp > 0
				? Math.floor(opts.quoteTotalPhp)
				: await this.resolveQuoteTotalPhp(row.id)
		if (quoteTotal <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "No session fees are set on this quote" })
		}
		const remainingDueBefore = Math.max(0, quoteTotal - alreadyApplied)
		if (remainingDueBefore <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "This quote is already fully covered" })
		}

		const rate = CLIENT_TOKEN_PHP_PER_TOKEN
		const before = await this.loadWalletState(ctx.userId)
		const creditPhp = phpFromTokens(before.availableTokens, rate) + before.residualPhp
		if (creditPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Token credit balance is empty" })
		}

		const applyPhp = Math.min(creditPhp, remainingDueBefore)
		const allocated = allocateTokenCreditPhp({
			availableTokens: before.availableTokens,
			residualPhp: before.residualPhp,
			applyPhp,
			rate,
		})
		if (allocated.appliedPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Could not apply token credit to this quote" })
		}

		const now = new Date()
		await db.transaction(async tx => {
			await this.ensureWalletTx(tx, ctx.userId!)
			await tx
				.update(clientTokenWallets)
				.set({
					availableTokens: allocated.availableTokens,
					residualPhp: allocated.residualPhp,
					updatedAt: now,
				})
				.where(eq(clientTokenWallets.userId, ctx.userId!))

			await tx.insert(clientTokenLedger).values({
				userId: ctx.userId!,
				amountTokens: -allocated.tokensDebited,
				balanceAfterTokens: allocated.availableTokens,
				entryType: "quote_apply",
				appointmentId: row.id,
				metadata: {
					appliedPhp: allocated.appliedPhp,
					tokensDebited: allocated.tokensDebited,
					phpPerToken: rate,
					quoteTotalPhp: quoteTotal,
					residualPhpAfter: allocated.residualPhp,
				},
				createdAt: now,
			})
		})

		const remainingDuePhp = remainingDueBefore - allocated.appliedPhp
		let appointmentStatus: string = row.status
		let fullyCovered = false

		if (remainingDuePhp > 0) {
			await db
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: new Date() })
				.where(
					and(
						eq(paymentIntents.appointmentId, row.id),
						eq(paymentIntents.purpose, "meeting_session"),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)
		}

		if (remainingDuePhp <= 0) {
			fullyCovered = true
			await tryConfirmAppointmentAfterOnlineBookingPayment(row.id, (clientId, enpId) => {
				const payload = { appointmentId: row.id, status: "confirmed" as const }
				this.events.emitToUser(clientId, "appointments:updated", payload)
				if (enpId !== clientId) {
					this.events.emitToUser(enpId, "appointments:updated", payload)
				}
			})
			await this.wallet.collectPendingCancellationFeeDebts({
				clientUserId: row.clientUserId,
				collectedOnAppointmentId: row.id,
			})
			await tryFinalizeDocumentReviewAfterQuotePayment(row.id, (clientId, enpId, payload) => {
				this.events.emitToUser(clientId, "document-review:updated", payload)
				if (enpId && enpId !== clientId) {
					this.events.emitToUser(enpId, "document-review:updated", payload)
				}
			})
			const [updated] = await db
				.select({ status: appointments.status })
				.from(appointments)
				.where(eq(appointments.id, row.id))
				.limit(1)
			appointmentStatus = updated?.status ?? "confirmed"
		}

		const refreshPayload = { appointmentId: row.id, status: "refresh" as const }
		this.events.emitToUser(row.clientUserId, "appointments:payment-updated", refreshPayload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:payment-updated", refreshPayload)
		}

		const after = await this.loadWalletState(ctx.userId)
		return {
			appliedPhp: allocated.appliedPhp,
			appliedTokens: allocated.tokensDebited,
			remainingDuePhp,
			availableTokens: after.availableTokens,
			availableCreditPhp: phpFromTokens(after.availableTokens, rate) + after.residualPhp,
			fullyCovered,
			appointmentId: row.id,
			appointmentStatus,
		}
	}

	async removeFromQuote(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string }
	): Promise<TokenRemoveFromQuoteResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", {
				message: `Appointment ${input.appointmentId} not found`,
			})
		}
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client can remove token credit from this quote",
			})
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Token credit can only be removed while a booking quote is awaiting payment",
			})
		}

		const restoredPhp = await this.restoreQuoteApplyOnCancel({
			userId: ctx.userId,
			appointmentId: row.id,
			cancelledBy: "client",
		})
		if (restoredPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No token credit is applied to this quote",
			})
		}

		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: new Date() })
			.where(
				and(
					eq(paymentIntents.appointmentId, row.id),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const quoteTotal = await this.resolveQuoteTotalPhp(row.id)
		const after = await this.loadWalletState(ctx.userId)
		const rate = CLIENT_TOKEN_PHP_PER_TOKEN

		const payload = { appointmentId: row.id, status: "refresh" as const }
		this.events.emitToUser(row.clientUserId, "appointments:payment-updated", payload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:payment-updated", payload)
		}

		return {
			restoredPhp,
			availableTokens: after.availableTokens,
			availableCreditPhp: phpFromTokens(after.availableTokens, rate) + after.residualPhp,
			amountDuePhp: quoteTotal,
			appointmentId: row.id,
		}
	}

	/**
	 * One-time migration: move client QLegal Wallet PHP balances into tokens.
	 */
	async migrateClientWalletsToTokens(): Promise<{ usersMigrated: number; tokensCredited: number }> {
		const { clientWallets, clientWalletLedger } = await import("@repo/db/schema")
		const rate = CLIENT_TOKEN_PHP_PER_TOKEN
		const wallets = await db.select().from(clientWallets)
		let usersMigrated = 0
		let tokensCredited = 0

		for (const w of wallets) {
			const php = Math.max(0, Math.floor(w.availableBalancePhp ?? 0))
			if (php <= 0) continue

			await db.transaction(async tx => {
				const already = await tx
					.select({ id: clientTokenLedger.id })
					.from(clientTokenLedger)
					.where(
						and(
							eq(clientTokenLedger.userId, w.userId),
							eq(clientTokenLedger.entryType, "wallet_migration")
						)
					)
					.limit(1)
				if (already[0]) return

				await this.ensureWalletTx(tx, w.userId)
				const before = await this.loadWalletStateTx(tx, w.userId)
				const combined = php + before.residualPhp
				const { tokens, residualPhp } = splitPhpIntoTokensAndResidual(combined, rate)
				const applied = applyTokenCreditAgainstDebt({
					availableTokens: before.availableTokens,
					tokenDebt: before.tokenDebt,
					creditTokens: tokens,
				})
				const now = new Date()
				await tx
					.update(clientTokenWallets)
					.set({
						availableTokens: applied.availableTokens,
						tokenDebt: applied.tokenDebt,
						residualPhp,
						updatedAt: now,
					})
					.where(eq(clientTokenWallets.userId, w.userId))

				await tx.insert(clientTokenLedger).values({
					userId: w.userId,
					amountTokens: tokens,
					balanceAfterTokens: applied.availableTokens,
					entryType: "wallet_migration",
					metadata: {
						migratedPhp: php,
						phpPerToken: rate,
						residualPhpAfter: residualPhp,
					},
					createdAt: now,
				})

				await tx
					.update(clientWallets)
					.set({ availableBalancePhp: 0, updatedAt: now })
					.where(eq(clientWallets.userId, w.userId))

				/** Clear refundable remainders so wallet refund FIFO cannot double-spend after migration. */
				await tx
					.update(clientWalletLedger)
					.set({ remainingPhp: 0 })
					.where(
						and(
							eq(clientWalletLedger.userId, w.userId),
							inArray(clientWalletLedger.entryType, ["cancel_credit", "migration"])
						)
					)

				await tx.insert(clientWalletLedger).values({
					userId: w.userId,
					amountPhp: -php,
					balanceAfterPhp: 0,
					remainingPhp: null,
					entryType: "migration",
					metadata: { migratedToTokens: true, tokensCredited: tokens },
					createdAt: now,
				})

				usersMigrated += 1
				tokensCredited += tokens
			})
		}

		return { usersMigrated, tokensCredited }
	}

	private async resolveQuoteTotalPhp(appointmentId: string): Promise<number> {
		const notarialFeePhp = await resolveMeetingSessionFeeTotal(appointmentId)
		const breakdownTotal = computeMeetingPaymentBreakdown(notarialFeePhp).totalPhp
		const [row] = await db
			.select({ clientUserId: appointments.clientUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const outstanding = row?.clientUserId
			? await this.wallet.sumPendingCancellationFeePhp(row.clientUserId)
			: 0
		return breakdownTotal + outstanding
	}

	private async loadBalance(userId: string): Promise<TokenBalance> {
		const wallet = await this.loadWalletState(userId)
		const payerRole = await this.resolvePayerRole(userId)
		const phpPerToken = phpPerTokenForRole(payerRole)
		const availableCreditPhp =
			phpFromTokens(wallet.availableTokens, phpPerToken) + wallet.residualPhp
		const ledgerRows = await db
			.select()
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.userId, userId))
			.orderBy(desc(clientTokenLedger.createdAt))
			.limit(500)
		const recent = ledgerRows.slice(0, 20)

		const resolved = resolveOutstandingTokenDebts(
			ledgerRows.map(row => ({
				id: row.id,
				entryType: row.entryType,
				appointmentId: row.appointmentId,
				createdAt: row.createdAt,
				metadata: row.metadata ?? null,
			})),
			wallet.tokenDebt
		)

		const appointmentIds = [
			...new Set(
				resolved
					.map(d => d.appointmentId)
					.filter((id): id is string => typeof id === "string" && id.length > 0)
			),
		]
		const titleById = new Map<string, string>()
		if (appointmentIds.length > 0) {
			const aptRows = await db
				.select({ id: appointments.id, title: appointments.title })
				.from(appointments)
				.where(inArray(appointments.id, appointmentIds))
			for (const apt of aptRows) {
				titleById.set(apt.id, apt.title)
			}
		}

		const outstandingDebts = resolved.map(d => ({
			ledgerId: d.ledgerId,
			entryType: d.entryType as TokenBalance["outstandingDebts"][number]["entryType"],
			amountTokens: d.amountTokens,
			originalAmountTokens: d.originalAmountTokens,
			appointmentId: d.appointmentId,
			appointmentTitle: d.appointmentId ? (titleById.get(d.appointmentId) ?? null) : null,
			createdAt: d.createdAt,
			label: outstandingDebtLabel(d.entryType),
		}))

		const [walletRow] = await db
			.select({ updatedAt: clientTokenWallets.updatedAt })
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		return {
			availableTokens: wallet.availableTokens,
			tokenDebt: wallet.tokenDebt,
			residualPhp: wallet.residualPhp,
			phpPerToken,
			payerRole,
			availableCreditPhp,
			outstandingDebts: wallet.tokenDebt > 0 ? outstandingDebts : [],
			recentLedger: recent.map(shapeLedger),
			updatedAt: walletRow?.updatedAt?.toISOString(),
		}
	}

	private async loadWalletState(userId: string): Promise<{
		availableTokens: number
		tokenDebt: number
		residualPhp: number
	}> {
		const [row] = await db
			.select({
				availableTokens: clientTokenWallets.availableTokens,
				tokenDebt: clientTokenWallets.tokenDebt,
				residualPhp: clientTokenWallets.residualPhp,
			})
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		return {
			availableTokens: row?.availableTokens ?? 0,
			tokenDebt: row?.tokenDebt ?? 0,
			residualPhp: row?.residualPhp ?? 0,
		}
	}

	private async loadWalletStateTx(
		tx: DbTx,
		userId: string
	): Promise<{ availableTokens: number; tokenDebt: number; residualPhp: number }> {
		const [row] = await tx
			.select({
				availableTokens: clientTokenWallets.availableTokens,
				tokenDebt: clientTokenWallets.tokenDebt,
				residualPhp: clientTokenWallets.residualPhp,
			})
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		return {
			availableTokens: row?.availableTokens ?? 0,
			tokenDebt: row?.tokenDebt ?? 0,
			residualPhp: row?.residualPhp ?? 0,
		}
	}

	private async ensureWalletTx(tx: DbTx, userId: string): Promise<void> {
		const inserted = await tx
			.insert(clientTokenWallets)
			.values({
				userId,
				availableTokens: TOKEN_SIGNUP_BONUS,
				tokenDebt: 0,
				residualPhp: 0,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing()
			.returning({ userId: clientTokenWallets.userId })

		if (inserted.length === 0) return

		await tx.insert(clientTokenLedger).values({
			userId,
			amountTokens: TOKEN_SIGNUP_BONUS,
			balanceAfterTokens: TOKEN_SIGNUP_BONUS,
			entryType: "signup_bonus",
			metadata: { reason: "new_user_welcome", tokens: TOKEN_SIGNUP_BONUS },
		})
	}

	async resolvePayerRole(userId: string): Promise<TokenPayerRole> {
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		return enp ? "enp" : "client"
	}

	private phpPerTokenFromIntentMeta(intent: PaymentIntentRow): number | null {
		const meta =
			intent.metadata && typeof intent.metadata === "object"
				? (intent.metadata as Record<string, unknown>)
				: {}
		const n = typeof meta.phpPerToken === "number" ? meta.phpPerToken : Number(meta.phpPerToken)
		return Number.isFinite(n) && n > 0 ? Math.floor(n) : null
	}
}
