import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, sql } from "drizzle-orm"

import { paymentIntents, paymentRefundAttempts, paymentRefundRequests } from "@repo/db/schema"

import type { TlpeUndoPaymentResult } from "@/services/tlpe/tlpe-refund"
import {
	isTlpePaymentSucceeded,
	isTlpeRefundOrReversalSucceeded,
} from "@/services/tlpe/tlpe-status"
import { resolveTlpeUndoTransactionId } from "@/services/tlpe/tlpe-sync-transaction-ids"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { visaSrcDevSimulateEnabled } from "@/services/visa-src/visa-src.client"
import { VisaSrcService } from "@/services/visa-src/visa-src.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { restoreAppointmentAfterRefundRejection } from "@/modules/v1/appointments/lib/restore-appointment-after-refund-rejection"
import { EventsService } from "@/modules/v1/events/events.service"

import {
	buildPaymentCaptureUpdate,
	preferredTlpeUndoAction,
	requiresSettlementTracking,
} from "./lib/payment-settlement"
import { paymentInSubOrgScope } from "./lib/payment-tenant-scope"

function formatTlpeUndoFailureMessage(
	preferred: "reversal" | "refund",
	first: TlpeUndoPaymentResult,
	second: TlpeUndoPaymentResult | null
): string {
	const alternate = preferred === "reversal" ? "refund" : "reversal"
	const firstLabel = `${preferred} (${first.statusCode || "unknown"}: ${first.statusDescription || "failed"})`
	if (!second) return `TLPE ${firstLabel}`
	return `TLPE ${firstLabel}; ${alternate} (${second.statusCode || "unknown"}: ${second.statusDescription || "failed"})`
}

function allowLocalDevRefundFallback(tlpe: TlpeService): boolean {
	return (
		env.TLPE_REFUND_DEV_FALLBACK === "true" &&
		(env.NODE_ENV === "development" || tlpe.isDevSimulateEnabled())
	)
}

function buildRefundExecutionMessage(input: {
	attemptStatus: "succeeded" | "pending" | "failed"
	devFallback: boolean
	provider: string
	providerStatusDescription: string | null
}): string {
	const provider =
		input.provider === "visa_src" ? "Visa Click to Pay" : input.provider.toUpperCase()

	if (input.devFallback) {
		const detail = input.providerStatusDescription?.trim()
		return detail
			? `Development fallback: marked refunded locally because ${provider} failed (${detail}).`
			: `Development fallback: marked refunded locally because ${provider} refund failed.`
	}

	if (input.attemptStatus === "succeeded") {
		return `Refund completed successfully via ${provider}.`
	}

	if (input.attemptStatus === "pending") {
		return `Refund submitted to ${provider}. Waiting for provider confirmation.`
	}

	return input.providerStatusDescription?.trim() || `Refund failed at ${provider}.`
}

export type RefundExecutionResult = {
	intent: PaymentRow
	attemptStatus: "succeeded" | "pending" | "failed"
	devFallback: boolean
	providerStatusCode: string | null
	providerStatusDescription: string | null
	message: string
}

type PaymentRow = typeof paymentIntents.$inferSelect
type RefundRequestRow = typeof paymentRefundRequests.$inferSelect

export type PaymentRefundRequestDto = {
	id: string
	paymentIntentId: string
	appointmentId: string | null
	reason: string
	amountPhp: number
	requestedByUserId: string
	status: RefundRequestRow["status"]
	approvedByUserId: string | null
	approvedAt: string | null
	rejectedByUserId: string | null
	rejectedAt: string | null
	rejectionReason: string | null
	appointmentStatusBeforeCancel: "pending" | "quote_sent" | "confirmed" | null
	paymentAmount: number
	paymentCurrency: string
	paymentStatus: string
	paymentProvider: string
	createdAt: string
	updatedAt: string
}

@Injectable()
export class PaymentRefundService {
	private readonly log = new Logger(PaymentRefundService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly visaSrc: VisaSrcService,
		private readonly events: EventsService
	) {}

	private shapeRefundRequest(
		request: RefundRequestRow,
		intent: PaymentRow
	): PaymentRefundRequestDto {
		return {
			id: request.id,
			paymentIntentId: request.paymentIntentId,
			appointmentId: request.appointmentId,
			reason: request.reason,
			amountPhp: request.amountPhp > 0 ? request.amountPhp : intent.amount,
			requestedByUserId: request.requestedByUserId,
			status: request.status,
			approvedByUserId: request.approvedByUserId,
			approvedAt: request.approvedAt?.toISOString() ?? null,
			rejectedByUserId: request.rejectedByUserId,
			rejectedAt: request.rejectedAt?.toISOString() ?? null,
			rejectionReason: request.rejectionReason,
			appointmentStatusBeforeCancel: request.appointmentStatusBeforeCancel,
			paymentAmount: intent.amount,
			paymentCurrency: intent.currency,
			paymentStatus: intent.status,
			paymentProvider: intent.provider,
			createdAt: request.createdAt.toISOString(),
			updatedAt: request.updatedAt.toISOString(),
		}
	}

	/** Sum of succeeded refund/reversal attempts for an intent. */
	private async sumSucceededRefundAttemptPhp(paymentIntentId: string): Promise<number> {
		const [row] = await db
			.select({
				total: sql<number>`coalesce(sum(${paymentRefundAttempts.amountPhp}), 0)`,
			})
			.from(paymentRefundAttempts)
			.where(
				and(
					eq(paymentRefundAttempts.paymentIntentId, paymentIntentId),
					eq(paymentRefundAttempts.status, "succeeded")
				)
			)
		return Math.floor(Number(row?.total ?? 0))
	}

	/** Open refund requests that reserve refundable capacity on the original payment. */
	private async sumOpenRefundRequestPhp(
		paymentIntentId: string,
		excludeRequestId?: string
	): Promise<number> {
		const rows = await db
			.select({ amountPhp: paymentRefundRequests.amountPhp, id: paymentRefundRequests.id })
			.from(paymentRefundRequests)
			.where(
				and(
					eq(paymentRefundRequests.paymentIntentId, paymentIntentId),
					inArray(paymentRefundRequests.status, ["pending_approval", "processing"])
				)
			)
		return rows
			.filter(r => !excludeRequestId || r.id !== excludeRequestId)
			.reduce((sum, r) => sum + Math.max(0, Math.floor(r.amountPhp)), 0)
	}

	private async resolveRefundAmountPhp(input: {
		intent: PaymentRow
		amountPhp?: number
		refundRequestId?: string
	}): Promise<number> {
		const requested =
			typeof input.amountPhp === "number" && input.amountPhp > 0
				? Math.floor(input.amountPhp)
				: Math.floor(input.intent.amount)
		if (requested <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Refund amount must be positive" })
		}
		if (requested > input.intent.amount) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Refund amount exceeds the original payment",
			})
		}

		const alreadyRefunded = await this.sumSucceededRefundAttemptPhp(input.intent.id)
		const openReserved = await this.sumOpenRefundRequestPhp(input.intent.id, input.refundRequestId)
		const remaining = Math.max(0, input.intent.amount - alreadyRefunded - openReserved)
		if (requested > remaining) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Only ₱${remaining.toLocaleString("en-PH")} remains refundable on this payment`,
			})
		}
		return requested
	}

	private async markIntentAfterSuccessfulRefund(input: {
		intent: PaymentRow
		reason: string
		refundAmountPhp: number
		now: Date
	}): Promise<PaymentRow> {
		const alreadyRefunded = await this.sumSucceededRefundAttemptPhp(input.intent.id)
		const fullyRefunded = alreadyRefunded >= input.intent.amount
		if (!fullyRefunded) {
			return input.intent
		}
		const [updated] = await db
			.update(paymentIntents)
			.set({
				status: "refunded",
				refundedAt: input.now,
				refundReason: input.reason,
				settlementStatus: "not_applicable",
				settlementDueAt: null,
				updatedAt: input.now,
			})
			.where(eq(paymentIntents.id, input.intent.id))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update payment intent" })
		}
		return updated
	}

	private async assertRefundablePayment(intent: PaymentRow): Promise<void> {
		if (intent.status === "refunded") {
			throw new ORPCError("BAD_REQUEST", { message: "Payment is already refunded" })
		}
		if (intent.status !== "succeeded") {
			throw new ORPCError("BAD_REQUEST", { message: "Only succeeded payments can be refunded" })
		}
		if (intent.paidViaAdminOverride) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Admin override payments cannot be refunded via payment provider",
			})
		}
	}

	private async resolveRefundableTlpeTransactionId(intent: PaymentRow): Promise<string> {
		if (intent.provider !== "tlpe") {
			throw new ORPCError("BAD_REQUEST", { message: "Only TLPE payments can use TLPE refund APIs" })
		}
		await this.assertRefundablePayment(intent)

		let transactionId = resolveTlpeUndoTransactionId({
			externalId: intent.externalId,
			intentId: intent.id,
			metadata: intent.metadata,
		})

		if (!transactionId && this.tlpe.isConfigured()) {
			try {
				const sync = await this.tlpe.syncPayment(intent.id)
				const resolved = sync.transactionId?.trim()
				if (resolved && resolved !== intent.id) {
					await db
						.update(paymentIntents)
						.set({ externalId: resolved, updatedAt: new Date() })
						.where(eq(paymentIntents.id, intent.id))
					transactionId = resolved
				}
			} catch (error) {
				this.log.warn(`TLPE sync before refund failed for intent ${intent.id}`, error as Error)
			}
		}

		if (!transactionId) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Payment is missing a TLPE transaction id required for refund/reversal. Confirm the payment completed through TLPE and try again.",
			})
		}
		return transactionId
	}

	private resolveVisaSrcAcquirerReference(intent: PaymentRow): string | null {
		const meta =
			intent.metadata && typeof intent.metadata === "object"
				? (intent.metadata as Record<string, unknown>)
				: {}
		const fromMeta = meta.acquirerReference
		if (typeof fromMeta === "string" && fromMeta.trim()) return fromMeta.trim()
		if (intent.externalId?.trim()) return intent.externalId.trim()
		return null
	}

	private async assertRefundableIntent(intent: PaymentRow): Promise<void> {
		if (intent.provider === "tlpe") {
			await this.resolveRefundableTlpeTransactionId(intent)
			return
		}
		if (intent.provider === "visa_src") {
			await this.assertRefundablePayment(intent)
			return
		}
		throw new ORPCError("BAD_REQUEST", {
			message: `Refunds are not supported for provider "${intent.provider}"`,
		})
	}

	async listRefundRequests(filter?: {
		status?: "pending_approval" | "all"
		/** T-014: a firm admin's scope; null/undefined = every request (platform admin/accounting). */
		subOrgIds?: string[] | null
	}): Promise<PaymentRefundRequestDto[]> {
		const statusFilter = filter?.status ?? "pending_approval"
		const scope = filter?.subOrgIds
		if (scope && scope.length === 0) return []
		const rows = await db
			.select({ request: paymentRefundRequests, intent: paymentIntents })
			.from(paymentRefundRequests)
			.innerJoin(paymentIntents, eq(paymentRefundRequests.paymentIntentId, paymentIntents.id))
			.where(
				and(
					statusFilter === "all" ? undefined : eq(paymentRefundRequests.status, "pending_approval"),
					scope ? paymentInSubOrgScope(scope) : undefined
				)
			)
			.orderBy(desc(paymentRefundRequests.createdAt))

		return rows.map(({ request, intent }) => this.shapeRefundRequest(request, intent))
	}

	async createWalletRefundRequest(input: {
		paymentIntent: PaymentRow
		clientUserId: string
		amountPhp: number
		sourceLedgerId: string
	}): Promise<PaymentRefundRequestDto | null> {
		try {
			await this.assertRefundableIntent(input.paymentIntent)
		} catch {
			return null
		}

		const amountPhp = await this.resolveRefundAmountPhp({
			intent: input.paymentIntent,
			amountPhp: input.amountPhp,
		})

		const [existing] = await db
			.select()
			.from(paymentRefundRequests)
			.where(
				and(
					eq(paymentRefundRequests.paymentIntentId, input.paymentIntent.id),
					inArray(paymentRefundRequests.status, ["pending_approval", "processing"])
				)
			)
			.limit(1)
		if (existing) {
			throw new ORPCError("BAD_REQUEST", {
				message: "A refund is already pending for this payment",
			})
		}

		const now = new Date()
		const [request] = await db
			.insert(paymentRefundRequests)
			.values({
				paymentIntentId: input.paymentIntent.id,
				appointmentId: null,
				reason: `QLegal Wallet refund (${amountPhp} PHP)`,
				amountPhp,
				appointmentStatusBeforeCancel: null,
				requestedByUserId: input.clientUserId,
				status: "pending_approval",
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!request) return null
		return this.shapeRefundRequest(request, input.paymentIntent)
	}

	async createRefundRequestForCancelledAppointment(input: {
		appointmentId: string
		clientUserId: string
		paymentIntent: PaymentRow
		appointmentStatusBeforeCancel: "pending" | "quote_sent" | "confirmed"
	}): Promise<PaymentRefundRequestDto | null> {
		try {
			await this.assertRefundableIntent(input.paymentIntent)
		} catch {
			return null
		}

		const [existing] = await db
			.select()
			.from(paymentRefundRequests)
			.where(
				and(
					eq(paymentRefundRequests.paymentIntentId, input.paymentIntent.id),
					eq(paymentRefundRequests.status, "pending_approval")
				)
			)
			.limit(1)
		if (existing) {
			return this.shapeRefundRequest(existing, input.paymentIntent)
		}

		const amountPhp = Math.floor(input.paymentIntent.amount)
		const now = new Date()
		const [request] = await db
			.insert(paymentRefundRequests)
			.values({
				paymentIntentId: input.paymentIntent.id,
				appointmentId: input.appointmentId,
				reason: "Appointment cancelled by client",
				amountPhp,
				appointmentStatusBeforeCancel: input.appointmentStatusBeforeCancel,
				requestedByUserId: input.clientUserId,
				status: "pending_approval",
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!request) return null
		return this.shapeRefundRequest(request, input.paymentIntent)
	}

	async rejectRefundRequest(input: {
		requestId: string
		actorUserId: string
		reason: string
	}): Promise<PaymentRefundRequestDto> {
		const [row] = await db
			.select({ request: paymentRefundRequests, intent: paymentIntents })
			.from(paymentRefundRequests)
			.innerJoin(paymentIntents, eq(paymentRefundRequests.paymentIntentId, paymentIntents.id))
			.where(eq(paymentRefundRequests.id, input.requestId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Refund request not found" })
		if (row.request.status !== "pending_approval") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only pending refund requests can be rejected",
			})
		}

		const now = new Date()
		const [updated] = await db
			.update(paymentRefundRequests)
			.set({
				status: "rejected",
				rejectedByUserId: input.actorUserId,
				rejectedAt: now,
				rejectionReason: input.reason,
				updatedAt: now,
			})
			.where(eq(paymentRefundRequests.id, input.requestId))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to reject refund request" })
		}

		if (row.request.appointmentId) {
			try {
				const restored = await restoreAppointmentAfterRefundRejection({
					appointmentId: row.request.appointmentId,
					previousStatus: row.request.appointmentStatusBeforeCancel,
				})
				if (restored) {
					const payload = {
						appointmentId: restored.appointmentId,
						status: restored.restoredStatus,
					}
					this.events.emitToUser(restored.clientUserId, "appointments:updated", payload)
					if (restored.enpUserId !== restored.clientUserId) {
						this.events.emitToUser(restored.enpUserId, "appointments:updated", payload)
					}
				}
			} catch (error) {
				this.log.warn(
					`Failed to restore appointment ${row.request.appointmentId} after refund rejection`,
					error as Error
				)
			}
		}

		return this.shapeRefundRequest(updated, row.intent)
	}

	private async ensureTlpeSettlementFields(intent: PaymentRow): Promise<PaymentRow> {
		if (intent.status !== "succeeded" || !requiresSettlementTracking(intent.provider)) {
			return intent
		}
		if (intent.settlementStatus === "pending" || intent.settlementStatus === "settled") {
			return intent
		}
		if (!intent.paidAt) return intent

		const capture = buildPaymentCaptureUpdate({ provider: intent.provider, now: intent.paidAt })
		const now = new Date()
		const [updated] = await db
			.update(paymentIntents)
			.set({
				settlementStatus: capture.settlementStatus,
				settlementDueAt: capture.settlementDueAt,
				settledAt: capture.settledAt,
				updatedAt: now,
			})
			.where(eq(paymentIntents.id, intent.id))
			.returning()
		return updated ?? intent
	}

	private async resolveTlpeUndoPlan(
		intent: PaymentRow,
		transactionId: string
	): Promise<{
		intent: PaymentRow
		preferred: "reversal" | "refund"
		alternate: "reversal" | "refund"
		syncStatusCode: string | null
		syncStatusMessage: string | null
	}> {
		const withSettlement = await this.ensureTlpeSettlementFields(intent)
		let syncStatusCode: string | null = null
		let syncStatusMessage: string | null = null

		try {
			const sync = await this.tlpe.syncPayment(transactionId)
			syncStatusCode = sync.statusCode || null
			syncStatusMessage = sync.statusMessage || null
			if (isTlpeRefundOrReversalSucceeded(sync.statusCode)) {
				throw new ORPCError("BAD_REQUEST", {
					message: `TLPE reports this payment is already refunded or reversed (${sync.statusCode}: ${sync.statusMessage || "no description"}).`,
				})
			}
		} catch (error) {
			if (error instanceof ORPCError) throw error
			const msg = error instanceof Error ? error.message : String(error)
			this.log.warn(`TLPE sync before refund failed for intent ${intent.id}: ${msg}`)
		}

		let preferred = preferredTlpeUndoAction(withSettlement)
		if (syncStatusCode && isTlpePaymentSucceeded(syncStatusCode)) {
			preferred = "reversal"
		}

		const alternate: "reversal" | "refund" = preferred === "reversal" ? "refund" : "reversal"
		return { intent: withSettlement, preferred, alternate, syncStatusCode, syncStatusMessage }
	}

	private finalizeRefundExecution(input: {
		intent: PaymentRow
		attemptStatus: "succeeded" | "pending" | "failed"
		devFallback: boolean
		providerStatusCode: string | null
		providerStatusDescription: string | null
	}): RefundExecutionResult {
		return {
			intent: input.intent,
			attemptStatus: input.attemptStatus,
			devFallback: input.devFallback,
			providerStatusCode: input.providerStatusCode,
			providerStatusDescription: input.providerStatusDescription,
			message: buildRefundExecutionMessage({
				attemptStatus: input.attemptStatus,
				devFallback: input.devFallback,
				provider: input.intent.provider,
				providerStatusDescription: input.providerStatusDescription,
			}),
		}
	}

	async approveRefundRequest(input: {
		requestId: string
		actorUserId: string
	}): Promise<{ refundRequest: PaymentRefundRequestDto; execution: RefundExecutionResult }> {
		const [row] = await db
			.select({ request: paymentRefundRequests, intent: paymentIntents })
			.from(paymentRefundRequests)
			.innerJoin(paymentIntents, eq(paymentRefundRequests.paymentIntentId, paymentIntents.id))
			.where(eq(paymentRefundRequests.id, input.requestId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Refund request not found" })
		if (row.request.status !== "pending_approval") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only pending refund requests can be approved",
			})
		}

		const now = new Date()
		await db
			.update(paymentRefundRequests)
			.set({
				status: "processing",
				approvedByUserId: input.actorUserId,
				approvedAt: now,
				updatedAt: now,
			})
			.where(eq(paymentRefundRequests.id, input.requestId))

		try {
			const refundAmountPhp = await this.resolveRefundAmountPhp({
				intent: row.intent,
				amountPhp: row.request.amountPhp,
				refundRequestId: row.request.id,
			})
			const outcome = await this.executeRefund({
				intent: row.intent,
				reason: row.request.reason,
				actorUserId: input.actorUserId,
				trigger: "admin_approved_request",
				refundRequestId: row.request.id,
				amountPhp: refundAmountPhp,
			})
			const finalStatus =
				outcome.attemptStatus === "succeeded"
					? "completed"
					: outcome.attemptStatus === "pending"
						? "processing"
						: "failed"
			const [updated] = await db
				.update(paymentRefundRequests)
				.set({ status: finalStatus, updatedAt: new Date() })
				.where(eq(paymentRefundRequests.id, input.requestId))
				.returning()
			if (!updated) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Failed to finalize refund request",
				})
			}
			return {
				refundRequest: this.shapeRefundRequest(updated, outcome.intent),
				execution: outcome,
			}
		} catch (error) {
			await db
				.update(paymentRefundRequests)
				.set({
					status: "pending_approval",
					approvedByUserId: null,
					approvedAt: null,
					updatedAt: new Date(),
				})
				.where(eq(paymentRefundRequests.id, input.requestId))
			throw error
		}
	}

	async refundPaymentDirect(input: {
		paymentIntentId: string
		reason: string
		actorUserId: string
	}): Promise<RefundExecutionResult> {
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, input.paymentIntentId))
			.limit(1)
		if (!intent) throw new ORPCError("NOT_FOUND", { message: "Payment not found" })

		const [openRequest] = await db
			.select()
			.from(paymentRefundRequests)
			.where(
				and(
					eq(paymentRefundRequests.paymentIntentId, input.paymentIntentId),
					eq(paymentRefundRequests.status, "pending_approval")
				)
			)
			.limit(1)
		if (openRequest) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Approve or reject the pending refund request instead of issuing a direct refund",
			})
		}

		return this.executeRefund({
			intent,
			reason: input.reason,
			actorUserId: input.actorUserId,
			trigger: "admin_direct",
		})
	}

	async executeRefund(input: {
		intent: PaymentRow
		reason: string
		actorUserId: string
		trigger: "admin_direct" | "admin_approved_request"
		refundRequestId?: string
		amountPhp?: number
	}): Promise<RefundExecutionResult> {
		const amountPhp = await this.resolveRefundAmountPhp({
			intent: input.intent,
			amountPhp: input.amountPhp,
			refundRequestId: input.refundRequestId,
		})
		const refundInput = { ...input, amountPhp }

		if (input.intent.provider === "visa_src") {
			return this.executeVisaSrcRefund(refundInput)
		}

		if (!this.tlpe.isConfigured()) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "TLPE is not configured" })
		}

		const transactionId = await this.resolveRefundableTlpeTransactionId(input.intent)
		const plan = await this.resolveTlpeUndoPlan(input.intent, transactionId)
		const isPartial = amountPhp < input.intent.amount
		/** Partial undos must use refund; full reversals are only valid for the whole capture. */
		const preferred = isPartial ? ("refund" as const) : plan.preferred
		const alternate = preferred === "reversal" ? ("refund" as const) : ("reversal" as const)

		const first = await this.callTlpeUndo(preferred, transactionId, input.reason, amountPhp)
		let result = first
		let second: TlpeUndoPaymentResult | null = null

		if (!first.succeeded && !first.pending && !isPartial) {
			second = await this.callTlpeUndo(alternate, transactionId, input.reason, amountPhp)
			if (second.succeeded || second.pending) {
				result = second
			}
		}

		const now = new Date()
		const tlpeAttempts: Array<{ kind: "reversal" | "refund"; undo: TlpeUndoPaymentResult }> = [
			{ kind: preferred, undo: first },
		]
		if (second) tlpeAttempts.push({ kind: alternate, undo: second })

		for (const attempt of tlpeAttempts) {
			const status = attempt.undo.succeeded
				? "succeeded"
				: attempt.undo.pending
					? "pending"
					: "failed"
			await db.insert(paymentRefundAttempts).values({
				paymentIntentId: input.intent.id,
				refundRequestId: input.refundRequestId ?? null,
				kind: attempt.kind,
				amountPhp,
				reason: input.reason,
				tlpeTransactionId: transactionId,
				tlpeStatusCode: attempt.undo.statusCode,
				tlpeStatusDescription: attempt.undo.statusDescription,
				status,
				actorUserId: input.actorUserId,
				trigger: input.trigger,
				createdAt: now,
			})
		}

		const attemptStatus = result.succeeded ? "succeeded" : result.pending ? "pending" : "failed"

		if (attemptStatus === "failed") {
			if (allowLocalDevRefundFallback(this.tlpe)) {
				this.log.warn(
					`TLPE undo failed for intent ${input.intent.id}; completing local dev refund fallback`
				)
				return this.completeLocalDevRefund(refundInput, transactionId, first, second)
			}
			throw new ORPCError("BAD_REQUEST", {
				message: `${formatTlpeUndoFailureMessage(preferred, first, second)}${
					plan.syncStatusCode
						? ` TLPE sync before refund: ${plan.syncStatusCode}${plan.syncStatusMessage ? ` (${plan.syncStatusMessage})` : ""}.`
						: ""
				} Confirm reversal/refund is enabled for your TLPE test account and payment brand (e.g. MasterCard).`,
			})
		}

		if (result.succeeded) {
			const updated = await this.markIntentAfterSuccessfulRefund({
				intent: input.intent,
				reason: input.reason,
				refundAmountPhp: amountPhp,
				now,
			})
			return this.finalizeRefundExecution({
				intent: updated,
				attemptStatus: "succeeded",
				devFallback: false,
				providerStatusCode: result.statusCode || null,
				providerStatusDescription: result.statusDescription || null,
			})
		}

		return this.finalizeRefundExecution({
			intent: input.intent,
			attemptStatus: "pending",
			devFallback: false,
			providerStatusCode: result.statusCode || null,
			providerStatusDescription: result.statusDescription || null,
		})
	}

	private async executeVisaSrcRefund(input: {
		intent: PaymentRow
		reason: string
		actorUserId: string
		trigger: "admin_direct" | "admin_approved_request"
		refundRequestId?: string
		amountPhp: number
	}): Promise<RefundExecutionResult> {
		await this.assertRefundablePayment(input.intent)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Visa Click to Pay is not enabled",
			})
		}

		const amountPhp = input.amountPhp
		const acquirerReference = this.resolveVisaSrcAcquirerReference(input.intent)
		const refund = await this.visaSrc.refundPayment({
			intentId: input.intent.id,
			amountPhp,
			acquirerReference,
			reason: input.reason,
		})

		const now = new Date()
		const attemptStatus: "succeeded" | "failed" = refund.succeeded ? "succeeded" : "failed"
		await db.insert(paymentRefundAttempts).values({
			paymentIntentId: input.intent.id,
			refundRequestId: input.refundRequestId ?? null,
			kind: "refund",
			amountPhp,
			reason: input.reason,
			tlpeTransactionId: acquirerReference ?? input.intent.id,
			tlpeStatusCode: attemptStatus === "succeeded" ? "OK" : "FAILED",
			tlpeStatusDescription: refund.statusDescription,
			status: attemptStatus,
			actorUserId: input.actorUserId,
			trigger: input.trigger,
			createdAt: now,
		})

		if (!refund.succeeded) {
			if (visaSrcDevSimulateEnabled()) {
				this.log.warn(
					`Visa SRC refund failed for intent ${input.intent.id}; completing local dev refund fallback`
				)
				const updated = await this.markIntentAfterSuccessfulRefund({
					intent: input.intent,
					reason: input.reason,
					refundAmountPhp: amountPhp,
					now,
				})
				return this.finalizeRefundExecution({
					intent: updated,
					attemptStatus: "succeeded",
					devFallback: true,
					providerStatusCode: "FAILED",
					providerStatusDescription: refund.statusDescription || null,
				})
			}
			throw new ORPCError("BAD_REQUEST", {
				message: refund.statusDescription || "Visa Click to Pay refund failed",
			})
		}

		const updated = await this.markIntentAfterSuccessfulRefund({
			intent: input.intent,
			reason: input.reason,
			refundAmountPhp: amountPhp,
			now,
		})
		return this.finalizeRefundExecution({
			intent: updated,
			attemptStatus: "succeeded",
			devFallback: false,
			providerStatusCode: "OK",
			providerStatusDescription: refund.statusDescription || null,
		})
	}

	async syncPendingRefundAttempts(): Promise<number> {
		if (!this.tlpe.isConfigured()) return 0

		const pendingAttempts = await db
			.select({ attempt: paymentRefundAttempts, intent: paymentIntents })
			.from(paymentRefundAttempts)
			.innerJoin(paymentIntents, eq(paymentRefundAttempts.paymentIntentId, paymentIntents.id))
			.where(eq(paymentRefundAttempts.status, "pending"))

		let settled = 0
		for (const { attempt, intent } of pendingAttempts) {
			try {
				const sync = await this.tlpe.syncPayment(attempt.tlpeTransactionId)
				if (!isTlpeRefundOrReversalSucceeded(sync.statusCode)) continue

				const now = new Date()
				await db
					.update(paymentRefundAttempts)
					.set({
						status: "succeeded",
						tlpeStatusCode: sync.statusCode,
						tlpeStatusDescription: sync.statusMessage,
					})
					.where(eq(paymentRefundAttempts.id, attempt.id))

				await this.markIntentAfterSuccessfulRefund({
					intent,
					reason: attempt.reason,
					refundAmountPhp: attempt.amountPhp,
					now,
				})

				if (attempt.refundRequestId) {
					await db
						.update(paymentRefundRequests)
						.set({ status: "completed", updatedAt: now })
						.where(eq(paymentRefundRequests.id, attempt.refundRequestId))
				}
				settled += 1
			} catch (error) {
				this.log.warn(`refund sync failed for attempt ${attempt.id}`, error as Error)
			}
		}
		return settled
	}

	/** Align local refund state when TLPE was already refunded/reversed outside QLegal (e.g. Postman). */
	async reconcileExternalTlpeRefunds(): Promise<number> {
		if (!this.tlpe.isConfigured()) return 0

		const rows = await db
			.select({ request: paymentRefundRequests, intent: paymentIntents })
			.from(paymentRefundRequests)
			.innerJoin(paymentIntents, eq(paymentRefundRequests.paymentIntentId, paymentIntents.id))
			.where(
				and(
					eq(paymentIntents.provider, "tlpe"),
					eq(paymentIntents.status, "succeeded"),
					inArray(paymentRefundRequests.status, ["pending_approval", "processing", "failed"])
				)
			)

		let reconciled = 0
		for (const { request, intent } of rows) {
			try {
				const outcome = await this.executeRefund({
					intent,
					reason: request.reason,
					actorUserId: request.approvedByUserId ?? request.requestedByUserId,
					trigger: "admin_approved_request",
					refundRequestId: request.id,
				})
				const finalStatus =
					outcome.attemptStatus === "succeeded"
						? "completed"
						: outcome.attemptStatus === "pending"
							? "processing"
							: "failed"
				await db
					.update(paymentRefundRequests)
					.set({ status: finalStatus, updatedAt: new Date() })
					.where(eq(paymentRefundRequests.id, request.id))
				if (outcome.attemptStatus === "succeeded" || outcome.attemptStatus === "pending") {
					reconciled += 1
				}
			} catch (error) {
				this.log.warn(
					`external TLPE refund reconcile skipped for request ${request.id}`,
					error as Error
				)
			}
		}
		return reconciled
	}

	private async callTlpeUndo(
		kind: "reversal" | "refund",
		transactionId: string,
		reason: string,
		amountPhp?: number
	): Promise<TlpeUndoPaymentResult> {
		const payload = {
			transactionId,
			reason,
			...(typeof amountPhp === "number" ? { amountPhp } : {}),
		}
		return kind === "reversal"
			? this.tlpe.reversePayment(payload)
			: this.tlpe.refundPayment(payload)
	}

	private async completeLocalDevRefund(
		input: {
			intent: PaymentRow
			reason: string
			actorUserId: string
			trigger: "admin_direct" | "admin_approved_request"
			refundRequestId?: string
			amountPhp: number
		},
		transactionId: string,
		first: TlpeUndoPaymentResult,
		second: TlpeUndoPaymentResult | null
	): Promise<RefundExecutionResult> {
		const now = new Date()
		const note = formatTlpeUndoFailureMessage(
			first.kind,
			first,
			second && second.kind !== first.kind ? second : null
		)

		await db.insert(paymentRefundAttempts).values({
			paymentIntentId: input.intent.id,
			refundRequestId: input.refundRequestId ?? null,
			kind: "refund",
			amountPhp: input.amountPhp,
			reason: input.reason,
			tlpeTransactionId: transactionId,
			tlpeStatusCode: "LOCAL.DEV",
			tlpeStatusDescription: `Local dev refund fallback after TLPE undo failed. ${note}`,
			status: "succeeded",
			actorUserId: input.actorUserId,
			trigger: input.trigger,
			createdAt: now,
		})

		const updated = await this.markIntentAfterSuccessfulRefund({
			intent: input.intent,
			reason: input.reason,
			refundAmountPhp: input.amountPhp,
			now,
		})
		return this.finalizeRefundExecution({
			intent: updated,
			attemptStatus: "succeeded",
			devFallback: true,
			providerStatusCode: first.statusCode || second?.statusCode || null,
			providerStatusDescription: note,
		})
	}
}
