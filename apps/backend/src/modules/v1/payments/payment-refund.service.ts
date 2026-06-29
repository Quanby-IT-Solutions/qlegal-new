import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq } from "drizzle-orm"

import { paymentIntents, paymentRefundAttempts, paymentRefundRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { restoreAppointmentAfterRefundRejection } from "@/modules/v1/appointments/lib/restore-appointment-after-refund-rejection"
import { EventsService } from "@/modules/v1/events/events.service"
import { resolveTlpeUndoTransactionId } from "@/services/tlpe/tlpe-sync-transaction-ids"
import { isTlpeRefundOrReversalSucceeded } from "@/services/tlpe/tlpe-status"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { VisaSrcService } from "@/services/visa-src/visa-src.service"
import { visaSrcDevSimulateEnabled } from "@/services/visa-src/visa-src.client"
import type { TlpeUndoPaymentResult } from "@/services/tlpe/tlpe-refund"

import { preferredTlpeUndoAction } from "./lib/payment-settlement"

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
	return env.NODE_ENV === "development" || tlpe.isDevSimulateEnabled()
}

type PaymentRow = typeof paymentIntents.$inferSelect
type RefundRequestRow = typeof paymentRefundRequests.$inferSelect

export type PaymentRefundRequestDto = {
	id: string
	paymentIntentId: string
	appointmentId: string | null
	reason: string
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
				this.log.warn(
					`TLPE sync before refund failed for intent ${intent.id}`,
					error as Error
				)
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
	}): Promise<PaymentRefundRequestDto[]> {
		const statusFilter = filter?.status ?? "pending_approval"
		const rows = await db
			.select({ request: paymentRefundRequests, intent: paymentIntents })
			.from(paymentRefundRequests)
			.innerJoin(paymentIntents, eq(paymentRefundRequests.paymentIntentId, paymentIntents.id))
			.where(
				statusFilter === "all" ? undefined : eq(paymentRefundRequests.status, "pending_approval")
			)
			.orderBy(desc(paymentRefundRequests.createdAt))

		return rows.map(({ request, intent }) => this.shapeRefundRequest(request, intent))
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

		const now = new Date()
		const [request] = await db
			.insert(paymentRefundRequests)
			.values({
				paymentIntentId: input.paymentIntent.id,
				appointmentId: input.appointmentId,
				reason: "Appointment cancelled by client",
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
			throw new ORPCError("BAD_REQUEST", { message: "Only pending refund requests can be rejected" })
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

	async approveRefundRequest(input: {
		requestId: string
		actorUserId: string
	}): Promise<PaymentRefundRequestDto> {
		const [row] = await db
			.select({ request: paymentRefundRequests, intent: paymentIntents })
			.from(paymentRefundRequests)
			.innerJoin(paymentIntents, eq(paymentRefundRequests.paymentIntentId, paymentIntents.id))
			.where(eq(paymentRefundRequests.id, input.requestId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Refund request not found" })
		if (row.request.status !== "pending_approval") {
			throw new ORPCError("BAD_REQUEST", { message: "Only pending refund requests can be approved" })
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
			const outcome = await this.executeRefund({
				intent: row.intent,
				reason: row.request.reason,
				actorUserId: input.actorUserId,
				trigger: "admin_approved_request",
				refundRequestId: row.request.id,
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
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to finalize refund request" })
			}
			return this.shapeRefundRequest(updated, outcome.intent)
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
	}): Promise<PaymentRow> {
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
		}).then(outcome => outcome.intent)
	}

	async executeRefund(input: {
		intent: PaymentRow
		reason: string
		actorUserId: string
		trigger: "admin_direct" | "admin_approved_request"
		refundRequestId?: string
	}): Promise<{ intent: PaymentRow; attemptStatus: "succeeded" | "pending" | "failed" }> {
		if (input.intent.provider === "visa_src") {
			return this.executeVisaSrcRefund(input)
		}

		if (!this.tlpe.isConfigured()) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "TLPE is not configured" })
		}

		const transactionId = await this.resolveRefundableTlpeTransactionId(input.intent)
		const preferred = preferredTlpeUndoAction(input.intent)
		const alternate: "reversal" | "refund" = preferred === "reversal" ? "refund" : "reversal"

		const first = await this.callTlpeUndo(preferred, transactionId, input.reason)
		let result = first
		let second: TlpeUndoPaymentResult | null = null

		if (!first.succeeded && !first.pending) {
			second = await this.callTlpeUndo(alternate, transactionId, input.reason)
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
				amountPhp: input.intent.amount,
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
				return this.completeLocalDevRefund(input, transactionId, first, second)
			}
			throw new ORPCError("BAD_REQUEST", {
				message: formatTlpeUndoFailureMessage(preferred, first, second),
			})
		}

		if (result.succeeded) {
			const [updated] = await db
				.update(paymentIntents)
				.set({
					status: "refunded",
					refundedAt: now,
					refundReason: input.reason,
					settlementStatus: "not_applicable",
					settlementDueAt: null,
					updatedAt: now,
				})
				.where(eq(paymentIntents.id, input.intent.id))
				.returning()
			if (!updated) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update payment intent" })
			}
			return { intent: updated, attemptStatus: "succeeded" }
		}

		return { intent: input.intent, attemptStatus: "pending" }
	}

	private async executeVisaSrcRefund(input: {
		intent: PaymentRow
		reason: string
		actorUserId: string
		trigger: "admin_direct" | "admin_approved_request"
		refundRequestId?: string
	}): Promise<{ intent: PaymentRow; attemptStatus: "succeeded" | "pending" | "failed" }> {
		await this.assertRefundablePayment(input.intent)
		if (!this.visaSrc.isEnabled()) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Visa Click to Pay is not enabled",
			})
		}

		const acquirerReference = this.resolveVisaSrcAcquirerReference(input.intent)
		const refund = await this.visaSrc.refundPayment({
			intentId: input.intent.id,
			amountPhp: input.intent.amount,
			acquirerReference,
			reason: input.reason,
		})

		const now = new Date()
		const attemptStatus: "succeeded" | "failed" = refund.succeeded ? "succeeded" : "failed"
		await db.insert(paymentRefundAttempts).values({
			paymentIntentId: input.intent.id,
			refundRequestId: input.refundRequestId ?? null,
			kind: "refund",
			amountPhp: input.intent.amount,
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
				const [updated] = await db
					.update(paymentIntents)
					.set({
						status: "refunded",
						refundedAt: now,
						refundReason: input.reason,
						settlementStatus: "not_applicable",
						settlementDueAt: null,
						updatedAt: now,
					})
					.where(eq(paymentIntents.id, input.intent.id))
					.returning()
				if (!updated) {
					throw new ORPCError("INTERNAL_SERVER_ERROR", {
						message: "Failed to update payment intent",
					})
				}
				return { intent: updated, attemptStatus: "succeeded" }
			}
			throw new ORPCError("BAD_REQUEST", {
				message: refund.statusDescription || "Visa Click to Pay refund failed",
			})
		}

		const [updated] = await db
			.update(paymentIntents)
			.set({
				status: "refunded",
				refundedAt: now,
				refundReason: input.reason,
				settlementStatus: "not_applicable",
				settlementDueAt: null,
				updatedAt: now,
			})
			.where(eq(paymentIntents.id, input.intent.id))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update payment intent" })
		}
		return { intent: updated, attemptStatus: "succeeded" }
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

				await db
					.update(paymentIntents)
					.set({
						status: "refunded",
						refundedAt: now,
						refundReason: attempt.reason,
						settlementStatus: "not_applicable",
						settlementDueAt: null,
						updatedAt: now,
					})
					.where(eq(paymentIntents.id, intent.id))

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

	private async callTlpeUndo(
		kind: "reversal" | "refund",
		transactionId: string,
		reason: string
	): Promise<TlpeUndoPaymentResult> {
		const payload = { transactionId, reason }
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
		},
		transactionId: string,
		first: TlpeUndoPaymentResult,
		second: TlpeUndoPaymentResult | null
	): Promise<{ intent: PaymentRow; attemptStatus: "succeeded" | "pending" | "failed" }> {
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
			amountPhp: input.intent.amount,
			reason: input.reason,
			tlpeTransactionId: transactionId,
			tlpeStatusCode: "LOCAL.DEV",
			tlpeStatusDescription: `Local dev refund fallback after TLPE undo failed. ${note}`,
			status: "succeeded",
			actorUserId: input.actorUserId,
			trigger: input.trigger,
			createdAt: now,
		})

		const [updated] = await db
			.update(paymentIntents)
			.set({
				status: "refunded",
				refundedAt: now,
				refundReason: input.reason,
				settlementStatus: "not_applicable",
				settlementDueAt: null,
				updatedAt: now,
			})
			.where(eq(paymentIntents.id, input.intent.id))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update payment intent" })
		}
		return { intent: updated, attemptStatus: "succeeded" }
	}
}
