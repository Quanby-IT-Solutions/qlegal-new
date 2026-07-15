import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, gt, inArray, isNotNull } from "drizzle-orm"

import type {
	ClientCancelPreview,
	Wallet,
	WalletApplyToQuoteResult,
	WalletLedgerEntry,
	WalletRemoveFromQuoteResult,
	WalletRequestRefundResult,
} from "@repo/contracts"
import { CLIENT_CANCELLATION_FEE_PHP } from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	clientWalletLedger,
	clientWallets,
	paymentIntents,
	type ClientWalletLedgerEntryType,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { tryConfirmAppointmentAfterOnlineBookingPayment } from "@/modules/v1/appointments/lib/confirm-booking-quote-payment"
import { computeMeetingPaymentBreakdown } from "@/modules/v1/appointments/lib/meeting-payment-breakdown"
import { resolveMeetingSessionFeeTotal } from "@/modules/v1/appointments/lib/resolve-meeting-session-fee-total"
import { tryFinalizeDocumentReviewAfterQuotePayment } from "@/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment"
import { EventsService } from "@/modules/v1/events/events.service"
import { PaymentRefundService } from "@/modules/v1/payments/payment-refund.service"

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

type PaymentIntentRow = typeof paymentIntents.$inferSelect
type LedgerRow = typeof clientWalletLedger.$inferSelect

function shapeLedger(row: LedgerRow): WalletLedgerEntry {
	return {
		id: row.id,
		amountPhp: row.amountPhp,
		balanceAfterPhp: row.balanceAfterPhp,
		remainingPhp: row.remainingPhp,
		entryType: row.entryType,
		appointmentId: row.appointmentId,
		paymentIntentId: row.paymentIntentId,
		refundRequestId: row.refundRequestId,
		createdAt: row.createdAt.toISOString(),
	}
}

@Injectable()
export class WalletService {
	constructor(
		private readonly events: EventsService,
		private readonly refunds: PaymentRefundService
	) {}

	async getWallet(ctx: QlegalSessionContext | null): Promise<Wallet> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return this.loadWallet(ctx.userId)
	}

	async listLedger(
		ctx: QlegalSessionContext | null,
		input: { limit?: number }
	): Promise<{ items: WalletLedgerEntry[] }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const limit = input.limit ?? 50
		const rows = await db
			.select()
			.from(clientWalletLedger)
			.where(eq(clientWalletLedger.userId, ctx.userId))
			.orderBy(desc(clientWalletLedger.createdAt))
			.limit(limit)
		return { items: rows.map(shapeLedger) }
	}

	async loadAvailableBalancePhp(userId: string): Promise<number> {
		const [row] = await db
			.select({ availableBalancePhp: clientWallets.availableBalancePhp })
			.from(clientWallets)
			.where(eq(clientWallets.userId, userId))
			.limit(1)
		return row?.availableBalancePhp ?? 0
	}

	async loadWallet(userId: string): Promise<Wallet> {
		const [wallet] = await db
			.select()
			.from(clientWallets)
			.where(eq(clientWallets.userId, userId))
			.limit(1)
		const recent = await db
			.select()
			.from(clientWalletLedger)
			.where(eq(clientWalletLedger.userId, userId))
			.orderBy(desc(clientWalletLedger.createdAt))
			.limit(20)
		const pendingRefundPhp = recent
			.filter(r => r.entryType === "refund_pending")
			.reduce((sum, r) => sum + Math.abs(r.amountPhp), 0)
		return {
			availableBalancePhp: wallet?.availableBalancePhp ?? 0,
			recentLedger: recent.map(shapeLedger),
			pendingRefundPhp,
			updatedAt: wallet?.updatedAt.toISOString(),
		}
	}

	/**
	 * Sum of wallet amounts already applied to this appointment (for payment status).
	 */
	async walletAppliedPhpForAppointment(appointmentId: string): Promise<number> {
		const rows = await db
			.select({ amountPhp: clientWalletLedger.amountPhp, entryType: clientWalletLedger.entryType })
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.appointmentId, appointmentId),
					inArray(clientWalletLedger.entryType, ["quote_apply", "quote_apply_reversal"])
				)
			)
		let applied = 0
		for (const r of rows) {
			if (r.entryType === "quote_apply") applied += Math.abs(r.amountPhp)
			else applied -= Math.abs(r.amountPhp)
		}
		return Math.max(0, applied)
	}

	/**
	 * Undo quote_apply debits when an appointment is cancelled so wallet funds are not stranded.
	 * Does not charge the client cancellation fee — that remains client-cancel only.
	 */
	async restoreQuoteApplyOnCancel(input: {
		userId: string
		appointmentId: string
		cancelledBy: "client" | "enp"
	}): Promise<number> {
		return db.transaction(async tx => {
			const applies = await tx
				.select()
				.from(clientWalletLedger)
				.where(
					and(
						eq(clientWalletLedger.userId, input.userId),
						eq(clientWalletLedger.appointmentId, input.appointmentId),
						eq(clientWalletLedger.entryType, "quote_apply")
					)
				)
				.orderBy(asc(clientWalletLedger.createdAt))

			if (applies.length === 0) return 0

			const alreadyReversed = await tx
				.select({ sourceLedgerId: clientWalletLedger.sourceLedgerId })
				.from(clientWalletLedger)
				.where(
					and(
						eq(clientWalletLedger.userId, input.userId),
						eq(clientWalletLedger.appointmentId, input.appointmentId),
						eq(clientWalletLedger.entryType, "quote_apply_reversal")
					)
				)
			const reversedApplyIds = new Set(
				alreadyReversed.map(r => r.sourceLedgerId).filter((id): id is string => Boolean(id))
			)

			let restoredPhp = 0
			for (const apply of applies) {
				if (reversedApplyIds.has(apply.id)) continue
				const take = Math.abs(apply.amountPhp)
				if (take <= 0) continue

				if (apply.sourceLedgerId) {
					const [src] = await tx
						.select()
						.from(clientWalletLedger)
						.where(eq(clientWalletLedger.id, apply.sourceLedgerId))
						.limit(1)
					if (src && typeof src.remainingPhp === "number") {
						await tx
							.update(clientWalletLedger)
							.set({ remainingPhp: src.remainingPhp + take })
							.where(eq(clientWalletLedger.id, src.id))
					}
				}

				await this.appendLedgerTx(tx, {
					userId: input.userId,
					amountPhp: take,
					entryType: "quote_apply_reversal",
					appointmentId: input.appointmentId,
					paymentIntentId: apply.paymentIntentId,
					sourceLedgerId: apply.id,
					metadata: { cancelledBy: input.cancelledBy, restoredApplyId: apply.id },
				})
				restoredPhp += take
			}

			return restoredPhp
		})
	}

	async creditFromCancelledMeeting(input: {
		userId: string
		appointmentId: string
		intent: PaymentIntentRow
		reason: string
		cancelledBy: "client" | "enp"
	}): Promise<{ creditedPhp: number; balancePhp: number }> {
		const amountPhp = Math.floor(input.intent.amount)
		if (amountPhp <= 0) {
			return { creditedPhp: 0, balancePhp: await this.loadAvailableBalancePhp(input.userId) }
		}

		return db.transaction(async tx => {
			const existing = await tx
				.select({ id: clientWalletLedger.id })
				.from(clientWalletLedger)
				.where(
					and(
						eq(clientWalletLedger.paymentIntentId, input.intent.id),
						inArray(clientWalletLedger.entryType, ["cancel_credit", "migration"])
					)
				)
				.limit(1)
			if (existing[0]) {
				const bal = await this.loadAvailableBalancePhpTx(tx, input.userId)
				return { creditedPhp: 0, balancePhp: bal }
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

			const balancePhp = await this.appendLedgerTx(tx, {
				userId: input.userId,
				amountPhp,
				entryType: "cancel_credit",
				remainingPhp: amountPhp,
				appointmentId: input.appointmentId,
				paymentIntentId: input.intent.id,
				metadata: {
					cancelledBy: input.cancelledBy,
					reason: input.reason.slice(0, 500),
				},
			})

			return { creditedPhp: amountPhp, balancePhp }
		})
	}

	async debitCancellationFee(input: {
		userId: string
		appointmentId: string
		feePhp?: number
	}): Promise<number> {
		const feePhp = input.feePhp ?? CLIENT_CANCELLATION_FEE_PHP
		return db.transaction(async tx => {
			const bal = await this.loadAvailableBalancePhpTx(tx, input.userId)
			if (bal < feePhp) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Insufficient QLegal Wallet balance to cover the ₱${feePhp} cancellation fee. Pay the fee first, then cancel.`,
				})
			}
			await this.allocateFromCreditsTx(tx, {
				userId: input.userId,
				amountPhp: feePhp,
				debitEntryType: "cancellation_fee",
				appointmentId: input.appointmentId,
				metadata: { feePhp },
			})
			return this.loadAvailableBalancePhpTx(tx, input.userId)
		})
	}

	async getClientCancelPreview(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<ClientCancelPreview> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can preview cancel fees" })
		}

		const [profile] = await db
			.select({ count: clientProfiles.appointmentCancellationCount })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, ctx.userId))
			.limit(1)
		const cancelCount = profile?.count ?? 0
		const isFirstFreeCancellation = cancelCount < 1
		const cancellationFeePhp = isFirstFreeCancellation ? 0 : CLIENT_CANCELLATION_FEE_PHP

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.orderBy(desc(paymentIntents.paidAt))
			.limit(1)

		const creditToWalletPhp = intent ? Math.floor(intent.amount) : 0
		const walletBalancePhp = await this.loadAvailableBalancePhp(ctx.userId)
		const projectedBalance = walletBalancePhp + creditToWalletPhp
		const requiresCancellationFeePayment =
			cancellationFeePhp > 0 && projectedBalance < cancellationFeePhp
		const netWalletAfterCancelPhp = projectedBalance - cancellationFeePhp

		return {
			appointmentId,
			isFirstFreeCancellation,
			cancellationFeePhp,
			walletBalancePhp,
			creditToWalletPhp,
			requiresCancellationFeePayment,
			netWalletAfterCancelPhp,
		}
	}

	async applyToQuote(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string },
		opts?: { quoteTotalPhp?: number }
	): Promise<WalletApplyToQuoteResult> {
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
				message: "Only the client can apply wallet balance to this quote",
			})
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wallet can only be applied while a booking quote is awaiting payment",
			})
		}

		const alreadyApplied = await this.walletAppliedPhpForAppointment(row.id)
		const quoteTotal =
			typeof opts?.quoteTotalPhp === "number" && opts.quoteTotalPhp > 0
				? Math.floor(opts.quoteTotalPhp)
				: await this.resolveQuoteTotalPhp(row.id)
		if (quoteTotal <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "No session fees are set on this quote" })
		}
		const remainingDueBefore = Math.max(0, quoteTotal - alreadyApplied)
		if (remainingDueBefore <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This quote is already fully covered",
			})
		}

		const balance = await this.loadAvailableBalancePhp(ctx.userId)
		if (balance <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "QLegal Wallet balance is empty" })
		}

		const applyPhp = Math.min(balance, remainingDueBefore)

		const availableBalancePhp = await db.transaction(async tx => {
			await this.allocateFromCreditsTx(tx, {
				userId: ctx.userId!,
				amountPhp: applyPhp,
				debitEntryType: "quote_apply",
				appointmentId: row.id,
				metadata: { quoteTotalPhp: quoteTotal },
			})
			return this.loadAvailableBalancePhpTx(tx, ctx.userId!)
		})

		const remainingDuePhp = remainingDueBefore - applyPhp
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

		return {
			appliedPhp: applyPhp,
			remainingDuePhp,
			availableBalancePhp,
			fullyCovered,
			appointmentId: row.id,
			appointmentStatus,
		}
	}

	async removeFromQuote(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string }
	): Promise<WalletRemoveFromQuoteResult> {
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
				message: "Only the client can remove wallet balance from this quote",
			})
		}
		if (row.status !== "quote_sent") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wallet can only be removed while a booking quote is awaiting payment",
			})
		}

		const restoredPhp = await this.restoreQuoteApplyOnCancel({
			userId: ctx.userId,
			appointmentId: row.id,
			cancelledBy: "client",
		})
		if (restoredPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No QLegal Wallet balance is applied to this quote",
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
		const availableBalancePhp = await this.loadAvailableBalancePhp(ctx.userId)

		const payload = { appointmentId: row.id, status: "refresh" as const }
		this.events.emitToUser(row.clientUserId, "appointments:payment-updated", payload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:payment-updated", payload)
		}

		return {
			restoredPhp,
			availableBalancePhp,
			amountDuePhp: quoteTotal,
			appointmentId: row.id,
		}
	}

	async requestRefund(
		ctx: QlegalSessionContext | null,
		input: { amountPhp?: number }
	): Promise<WalletRequestRefundResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const balance = await this.loadAvailableBalancePhp(ctx.userId)
		const requestedPhp = input.amountPhp ?? balance
		if (requestedPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "No wallet balance to refund" })
		}
		if (requestedPhp > balance) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Refund amount exceeds QLegal Wallet balance",
			})
		}

		const credits = await db
			.select()
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.userId, ctx.userId),
					inArray(clientWalletLedger.entryType, ["cancel_credit", "migration"]),
					isNotNull(clientWalletLedger.remainingPhp),
					gt(clientWalletLedger.remainingPhp, 0),
					isNotNull(clientWalletLedger.paymentIntentId)
				)
			)
			.orderBy(asc(clientWalletLedger.createdAt))

		/** Full-intent refunds only: credits never drawn down. */
		const refundable = credits.filter(
			c => c.remainingPhp != null && c.remainingPhp === c.amountPhp && c.paymentIntentId
		)

		let remaining = requestedPhp
		const allocations: Array<{ credit: LedgerRow; take: number }> = []
		for (const credit of refundable) {
			if (remaining <= 0) break
			const take = Math.min(credit.remainingPhp!, remaining)
			if (take !== credit.amountPhp) {
				continue
			}
			allocations.push({ credit, take })
			remaining -= take
		}

		if (remaining > 0) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Some wallet balance was already used toward a quote and cannot be refunded to the original payment method. Use the remaining balance on a quote, or request a refund of unused credits only.",
			})
		}

		const refundRequestIds: string[] = []

		for (const { credit, take } of allocations) {
			const [intent] = await db
				.select()
				.from(paymentIntents)
				.where(eq(paymentIntents.id, credit.paymentIntentId!))
				.limit(1)
			if (!intent || intent.status !== "succeeded") {
				throw new ORPCError("BAD_REQUEST", {
					message: "A wallet credit payment is no longer refundable",
				})
			}

			const request = await this.refunds.createWalletRefundRequest({
				paymentIntent: intent,
				clientUserId: ctx.userId,
				amountPhp: take,
				sourceLedgerId: credit.id,
			})
			if (!request) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Unable to create a refund request for a wallet credit",
				})
			}
			refundRequestIds.push(request.id)

			await db.transaction(async tx => {
				await this.appendLedgerTx(tx, {
					userId: ctx.userId!,
					amountPhp: -take,
					entryType: "refund_pending",
					paymentIntentId: intent.id,
					refundRequestId: request.id,
					sourceLedgerId: credit.id,
					metadata: { reserved: true },
				})
				await tx
					.update(clientWalletLedger)
					.set({ remainingPhp: 0 })
					.where(eq(clientWalletLedger.id, credit.id))
			})
		}

		const availableBalancePhp = await this.loadAvailableBalancePhp(ctx.userId)
		return {
			requestedPhp,
			availableBalancePhp,
			refundRequestIds,
		}
	}

	async finalizeWalletRefundCompleted(refundRequestId: string): Promise<void> {
		const pending = await db
			.select()
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.refundRequestId, refundRequestId),
					eq(clientWalletLedger.entryType, "refund_pending")
				)
			)
			.limit(1)
		if (!pending[0]) return

		await db.transaction(async tx => {
			await this.appendLedgerTx(tx, {
				userId: pending[0]!.userId,
				amountPhp: 0,
				entryType: "refund_completed",
				paymentIntentId: pending[0]!.paymentIntentId,
				refundRequestId,
				sourceLedgerId: pending[0]!.sourceLedgerId,
				metadata: { completedFrom: pending[0]!.id },
				skipBalanceUpdate: true,
			})
		})
	}

	async createCancellationFeePayment(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string }
	): Promise<{
		paymentIntentId: string
		amountPhp: number
		status: string
		checkoutUrl?: string | null
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const preview = await this.getClientCancelPreview(ctx, input.appointmentId)
		if (!preview.requiresCancellationFeePayment) {
			throw new ORPCError("BAD_REQUEST", {
				message: "A separate cancellation fee payment is not required for this appointment",
			})
		}

		const existing = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, input.appointmentId),
					eq(paymentIntents.userId, ctx.userId),
					eq(paymentIntents.purpose, "cancellation_fee"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.limit(1)
		if (existing[0]) {
			return {
				paymentIntentId: existing[0].id,
				amountPhp: Math.floor(existing[0].amount),
				status: existing[0].status,
				checkoutUrl: null,
			}
		}

		const feePhp = CLIENT_CANCELLATION_FEE_PHP
		const now = new Date()
		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: ctx.userId,
				appointmentId: input.appointmentId,
				amount: feePhp,
				currency: "PHP",
				status: "succeeded",
				description: `Appointment cancellation fee · ${input.appointmentId}`,
				purpose: "cancellation_fee",
				provider: "stub",
				externalId: `cancel_fee_${now.getTime()}`,
				paidAt: now,
				metadata: { cancellationFee: true },
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not create cancellation fee payment",
			})
		}

		return {
			paymentIntentId: intent.id,
			amountPhp: feePhp,
			status: intent.status,
			checkoutUrl: null,
		}
	}

	async restoreWalletRefundRejected(refundRequestId: string): Promise<void> {
		const pending = await db
			.select()
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.refundRequestId, refundRequestId),
					eq(clientWalletLedger.entryType, "refund_pending")
				)
			)
			.limit(1)
		if (!pending[0]) return

		const restorePhp = Math.abs(pending[0].amountPhp)
		await db.transaction(async tx => {
			await this.appendLedgerTx(tx, {
				userId: pending[0]!.userId,
				amountPhp: restorePhp,
				entryType: "refund_rejected",
				remainingPhp: restorePhp,
				paymentIntentId: pending[0]!.paymentIntentId,
				refundRequestId,
				sourceLedgerId: pending[0]!.sourceLedgerId,
				metadata: { restoredFrom: pending[0]!.id },
			})
			if (pending[0]!.sourceLedgerId) {
				await tx
					.update(clientWalletLedger)
					.set({ remainingPhp: restorePhp })
					.where(eq(clientWalletLedger.id, pending[0]!.sourceLedgerId))
			}
		})
	}

	private async resolveQuoteTotalPhp(appointmentId: string): Promise<number> {
		/** Same fee source as booking-quote status / checkout (document fees, not type snapshots). */
		const notarialFeePhp = await resolveMeetingSessionFeeTotal(appointmentId)
		return computeMeetingPaymentBreakdown(notarialFeePhp).totalPhp
	}

	private async loadAvailableBalancePhpTx(tx: DbTx, userId: string): Promise<number> {
		const [row] = await tx
			.select({ availableBalancePhp: clientWallets.availableBalancePhp })
			.from(clientWallets)
			.where(eq(clientWallets.userId, userId))
			.limit(1)
		return row?.availableBalancePhp ?? 0
	}

	private async ensureWalletTx(tx: DbTx, userId: string): Promise<void> {
		await tx
			.insert(clientWallets)
			.values({
				userId,
				availableBalancePhp: 0,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing()
	}

	private async appendLedgerTx(
		tx: DbTx,
		input: {
			userId: string
			amountPhp: number
			entryType: ClientWalletLedgerEntryType
			remainingPhp?: number | null
			appointmentId?: string | null
			paymentIntentId?: string | null
			refundRequestId?: string | null
			sourceLedgerId?: string | null
			metadata?: Record<string, unknown> | null
			skipBalanceUpdate?: boolean
		}
	): Promise<number> {
		await this.ensureWalletTx(tx, input.userId)
		const now = new Date()

		let balanceAfter = await this.loadAvailableBalancePhpTx(tx, input.userId)
		if (!input.skipBalanceUpdate && input.amountPhp !== 0) {
			balanceAfter = balanceAfter + input.amountPhp
			if (balanceAfter < 0) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Insufficient QLegal Wallet balance",
				})
			}
			await tx
				.update(clientWallets)
				.set({ availableBalancePhp: balanceAfter, updatedAt: now })
				.where(eq(clientWallets.userId, input.userId))
		}

		await tx.insert(clientWalletLedger).values({
			userId: input.userId,
			amountPhp: input.amountPhp,
			balanceAfterPhp: balanceAfter,
			remainingPhp: input.remainingPhp ?? null,
			entryType: input.entryType,
			appointmentId: input.appointmentId ?? null,
			paymentIntentId: input.paymentIntentId ?? null,
			refundRequestId: input.refundRequestId ?? null,
			sourceLedgerId: input.sourceLedgerId ?? null,
			metadata: input.metadata ?? null,
			createdAt: now,
		})

		return balanceAfter
	}

	private async allocateFromCreditsTx(
		tx: DbTx,
		input: {
			userId: string
			amountPhp: number
			debitEntryType: "quote_apply" | "cancellation_fee" | "refund_pending"
			appointmentId?: string
			metadata?: Record<string, unknown>
		}
	): Promise<void> {
		const credits = await tx
			.select()
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.userId, input.userId),
					inArray(clientWalletLedger.entryType, ["cancel_credit", "migration"]),
					isNotNull(clientWalletLedger.remainingPhp),
					gt(clientWalletLedger.remainingPhp, 0)
				)
			)
			.orderBy(asc(clientWalletLedger.createdAt))

		let remaining = input.amountPhp
		for (const credit of credits) {
			if (remaining <= 0) break
			const available = credit.remainingPhp ?? 0
			if (available <= 0) continue
			const take = Math.min(available, remaining)
			await tx
				.update(clientWalletLedger)
				.set({ remainingPhp: available - take })
				.where(eq(clientWalletLedger.id, credit.id))

			await this.appendLedgerTx(tx, {
				userId: input.userId,
				amountPhp: -take,
				entryType: input.debitEntryType,
				appointmentId: input.appointmentId ?? null,
				paymentIntentId: credit.paymentIntentId,
				sourceLedgerId: credit.id,
				metadata: input.metadata ?? null,
			})
			remaining -= take
		}

		if (remaining > 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Insufficient QLegal Wallet credit allocation",
			})
		}
	}
}
