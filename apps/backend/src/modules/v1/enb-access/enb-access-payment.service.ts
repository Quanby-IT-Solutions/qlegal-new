import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray } from "drizzle-orm"

import type { CreateCtcPaymentResult, CtcPaymentStatus } from "@repo/contracts"
import { enbAccessRequests, paymentIntents, users } from "@repo/db/schema"

import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeEnbAccessPaymentCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import { resolveTlpeCheckoutExternalId } from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured, tlpeDevTestSimulateEnabled } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { computeMeetingPaymentBreakdown } from "@/modules/v1/appointments/lib/meeting-payment-breakdown"
import { EventsService } from "@/modules/v1/events/events.service"
import {
	buildPaymentCaptureUpdate,
	settlementFieldsForApi,
} from "@/modules/v1/payments/lib/payment-settlement"
import {
	SAVED_CARD_FEE_BRAND_LABEL,
	scheduleSavedCardCharge,
} from "@/modules/v1/payments/lib/charge-saved-card"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"

@Injectable()
export class EnbAccessPaymentService {
	private readonly log = new Logger(EnbAccessPaymentService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService
	) {}

	private async loadRequesterOwnedRequest(requestId: string, requesterUserId: string) {
		const [row] = await db
			.select()
			.from(enbAccessRequests)
			.where(
				and(
					eq(enbAccessRequests.id, requestId),
					eq(enbAccessRequests.requesterUserId, requesterUserId)
				)
			)
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "ENB access request not found" })
		if (row.requesterPaymentMethod !== "online") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Online payment is not required for this request",
			})
		}
		if (row.outcome === "refused") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Payment is not available for refused requests",
			})
		}
		return row
	}

	private resolveEnbAccessFees(paymentBrandLabel?: string | null) {
		const baseFeePhp = Math.max(1, Math.floor(env.CTC_FEE_PHP))
		const breakdown = computeMeetingPaymentBreakdown(baseFeePhp, { paymentBrandLabel })
		return { baseFeePhp, breakdown }
	}

	private async findSucceededIntent(requestId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, requestId),
					eq(paymentIntents.purpose, "enb_access_request"),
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
					eq(paymentIntents.purpose, "enb_access_request"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	private emitPaymentUpdated(requestId: string, requesterUserId: string, enpUserId: string) {
		const payload = { requestId, status: "succeeded" as const }
		this.events.emitToUser(requesterUserId, "enb-access:payment-updated", payload)
		if (enpUserId !== requesterUserId) {
			this.events.emitToUser(enpUserId, "enb-access:payment-updated", payload)
		}
	}

	private async markSucceeded(
		intent: typeof paymentIntents.$inferSelect,
		requesterUserId: string,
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
			this.emitPaymentUpdated(finalRow.enbAccessRequestId, requesterUserId, enpUserId)
		}

		return finalRow
	}

	private async trySyncFromTlpe(
		intent: typeof paymentIntents.$inferSelect,
		requesterUserId: string,
		enpUserId: string
	): Promise<typeof paymentIntents.$inferSelect | null> {
		if (!this.tlpe.isConfigured()) return null

		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			log: this.log,
			logLabel: "TLPE ENB access sync failed",
		})
		if (!remote?.paid) return null

		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId: remote.transactionId,
				merchantReferenceId: remote.merchantReferenceId,
				amountPhp: remote.amountPhp,
			},
			actorUserId: requesterUserId,
			source: "enb-access.trySyncFromTlpe",
		})
		if (!owned) return null

		return this.markSucceeded(intent, requesterUserId, enpUserId, remote.transactionId)
	}

	async syncPendingOnlinePaymentsForRequester(requesterUserId: string): Promise<void> {
		if (!this.tlpe.isConfigured()) return

		const rows = await db
			.select({
				id: enbAccessRequests.id,
				enpUserId: enbAccessRequests.enpUserId,
			})
			.from(enbAccessRequests)
			.where(
				and(
					eq(enbAccessRequests.requesterUserId, requesterUserId),
					eq(enbAccessRequests.requesterPaymentMethod, "online"),
					eq(enbAccessRequests.outcome, "pending"),
					eq(enbAccessRequests.certifiedTrueCopy, false)
				)
			)

		for (const row of rows) {
			const succeeded = await this.findSucceededIntent(row.id)
			if (succeeded) continue
			const active = await this.findActiveIntent(row.id)
			if (!active) continue
			await this.trySyncFromTlpe(active, requesterUserId, row.enpUserId)
		}
	}

	async syncPendingOnlinePaymentsForEnp(enpUserId: string): Promise<void> {
		if (!this.tlpe.isConfigured()) return

		const rows = await db
			.select({
				id: enbAccessRequests.id,
				requesterUserId: enbAccessRequests.requesterUserId,
				enpUserId: enbAccessRequests.enpUserId,
			})
			.from(enbAccessRequests)
			.where(
				and(
					eq(enbAccessRequests.enpUserId, enpUserId),
					eq(enbAccessRequests.requesterPaymentMethod, "online"),
					eq(enbAccessRequests.outcome, "pending"),
					eq(enbAccessRequests.certifiedTrueCopy, false)
				)
			)

		for (const row of rows) {
			if (!row.requesterUserId) continue
			const succeeded = await this.findSucceededIntent(row.id)
			if (succeeded) continue
			const active = await this.findActiveIntent(row.id)
			if (!active) continue
			await this.trySyncFromTlpe(active, row.requesterUserId, row.enpUserId)
		}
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
		previewBrandLabel?: string | null
	): CtcPaymentStatus {
		const meta = intent ? this.paymentMetadata(intent) : null
		const paymentBrandLabel = previewBrandLabel ?? meta?.paymentBrandLabel ?? null
		const { breakdown } = this.resolveEnbAccessFees(paymentBrandLabel)
		const paid = intent?.status === "succeeded"

		return {
			requestId,
			required: true,
			totalFeePhp: breakdown.totalPhp,
			breakdown,
			paid,
			paymentIntentId: intent?.id ?? null,
			status: intent?.status ?? null,
			qrCode: meta?.qrCode ?? null,
			checkoutUrl: meta?.checkoutUrl ?? null,
			paymentProvider: "tlpe",
			tlpeTestMode: tlpeDevTestSimulateEnabled(),
			selectedPaymentBrand: meta?.paymentBrandLabel ?? null,
			...settlementFieldsForApi(intent),
		}
	}

	async getPaymentStatus(
		ctx: { userId: string } | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const request = await this.loadRequesterOwnedRequest(requestId, ctx.userId)

		const succeeded = await this.findSucceededIntent(requestId)
		if (succeeded) return this.shapeStatus(requestId, succeeded)

		const active = await this.findActiveIntent(requestId)
		if (active) {
			const synced = await this.trySyncFromTlpe(active, request.requesterUserId!, request.enpUserId)
			return this.shapeStatus(requestId, synced ?? active)
		}

		return this.shapeStatus(requestId, null)
	}

	async listPaymentBrands(ctx: { userId: string } | null, requestId: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.loadRequesterOwnedRequest(requestId, ctx.userId)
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
		ctx: { userId: string } | null,
		requestId: string,
		paymentOptionCode?: string,
		savedCardId?: string
	): Promise<CreateCtcPaymentResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const request = await this.loadRequesterOwnedRequest(requestId, ctx.userId)

		const existingPaid = await this.findSucceededIntent(requestId)
		if (existingPaid) {
			const shaped = this.shapeStatus(requestId, existingPaid)
			return { ...shaped, paymentIntentId: existingPaid.id, status: existingPaid.status }
		}

		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
			})
		}

		const savedId = savedCardId?.trim() || undefined
		if (savedId && paymentOptionCode?.trim()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Choose either a saved card or a checkout payment brand, not both",
			})
		}

		const explicitPreference = savedId ? undefined : paymentOptionCode?.trim() || undefined
		if (explicitPreference && isTlpeBrandUnavailableOnTestApi(explicitPreference)) {
			throw new ORPCError("BAD_REQUEST", {
				message: tlpeBrandUnavailableMessage(explicitPreference),
			})
		}
		const tlpeResolvedOption = savedId
			? null
			: explicitPreference
				? await resolveTlpePaymentOption(explicitPreference)
				: await resolveTlpePaymentOption()
		if (explicitPreference && !tlpeResolvedOption) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Payment brand "${explicitPreference}" is not available from AltPayNet`,
			})
		}
		const paymentBrandLabel = savedId
			? SAVED_CARD_FEE_BRAND_LABEL
			: (tlpeResolvedOption?.value ?? explicitPreference ?? null)
		const { breakdown } = this.resolveEnbAccessFees(paymentBrandLabel)
		const total = breakdown.totalPhp

		const now = new Date()
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, requestId),
					eq(paymentIntents.purpose, "enb_access_request"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const [requesterUser] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, request.requesterUserId!))
			.limit(1)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: request.requesterUserId!,
				enbAccessRequestId: requestId,
				amount: total,
				currency: "PHP",
				status: "pending",
				description: `ENB access request · ${request.requestType}`,
				purpose: "enb_access_request",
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
			if (savedId) {
				const scheduled = await scheduleSavedCardCharge({
					tlpe: this.tlpe,
					userId: request.requesterUserId!,
					savedCardId: savedId,
					intentId: intent.id,
					amountPhp: total,
					description: `ENB access request · ${request.requestType}`,
					callbackUrl: tlpeEnbAccessPaymentCallbackUrl(requestId),
					customer: {
						email: requesterUser?.email,
						name: requesterUser?.name,
					},
				})

				const [updated] = await db
					.update(paymentIntents)
					.set({
						status: "processing",
						metadata: {
							feeBreakdown: breakdown,
							merchantReferenceId: intent.id,
							...scheduled.metadata,
						},
						updatedAt: new Date(),
					})
					.where(eq(paymentIntents.id, intent.id))
					.returning()

				const finalRow = updated ?? intent
				const shaped = this.shapeStatus(requestId, finalRow)
				return { ...shaped, paymentIntentId: finalRow.id, status: finalRow.status }
			}

			const tlpeResult = await this.tlpe.createEasyPaymentLink({
				amountPhp: total,
				transactionId: intent.id,
				description: `ENB access request · ${request.requestType}`,
				callbackUrl: tlpeEnbAccessPaymentCallbackUrl(requestId),
				customer: {
					email: requesterUser?.email,
					name: requesterUser?.name,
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
			const shaped = this.shapeStatus(requestId, finalRow)
			return { ...shaped, paymentIntentId: finalRow.id, status: finalRow.status }
		} catch (e) {
			await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(paymentIntents.id, intent.id))
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_GATEWAY", { message: `AltPayNet payment request failed: ${msg}` })
		}
	}

	async simulatePayment(
		ctx: { userId: string } | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		if (!tlpeDevTestSimulateEnabled()) {
			throw new ORPCError("FORBIDDEN", {
				message:
					"ENB access payment simulation is only available in development with TLPE test API",
			})
		}
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.loadRequesterOwnedRequest(requestId, ctx.userId)

		const succeeded = await this.findSucceededIntent(requestId)
		if (succeeded) return this.shapeStatus(requestId, succeeded)

		const now = new Date()
		const active = await this.findActiveIntent(requestId)
		const { breakdown } = this.resolveEnbAccessFees()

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
			throw new ORPCError("BAD_REQUEST", { message: "Start payment before simulating it" })
		}

		if (!finalIntent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not simulate ENB access payment",
			})
		}

		await db
			.update(enbAccessRequests)
			.set({ paymentIntentId: finalIntent.id, updatedAt: now })
			.where(eq(enbAccessRequests.id, requestId))

		const [request] = await db
			.select({
				requesterUserId: enbAccessRequests.requesterUserId,
				enpUserId: enbAccessRequests.enpUserId,
			})
			.from(enbAccessRequests)
			.where(eq(enbAccessRequests.id, requestId))
			.limit(1)
		if (request?.requesterUserId) {
			this.emitPaymentUpdated(requestId, request.requesterUserId, request.enpUserId)
		}

		return this.shapeStatus(requestId, finalIntent)
	}
}
