import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray } from "drizzle-orm"

import type {
	CreateCtcPaymentResult,
	CtcPaymentStatus,
	MeetingPaymentBrands,
	PayCtcFromWalletResult,
} from "@repo/contracts"
import { enbAccessRequests, paymentIntents, users } from "@repo/db/schema"

import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeSignedCtcPaymentCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import { resolveTlpeCheckoutExternalId } from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured, tlpeDevTestSimulateEnabled } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"
import { computeMeetingPaymentBreakdown } from "@/modules/v1/appointments/lib/meeting-payment-breakdown"
import { EventsService } from "@/modules/v1/events/events.service"
import {
	buildPaymentCaptureUpdate,
	settlementFieldsForApi,
} from "@/modules/v1/payments/lib/payment-settlement"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"
import {
	esnappedIntentMetadata,
	esnappedInvoiceSummary,
	QuoteEinvoiceService,
} from "@/modules/v1/quote-einvoice/quote-einvoice.service"
import { WalletService } from "@/modules/v1/wallet/wallet.service"

@Injectable()
export class CtcPaymentService {
	private readonly log = new Logger(CtcPaymentService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService,
		private readonly wallet: WalletService,
		private readonly quoteEinvoice: QuoteEinvoiceService
	) {}

	private assertQuotePaymentNotEinvoiced(): void {
		if (this.quoteEinvoice.isEnabled()) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Certified true copy fees are paid through the e-invoice emailed to you. Check your email or refresh the payment status.",
			})
		}
	}

	private resolveCtcFees(baseFeePhp: number, paymentBrandLabel?: string | null) {
		const fee = Math.max(1, Math.floor(baseFeePhp))
		const breakdown = computeMeetingPaymentBreakdown(fee, { paymentBrandLabel })
		return { baseFeePhp: fee, breakdown }
	}

	private quotedBaseFeePhp(row: typeof enbAccessRequests.$inferSelect): number | null {
		const quoted = row.quotedFeePhp
		if (typeof quoted === "number" && Number.isFinite(quoted) && quoted > 0) {
			return Math.floor(quoted)
		}
		return null
	}

	private paymentMetadata(row: typeof paymentIntents.$inferSelect): {
		qrCode: string | null
		checkoutUrl: string | null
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
			qrCode: qrCode ?? checkoutUrl,
			checkoutUrl,
			paymentBrandLabel,
		}
	}

	private shapeStatus(
		requestId: string,
		intent: typeof paymentIntents.$inferSelect | null,
		opts?: {
			previewBrandLabel?: string | null
			quotedFeePhp?: number | null
			quotePending?: boolean
			walletBalancePhp?: number | null
			paymentProvider?: "tlpe" | "wallet" | "esnapped" | null
		}
	): CtcPaymentStatus {
		const meta = intent ? this.paymentMetadata(intent) : null
		const paymentBrandLabel = opts?.previewBrandLabel ?? meta?.paymentBrandLabel ?? null
		const quotePending = Boolean(opts?.quotePending)
		const quotedFeePhp = opts?.quotedFeePhp ?? null
		const baseFee = quotedFeePhp ?? Math.max(1, Math.floor(env.CTC_FEE_PHP))
		const esnappedPricing =
			intent?.provider === "esnapped" || (!intent && this.quoteEinvoice.isEnabled())
		const esnappedBreakdown =
			intent?.provider === "esnapped" ? esnappedIntentMetadata(intent).feeBreakdown : undefined
		const useWalletPricing =
			!esnappedPricing &&
			(opts?.paymentProvider === "wallet" ||
				intent?.provider === "wallet" ||
				(!intent && !opts?.previewBrandLabel))
		const { breakdown } = esnappedBreakdown
			? { breakdown: esnappedBreakdown }
			: useWalletPricing
				? {
						breakdown: {
							notarialFeePhp: baseFee,
							qreditsConsumed: 0,
							qreditsFeePhp: 0,
							convenienceFeePhp: 0,
							processingFeePhp: 0,
							vatPhp: 0,
							totalPhp: baseFee,
						},
					}
				: this.resolveCtcFees(baseFee, paymentBrandLabel)
		const paid = intent?.status === "succeeded"
		const emptyBreakdown = {
			notarialFeePhp: 0,
			qreditsConsumed: 0,
			qreditsFeePhp: 0,
			convenienceFeePhp: 0,
			processingFeePhp: 0,
			vatPhp: 0,
			totalPhp: 0,
		}
		const providerFromIntent =
			intent?.provider === "wallet" ||
			intent?.provider === "tlpe" ||
			intent?.provider === "esnapped"
				? intent.provider
				: null
		return {
			requestId,
			required: true,
			quotePending,
			quotedFeePhp,
			walletBalancePhp:
				typeof opts?.walletBalancePhp === "number" ? Math.max(0, opts.walletBalancePhp) : undefined,
			totalFeePhp: quotePending ? 0 : breakdown.totalPhp,
			breakdown: quotePending ? emptyBreakdown : breakdown,
			paid,
			paymentIntentId: intent?.id ?? null,
			status: intent?.status ?? null,
			qrCode: meta?.qrCode ?? null,
			checkoutUrl: meta?.checkoutUrl ?? null,
			paymentProvider: opts?.paymentProvider ?? providerFromIntent ?? undefined,
			einvoice: esnappedInvoiceSummary(intent),
			einvoiceEnabled: this.quoteEinvoice.isEnabled() || undefined,
			tlpeTestMode: tlpeDevTestSimulateEnabled(),
			selectedPaymentBrand: meta?.paymentBrandLabel ?? null,
			...settlementFieldsForApi(intent),
		}
	}

	private statusOptsForRequest(request: typeof enbAccessRequests.$inferSelect) {
		const quotedFeePhp = this.quotedBaseFeePhp(request)
		return {
			quotedFeePhp,
			quotePending: quotedFeePhp == null,
		}
	}

	private async loadClientCtcRequest(requestId: string, clientUserId: string) {
		const [row] = await db
			.select()
			.from(enbAccessRequests)
			.where(eq(enbAccessRequests.id, requestId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: "Certified true copy request not found" })
		}
		if (!row.certifiedTrueCopy) {
			throw new ORPCError("BAD_REQUEST", { message: "This request is not a certified true copy" })
		}
		if (row.requesterUserId !== clientUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the requesting client can manage CTC payment",
			})
		}
		if (row.outcome === "refused") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Payment is not available for refused certified true copy requests",
			})
		}
		return row
	}

	private async findSucceededIntent(requestId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, requestId),
					eq(paymentIntents.purpose, "ctc_request"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.orderBy(desc(paymentIntents.paidAt))
			.limit(1)
		return row ?? null
	}

	private async findActiveIntent(requestId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, requestId),
					eq(paymentIntents.purpose, "ctc_request"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	private emitPaymentUpdated(requestId: string, clientUserId: string, enpUserId: string) {
		const payload = { requestId, status: "succeeded" as const }
		this.events.emitToUser(clientUserId, "signed:ctc-payment-updated", payload)
		if (enpUserId !== clientUserId) {
			this.events.emitToUser(enpUserId, "signed:ctc-payment-updated", payload)
		}
	}

	private async markSucceeded(
		intent: typeof paymentIntents.$inferSelect,
		clientUserId: string,
		enpUserId: string,
		externalId?: string
	): Promise<typeof paymentIntents.$inferSelect> {
		if (intent.status === "succeeded") return intent
		const now = new Date()
		const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
		const [updated] = await db
			.update(paymentIntents)
			.set({
				...capture,
				...(externalId && (!intent.externalId || intent.externalId === intent.id)
					? { externalId }
					: {}),
			})
			.where(eq(paymentIntents.id, intent.id))
			.returning()
		const finalRow = updated ?? intent
		if (finalRow.enbAccessRequestId) {
			await db
				.update(enbAccessRequests)
				.set({ paymentIntentId: finalRow.id, updatedAt: now })
				.where(eq(enbAccessRequests.id, finalRow.enbAccessRequestId))
			this.emitPaymentUpdated(finalRow.enbAccessRequestId, clientUserId, enpUserId)
		}
		return finalRow
	}

	private async trySyncFromTlpe(
		intent: typeof paymentIntents.$inferSelect,
		clientUserId: string,
		enpUserId: string
	): Promise<typeof paymentIntents.$inferSelect | null> {
		if (!this.tlpe.isConfigured()) return null

		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			log: this.log,
			logLabel: "TLPE CTC sync failed",
		})
		if (!remote?.paid) return null

		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId: remote.transactionId,
				merchantReferenceId: remote.merchantReferenceId,
				amountPhp: remote.amountPhp,
			},
			actorUserId: clientUserId,
			source: "ctc.trySyncFromTlpe",
		})
		if (!owned) return null

		return this.markSucceeded(intent, clientUserId, enpUserId, remote.transactionId)
	}

	private async trySyncFromEsnapped(
		intent: typeof paymentIntents.$inferSelect,
		clientUserId: string,
		enpUserId: string
	): Promise<typeof paymentIntents.$inferSelect | null> {
		const polled = await this.quoteEinvoice.pollIntent(intent)
		if (!polled) return null
		if (!polled.paid) return polled.intent
		return this.markSucceeded(polled.intent, clientUserId, enpUserId)
	}

	private trySyncActiveIntent(
		intent: typeof paymentIntents.$inferSelect,
		clientUserId: string,
		enpUserId: string
	): Promise<typeof paymentIntents.$inferSelect | null> {
		if (intent.provider === "esnapped")
			return this.trySyncFromEsnapped(intent, clientUserId, enpUserId)
		if (intent.provider === "tlpe") return this.trySyncFromTlpe(intent, clientUserId, enpUserId)
		return Promise.resolve(null)
	}

	/**
	 * Success path for a paid e-Snapped CTC invoice (Billeroo redeem webhook or status poll).
	 * Idempotent; returns null when the intent is not an open esnapped CTC intent.
	 */
	async confirmEsnappedPayment(
		intentId: string
	): Promise<typeof paymentIntents.$inferSelect | null> {
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, intentId))
			.limit(1)
		if (!intent || intent.provider !== "esnapped" || intent.purpose !== "ctc_request") return null
		if (
			intent.status !== "pending" &&
			intent.status !== "processing" &&
			intent.status !== "succeeded"
		) {
			return null
		}
		if (!intent.enbAccessRequestId) return null
		const [request] = await db
			.select({ enpUserId: enbAccessRequests.enpUserId })
			.from(enbAccessRequests)
			.where(eq(enbAccessRequests.id, intent.enbAccessRequestId))
			.limit(1)
		if (!request) return null
		return this.markSucceeded(intent, intent.userId, request.enpUserId)
	}

	async syncPendingOnlinePaymentsForClient(clientUserId: string): Promise<void> {
		const esnappedOn = this.quoteEinvoice.isEnabled()
		if (!this.tlpe.isConfigured() && !esnappedOn) return

		const rows = await db
			.select({
				id: enbAccessRequests.id,
				enpUserId: enbAccessRequests.enpUserId,
			})
			.from(enbAccessRequests)
			.where(
				and(
					eq(enbAccessRequests.requesterUserId, clientUserId),
					...(esnappedOn ? [] : [eq(enbAccessRequests.requesterPaymentMethod, "online")]),
					eq(enbAccessRequests.outcome, "pending"),
					eq(enbAccessRequests.certifiedTrueCopy, true)
				)
			)

		for (const row of rows) {
			const succeeded = await this.findSucceededIntent(row.id)
			if (succeeded) continue
			const active = await this.findActiveIntent(row.id)
			if (!active) continue
			await this.trySyncActiveIntent(active, clientUserId, row.enpUserId)
		}
	}

	async getPaymentStatus(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const request = await this.loadClientCtcRequest(requestId, ctx.userId)
		const opts = this.statusOptsForRequest(request)
		let walletBalancePhp = 0
		try {
			if (ctx.activeSubOrgId) {
				walletBalancePhp = await this.wallet.loadAvailableBalancePhp(ctx.userId, ctx.activeSubOrgId)
			}
		} catch {
			walletBalancePhp = 0
		}
		const withWallet = { ...opts, walletBalancePhp }

		const succeeded = await this.findSucceededIntent(requestId)
		if (succeeded) return this.shapeStatus(requestId, succeeded, withWallet)

		let active = await this.findActiveIntent(requestId)
		if (
			!active &&
			!opts.quotePending &&
			request.outcome === "pending" &&
			this.quoteEinvoice.isEnabled()
		) {
			active = await this.quoteEinvoice.issueForCtc(requestId).catch(e => {
				this.log.warn(
					`e-Snapped CTC e-invoice issue on read failed for ${requestId}: ${e instanceof Error ? e.message : String(e)}`
				)
				return null
			})
		}
		if (active && (active.provider === "tlpe" || active.provider === "esnapped")) {
			const synced = await this.trySyncActiveIntent(
				active,
				request.requesterUserId!,
				request.enpUserId
			)
			return this.shapeStatus(requestId, synced ?? active, withWallet)
		}

		return this.shapeStatus(requestId, null, withWallet)
	}

	async payFromWallet(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<PayCtcFromWalletResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		this.assertQuotePaymentNotEinvoiced()
		const request = await this.loadClientCtcRequest(requestId, ctx.userId)
		const opts = this.statusOptsForRequest(request)

		if (opts.quotePending || opts.quotedFeePhp == null) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wait for your notary to send a certified true copy fee quote before paying",
			})
		}
		if (request.outcome !== "pending") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This certified true copy request is no longer awaiting payment",
			})
		}

		const existingPaid = await this.findSucceededIntent(requestId)
		if (existingPaid) {
			const balance = ctx.activeSubOrgId
				? await this.wallet.loadAvailableBalancePhp(ctx.userId, ctx.activeSubOrgId)
				: 0
			const shaped = this.shapeStatus(requestId, existingPaid, {
				...opts,
				walletBalancePhp: balance,
				paymentProvider: existingPaid.provider === "wallet" ? "wallet" : "tlpe",
			})
			return {
				...shaped,
				paymentIntentId: existingPaid.id,
				status: "succeeded",
				availableBalancePhp: balance,
			}
		}

		const workspaceSubOrgId = ctx.activeSubOrgId?.trim()
		if (!workspaceSubOrgId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Active workspace is required to pay from your QLegal Wallet",
			})
		}

		const feePhp = opts.quotedFeePhp
		const { paymentIntentId, availableBalancePhp } = await this.wallet.debitForCtcFee({
			userId: ctx.userId,
			workspaceSubOrgId,
			amountPhp: feePhp,
			enbAccessRequestId: requestId,
			appointmentId: request.appointmentId,
			description: `Certified true copy · ${request.requesterName}`,
		})

		const now = new Date()
		await db
			.update(enbAccessRequests)
			.set({ paymentIntentId, updatedAt: now })
			.where(eq(enbAccessRequests.id, requestId))

		this.emitPaymentUpdated(requestId, request.requesterUserId!, request.enpUserId)

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, paymentIntentId))
			.limit(1)

		const shaped = this.shapeStatus(requestId, intent ?? null, {
			...opts,
			walletBalancePhp: availableBalancePhp,
			paymentProvider: "wallet",
		})
		return {
			...shaped,
			paymentIntentId,
			status: "succeeded",
			availableBalancePhp,
		}
	}

	async listPaymentBrands(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<MeetingPaymentBrands> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.loadClientCtcRequest(requestId, ctx.userId)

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

	async createPayment(
		ctx: QlegalSessionContext | null,
		requestId: string,
		paymentOptionCode?: string
	): Promise<CreateCtcPaymentResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const request = await this.loadClientCtcRequest(requestId, ctx.userId)
		const opts = this.statusOptsForRequest(request)

		if (opts.quotePending || opts.quotedFeePhp == null) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wait for your notary to send a certified true copy fee quote before paying",
			})
		}

		const existingPaid = await this.findSucceededIntent(requestId)
		if (existingPaid) {
			const shaped = this.shapeStatus(requestId, existingPaid, opts)
			return { ...shaped, paymentIntentId: existingPaid.id, status: existingPaid.status }
		}
		this.assertQuotePaymentNotEinvoiced()

		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
		}

		const explicitPreference = paymentOptionCode?.trim() || undefined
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
		const paymentBrandLabel = tlpeResolvedOption?.value ?? explicitPreference ?? null
		const { breakdown } = this.resolveCtcFees(opts.quotedFeePhp, paymentBrandLabel)
		const now = new Date()

		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, requestId),
					eq(paymentIntents.purpose, "ctc_request"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const [clientUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, request.requesterUserId!))
			.limit(1)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: request.requesterUserId!,
				appointmentId: request.appointmentId,
				enbAccessRequestId: requestId,
				amount: breakdown.totalPhp,
				currency: "PHP",
				status: "pending",
				description: `Certified true copy · ${request.requesterName}`,
				purpose: "ctc_request",
				provider: "tlpe",
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create payment intent" })
		}

		await db
			.update(enbAccessRequests)
			.set({ paymentIntentId: intent.id, updatedAt: now })
			.where(eq(enbAccessRequests.id, requestId))

		try {
			const tlpeResult = await this.tlpe.createEasyPaymentLink({
				amountPhp: breakdown.totalPhp,
				transactionId: intent.id,
				description: `Certified true copy · ${request.requesterName}`,
				callbackUrl: tlpeSignedCtcPaymentCallbackUrl(requestId),
				customer: {
					email: clientUser?.email,
					name: clientUser?.name,
				},
				convenienceFixedFeePhp: breakdown.processingFeePhp,
				paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference,
			})

			const tlpeExternalId = resolveTlpeCheckoutExternalId(tlpeResult.tlpeTransactionId, intent.id)

			const [updated] = await db
				.update(paymentIntents)
				.set({
					...(tlpeExternalId ? { externalId: tlpeExternalId } : {}),
					status: "processing",
					metadata: {
						feeBreakdown: breakdown,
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
			const shaped = this.shapeStatus(requestId, finalRow, opts)
			return { ...shaped, paymentIntentId: finalRow.id, status: finalRow.status }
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

	async simulatePayment(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		if (!tlpeDevTestSimulateEnabled()) {
			throw new ORPCError("FORBIDDEN", {
				message: "CTC payment simulation is only available in development with TLPE test API",
			})
		}
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const request = await this.loadClientCtcRequest(requestId, ctx.userId)
		const opts = this.statusOptsForRequest(request)
		if (opts.quotePending || opts.quotedFeePhp == null) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wait for your notary to send a certified true copy fee quote before paying",
			})
		}

		const succeeded = await this.findSucceededIntent(requestId)
		if (succeeded) return this.shapeStatus(requestId, succeeded, opts)

		const now = new Date()
		const active = await this.findActiveIntent(requestId)
		const { breakdown } = this.resolveCtcFees(opts.quotedFeePhp)

		let finalIntent = active
		const capture = buildPaymentCaptureUpdate({ provider: "tlpe" })
		if (active) {
			const [updated] = await db
				.update(paymentIntents)
				.set({
					...capture,
					metadata: {
						...(typeof active.metadata === "object" && active.metadata
							? (active.metadata as Record<string, unknown>)
							: {}),
						feeBreakdown: breakdown,
						simulatedSandbox: true,
					},
				})
				.where(eq(paymentIntents.id, active.id))
				.returning()
			finalIntent = updated ?? active
		} else {
			const [intent] = await db
				.insert(paymentIntents)
				.values({
					userId: request.requesterUserId!,
					appointmentId: request.appointmentId,
					enbAccessRequestId: requestId,
					amount: breakdown.totalPhp,
					currency: "PHP",
					...capture,
					description: `Certified true copy · ${request.requesterName}`,
					purpose: "ctc_request",
					provider: "tlpe",
					metadata: { feeBreakdown: breakdown, simulatedSandbox: true },
					createdAt: now,
				})
				.returning()
			finalIntent = intent ?? null
			if (finalIntent) {
				await db
					.update(enbAccessRequests)
					.set({ paymentIntentId: finalIntent.id, updatedAt: now })
					.where(eq(enbAccessRequests.id, requestId))
			}
		}

		if (!finalIntent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not simulate CTC payment" })
		}

		this.emitPaymentUpdated(requestId, request.requesterUserId!, request.enpUserId)
		return this.shapeStatus(requestId, finalIntent, opts)
	}

	async assertOnlinePaymentComplete(requestId: string): Promise<void> {
		const succeeded = await this.findSucceededIntent(requestId)
		if (!succeeded) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"The client must complete online payment before you can grant this certified true copy",
			})
		}
	}
}
