import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray } from "drizzle-orm"

import type {
	CreateCtcPaymentResult,
	CtcPaymentStatus,
	MeetingPaymentBrands,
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
import {
	SAVED_CARD_FEE_BRAND_LABEL,
	scheduleSavedCardCharge,
} from "@/modules/v1/payments/lib/charge-saved-card"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"

@Injectable()
export class CtcPaymentService {
	private readonly log = new Logger(CtcPaymentService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService
	) {}

	private resolveCtcFees(paymentBrandLabel?: string | null) {
		const baseFeePhp = Math.max(1, Math.floor(env.CTC_FEE_PHP))
		const breakdown = computeMeetingPaymentBreakdown(baseFeePhp, { paymentBrandLabel })
		return { baseFeePhp, breakdown }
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
		const { breakdown } = this.resolveCtcFees(paymentBrandLabel)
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
		if (row.requesterPaymentMethod !== "online") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Online payment is not required for this certified true copy request",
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

	async syncPendingOnlinePaymentsForClient(clientUserId: string): Promise<void> {
		if (!this.tlpe.isConfigured()) return

		const rows = await db
			.select({
				id: enbAccessRequests.id,
				enpUserId: enbAccessRequests.enpUserId,
			})
			.from(enbAccessRequests)
			.where(
				and(
					eq(enbAccessRequests.requesterUserId, clientUserId),
					eq(enbAccessRequests.requesterPaymentMethod, "online"),
					eq(enbAccessRequests.outcome, "pending"),
					eq(enbAccessRequests.certifiedTrueCopy, true)
				)
			)

		for (const row of rows) {
			const succeeded = await this.findSucceededIntent(row.id)
			if (succeeded) continue
			const active = await this.findActiveIntent(row.id)
			if (!active) continue
			await this.trySyncFromTlpe(active, clientUserId, row.enpUserId)
		}
	}

	async getPaymentStatus(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const request = await this.loadClientCtcRequest(requestId, ctx.userId)

		const succeeded = await this.findSucceededIntent(requestId)
		if (succeeded) return this.shapeStatus(requestId, succeeded)

		const active = await this.findActiveIntent(requestId)
		if (active) {
			const synced = await this.trySyncFromTlpe(active, request.requesterUserId!, request.enpUserId)
			return this.shapeStatus(requestId, synced ?? active)
		}

		return this.shapeStatus(requestId, null)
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
		paymentOptionCode?: string,
		savedCardId?: string
	): Promise<CreateCtcPaymentResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const request = await this.loadClientCtcRequest(requestId, ctx.userId)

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
		const { breakdown } = this.resolveCtcFees(paymentBrandLabel)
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
			if (savedId) {
				const scheduled = await scheduleSavedCardCharge({
					tlpe: this.tlpe,
					userId: request.requesterUserId!,
					savedCardId: savedId,
					intentId: intent.id,
					amountPhp: breakdown.totalPhp,
					description: `Certified true copy · ${request.requesterName}`,
					callbackUrl: tlpeSignedCtcPaymentCallbackUrl(requestId),
					customer: {
						email: clientUser?.email,
						name: clientUser?.name,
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
			const shaped = this.shapeStatus(requestId, finalRow)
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

		const succeeded = await this.findSucceededIntent(requestId)
		if (succeeded) return this.shapeStatus(requestId, succeeded)

		const now = new Date()
		const active = await this.findActiveIntent(requestId)
		const { breakdown } = this.resolveCtcFees()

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
		return this.shapeStatus(requestId, finalIntent)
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
