import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, inArray, isNotNull } from "drizzle-orm"

import type {
	CreateTokenPurchaseResult,
	MeetingPaymentBrands,
	SessionTokenChargePreview,
	TokenBalance,
	TokenLedgerEntry,
	TokenPurchaseStatus,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientTokenLedger,
	clientTokenWallets,
	meetingSignatureRequests,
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
import {
	extractTlpeTransactionIdFromCheckoutUrl,
	resolveTlpeCheckoutExternalId,
} from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { EventsService } from "@/modules/v1/events/events.service"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"

import {
	applySessionTokenDebit,
	applyTokenCreditAgainstDebt,
	computeSessionTokenCharge,
	isValidTokenPurchaseAmountPhp,
	shouldCreditTokenPurchase,
	TOKEN_PHP_PER_TOKEN,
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
		appointmentId: row.appointmentId,
		hypervergeTransactionId: row.hypervergeTransactionId,
		metadata: row.metadata ?? null,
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
		await this.syncPendingPurchasesForUser(ctx.userId)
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
		if (!isValidTokenPurchaseAmountPhp(amountPhp)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Amount must be a multiple of ₱${TOKEN_PHP_PER_TOKEN} between ₱${TOKEN_PURCHASE_MIN_PHP} and ₱${TOKEN_PURCHASE_MAX_PHP.toLocaleString("en-PH")}`,
			})
		}
		const tokensToCredit = tokensToCreditFromPurchaseAmount(amountPhp)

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
		const tokensToCredit = tokensToCreditFromPurchaseAmount(amountPhp)
		const balance =
			row.status === "succeeded" ? await this.loadBalance(ctx.userId) : null

		return {
			paymentIntentId: row.id,
			status: row.status,
			paid: row.status === "succeeded",
			amountPhp,
			tokensToCredit,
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
		const tokensToCredit = tokensToCreditFromPurchaseAmount(Number(intent.amount))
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
							phpPerToken: TOKEN_PHP_PER_TOKEN,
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
	 * Live estimate of ENP session token debit for the appointment (same formula as end charge).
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
		if (row.enpUserId !== ctx.userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can view session token charges",
			})
		}

		const computed = await this.computeSessionChargeInputs(appointmentId, row)
		const wallet = await this.loadWalletState(row.enpUserId)
		return {
			appointmentId,
			livenessTokens: computed.charge.livenessTokens,
			documentTokens: computed.charge.documentTokens,
			totalTokens: computed.charge.totalTokens,
			participantCount: computed.participantCount,
			documentCount: computed.documentCount,
			alreadyCharged: computed.alreadyCharged,
			availableTokens: wallet.availableTokens,
			tokenDebt: wallet.tokenDebt,
		}
	}

	/**
	 * Debit ENP for liveness (1 token × unique people) + documents (1 × docs) when session ends.
	 * Shortfall increases token_debt; idempotent per appointmentId.
	 */
	async chargeEnpTokensForCompletedSession(appointmentId: string): Promise<{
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
		if (computed.alreadyCharged) {
			const wallet = await this.loadWalletState(row.enpUserId)
			return { charged: false, totalTokens: 0, ...wallet }
		}

		const { charge, participantIds, documentCount } = computed
		if (charge.totalTokens <= 0) {
			return { charged: false, totalTokens: 0, ...(await this.loadWalletState(row.enpUserId)) }
		}

		try {
			const result = await db.transaction(async tx => {
				const [dup] = await tx
					.select({ id: clientTokenLedger.id })
					.from(clientTokenLedger)
					.where(eq(clientTokenLedger.appointmentId, appointmentId))
					.limit(1)
				if (dup) {
					const wallet = await this.loadWalletStateTx(tx, row.enpUserId)
					return { charged: false, totalTokens: charge.totalTokens, ...wallet }
				}

				await this.ensureWalletTx(tx, row.enpUserId)
				const before = await this.loadWalletStateTx(tx, row.enpUserId)
				const applied = applySessionTokenDebit({
					availableTokens: before.availableTokens,
					tokenDebt: before.tokenDebt,
					chargeTokens: charge.totalTokens,
				})
				const now = new Date()

				await tx
					.update(clientTokenWallets)
					.set({
						availableTokens: applied.availableTokens,
						tokenDebt: applied.tokenDebt,
						updatedAt: now,
					})
					.where(eq(clientTokenWallets.userId, row.enpUserId))

				await tx.insert(clientTokenLedger).values({
					userId: row.enpUserId,
					amountTokens: -charge.totalTokens,
					balanceAfterTokens: applied.availableTokens,
					entryType: "session_fee" satisfies ClientTokenLedgerEntryType,
					appointmentId,
					metadata: {
						livenessTokens: charge.livenessTokens,
						documentTokens: charge.documentTokens,
						participantCount: participantIds.size,
						participantUserIds: [...participantIds],
						documentCount,
						debitedFromBalance: applied.debitedFromBalance,
						addedToDebt: applied.addedToDebt,
						tokenDebtAfter: applied.tokenDebt,
					},
					createdAt: now,
				})

				return {
					charged: true,
					totalTokens: charge.totalTokens,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
				}
			})

			if (result.charged) {
				this.emitBalance(row.enpUserId, result.availableTokens, result.tokenDebt, {
					appointmentId,
				})
			}
			return result
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("client_token_ledger_appointment_uidx") || msg.includes("unique")) {
				return {
					charged: false,
					totalTokens: charge.totalTokens,
					...(await this.loadWalletState(row.enpUserId)),
				}
			}
			throw e
		}
	}

	private async computeSessionChargeInputs(
		appointmentId: string,
		row: { enpUserId: string; clientUserId: string }
	): Promise<{
		alreadyCharged: boolean
		participantIds: Set<string>
		participantCount: number
		documentCount: number
		charge: { livenessTokens: number; documentTokens: number; totalTokens: number }
	}> {
		const [existing] = await db
			.select({ id: clientTokenLedger.id })
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.appointmentId, appointmentId))
			.limit(1)

		const signerRows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					isNotNull(meetingSignatureRequests.signerUserId),
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness", "notary"])
				)
			)

		const participantIds = new Set<string>()
		participantIds.add(row.enpUserId)
		participantIds.add(row.clientUserId)
		for (const s of signerRows) {
			if (s.signerUserId) participantIds.add(s.signerUserId)
		}

		const [docCountRow] = await db
			.select({ n: count() })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))
		const documentCount = Number(docCountRow?.n ?? 0)
		const charge = computeSessionTokenCharge({
			participantCount: participantIds.size,
			documentCount,
		})

		return {
			alreadyCharged: Boolean(existing),
			participantIds,
			participantCount: participantIds.size,
			documentCount,
			charge,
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
			(intent.externalId === gatewayId || Boolean(intent.externalId && intent.externalId !== intent.id))
		if (already) return intent

		const [updated] = await db
			.update(paymentIntents)
			.set({
				...( !intent.externalId || intent.externalId === intent.id
					? { externalId: gatewayId }
					: {}),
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

	private async loadBalance(userId: string): Promise<TokenBalance> {
		const wallet = await this.loadWalletState(userId)
		const recent = await db
			.select()
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.userId, userId))
			.orderBy(desc(clientTokenLedger.createdAt))
			.limit(20)
		const [walletRow] = await db
			.select({ updatedAt: clientTokenWallets.updatedAt })
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		return {
			availableTokens: wallet.availableTokens,
			tokenDebt: wallet.tokenDebt,
			recentLedger: recent.map(shapeLedger),
			updatedAt: walletRow?.updatedAt?.toISOString(),
		}
	}

	private async loadWalletState(
		userId: string
	): Promise<{ availableTokens: number; tokenDebt: number }> {
		const [row] = await db
			.select({
				availableTokens: clientTokenWallets.availableTokens,
				tokenDebt: clientTokenWallets.tokenDebt,
			})
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		return {
			availableTokens: row?.availableTokens ?? 0,
			tokenDebt: row?.tokenDebt ?? 0,
		}
	}

	private async loadWalletStateTx(
		tx: DbTx,
		userId: string
	): Promise<{ availableTokens: number; tokenDebt: number }> {
		const [row] = await tx
			.select({
				availableTokens: clientTokenWallets.availableTokens,
				tokenDebt: clientTokenWallets.tokenDebt,
			})
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, userId))
			.limit(1)
		return {
			availableTokens: row?.availableTokens ?? 0,
			tokenDebt: row?.tokenDebt ?? 0,
		}
	}

	private async ensureWalletTx(tx: DbTx, userId: string): Promise<void> {
		await tx
			.insert(clientTokenWallets)
			.values({
				userId,
				availableTokens: 0,
				tokenDebt: 0,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing()
	}
}
