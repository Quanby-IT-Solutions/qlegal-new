import { forwardRef, Inject, Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, gt, inArray, isNotNull, sql } from "drizzle-orm"

import {
	CLIENT_CANCELLATION_FEE_PHP,
	WALLET_REFUND_MIN_PHP,
	type ClientCancelPreview,
	type EnpWallet,
	type EnpWalletLedgerEntry,
	type Wallet,
	type WalletApplyToQuoteResult,
	type WalletLedgerEntry,
	type WalletRemoveFromQuoteResult,
	type WalletRequestRefundResult,
} from "@repo/contracts"
import {
	appointments,
	clientCancellationFeeDebts,
	clientProfiles,
	clientWalletLedger,
	clientWallets,
	enbAccessRequests,
	enpWalletLedger,
	enpWallets,
	paymentIntents,
	type ClientCancellationFeeDebtReason,
	type ClientWalletLedgerEntryType,
	type EnpWalletLedgerEntryType,
} from "@repo/db/schema"

import { esnappedEnabled } from "@/services/esnapped/esnapped.client"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"
import { tryConfirmAppointmentAfterOnlineBookingPayment } from "@/modules/v1/appointments/lib/confirm-booking-quote-payment"
import {
	computeMeetingPaymentBreakdown,
	estimateAppointmentQreditsConsumed,
} from "@/modules/v1/appointments/lib/meeting-payment-breakdown"
import { resolveMeetingSessionFeeTotal } from "@/modules/v1/appointments/lib/resolve-meeting-session-fee-total"
import { tryFinalizeDocumentReviewAfterQuotePayment } from "@/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment"
import { EventsService } from "@/modules/v1/events/events.service"
import { GoogleCalendarService } from "@/modules/v1/google-calendar/google-calendar.service"
import {
	atomicAdjustClientWalletPhp,
	atomicAdjustEnpWalletPhp,
} from "@/modules/v1/payments/lib/atomic-balance"
import { PaymentRefundService } from "@/modules/v1/payments/payment-refund.service"

import {
	allocateNoShowFeeFromPaymentPhp,
	CLIENT_NO_SHOW_FEE_TRIGGER,
} from "./lib/client-no-show-fee"
import { enpLedgerEntryTypeForDebtReason } from "./lib/deferred-cancellation-fee"

const getDocumentReviewRequestsService = () =>
	require("../document-review-requests/document-review-requests.service")
		.DocumentReviewRequestsService as typeof import("../document-review-requests/document-review-requests.service").DocumentReviewRequestsService

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

type PaymentIntentRow = typeof paymentIntents.$inferSelect
type LedgerRow = typeof clientWalletLedger.$inferSelect

function shapeLedger(
	row: LedgerRow,
	appointmentTitleById?: Map<string, string>
): WalletLedgerEntry {
	return {
		id: row.id,
		amountPhp: row.amountPhp,
		balanceAfterPhp: row.balanceAfterPhp,
		remainingPhp: row.remainingPhp,
		entryType: row.entryType,
		appointmentId: row.appointmentId,
		appointmentTitle: row.appointmentId
			? (appointmentTitleById?.get(row.appointmentId) ?? null)
			: null,
		paymentIntentId: row.paymentIntentId,
		refundRequestId: row.refundRequestId,
		createdAt: row.createdAt.toISOString(),
	}
}

type EnpLedgerRow = typeof enpWalletLedger.$inferSelect

function shapeEnpLedger(row: EnpLedgerRow): EnpWalletLedgerEntry {
	return {
		id: row.id,
		amountPhp: row.amountPhp,
		balanceAfterPhp: row.balanceAfterPhp,
		entryType: row.entryType,
		appointmentId: row.appointmentId,
		paymentIntentId: row.paymentIntentId,
		createdAt: row.createdAt.toISOString(),
	}
}

function requireWorkspaceSubOrgId(workspaceSubOrgId: string | null | undefined): string {
	const id = workspaceSubOrgId?.trim()
	if (!id) {
		throw new ORPCError("BAD_REQUEST", { message: "No active workspace" })
	}
	return id
}

@Injectable()
export class WalletService {
	constructor(
		private readonly events: EventsService,
		private readonly refunds: PaymentRefundService,
		@Inject(forwardRef(() => getDocumentReviewRequestsService()))
		private readonly documentReviewRequests: InstanceType<
			ReturnType<typeof getDocumentReviewRequestsService>
		>,
		private readonly googleCalendar: GoogleCalendarService
	) {}

	private enqueueIndependentEnpCalendarSync(appointmentId: string): void {
		// Calendar synchronization is intentionally best-effort; reconciliation will retry it.
		void this.googleCalendar.enqueueEnpAppointmentSync(appointmentId).catch(() => undefined)
	}

	private async appointmentTitlesById(
		appointmentIds: Array<string | null | undefined>
	): Promise<Map<string, string>> {
		const ids = [...new Set(appointmentIds.filter((id): id is string => Boolean(id)))]
		if (ids.length === 0) return new Map()
		const rows = await db
			.select({ id: appointments.id, title: appointments.title })
			.from(appointments)
			.where(inArray(appointments.id, ids))
		return new Map(rows.map(r => [r.id, r.title]))
	}

	/** Resolve workspace for wallet ops when only userId is known (prefer personal). */
	private async resolvePersonalWorkspaceSubOrgId(userId: string): Promise<string> {
		const [client] = await db
			.select({ subOrgId: clientProfiles.subOrgId, firmSubOrgId: clientProfiles.firmSubOrgId })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		if (client?.subOrgId) return client.subOrgId
		const { ensureClientPersonalSubOrgId } = await import("@/common/session/resolve-user-workspace")
		return ensureClientPersonalSubOrgId(userId)
	}

	private async resolveWorkspaceForAppointment(
		userId: string,
		appointmentId: string | null | undefined
	): Promise<string> {
		if (appointmentId) {
			const [row] = await db
				.select({ workspaceSubOrgId: appointments.workspaceSubOrgId })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (row?.workspaceSubOrgId) return row.workspaceSubOrgId
		}
		return this.resolvePersonalWorkspaceSubOrgId(userId)
	}

	/** Active workspace from session; create personal org when missing. */
	private async workspaceFromCtx(ctx: QlegalSessionContext): Promise<string> {
		if (ctx.activeSubOrgId?.trim()) return ctx.activeSubOrgId.trim()
		const { ensureClientPersonalSubOrgId } = await import("@/common/session/resolve-user-workspace")
		return ensureClientPersonalSubOrgId(ctx.userId)
	}

	private workspaceFromIntentMetadata(
		intent: PaymentIntentRow,
		fallbackUserId: string
	): Promise<string> {
		const meta =
			intent.metadata && typeof intent.metadata === "object"
				? (intent.metadata as Record<string, unknown>)
				: null
		const fromMeta =
			typeof meta?.workspaceSubOrgId === "string" ? meta.workspaceSubOrgId.trim() : ""
		if (fromMeta) return Promise.resolve(fromMeta)
		return this.resolvePersonalWorkspaceSubOrgId(fallbackUserId)
	}

	async getWallet(ctx: QlegalSessionContext | null): Promise<Wallet> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		return this.loadWallet(ctx.userId, workspaceSubOrgId)
	}

	async listLedger(
		ctx: QlegalSessionContext | null,
		input: { limit?: number }
	): Promise<{ items: WalletLedgerEntry[] }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const limit = input.limit ?? 50
		const rows = await db
			.select()
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.userId, ctx.userId),
					eq(clientWalletLedger.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.orderBy(desc(clientWalletLedger.createdAt))
			.limit(limit)
		const titles = await this.appointmentTitlesById(rows.map(r => r.appointmentId))
		return { items: rows.map(row => shapeLedger(row, titles)) }
	}

	async getEnpEarnings(ctx: QlegalSessionContext | null): Promise<EnpWallet> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return this.loadEnpWallet(ctx.userId)
	}

	async listEnpEarningsLedger(
		ctx: QlegalSessionContext | null,
		input: { limit?: number }
	): Promise<{ items: EnpWalletLedgerEntry[] }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const limit = input.limit ?? 50
		const rows = await db
			.select()
			.from(enpWalletLedger)
			.where(eq(enpWalletLedger.userId, ctx.userId))
			.orderBy(desc(enpWalletLedger.createdAt))
			.limit(limit)
		return { items: rows.map(shapeEnpLedger) }
	}

	async loadAvailableBalancePhp(
		userId: string,
		workspaceSubOrgId?: string | null
	): Promise<number> {
		const ws =
			workspaceSubOrgId?.trim() || (await this.resolveClientWalletWorkspaceSubOrgId(userId))
		const [row] = await db
			.select({ availableBalancePhp: clientWallets.availableBalancePhp })
			.from(clientWallets)
			.where(and(eq(clientWallets.userId, userId), eq(clientWallets.workspaceSubOrgId, ws)))
			.limit(1)
		return row?.availableBalancePhp ?? 0
	}

	/** Prefer explicit workspace, else active user workspace, else personal org. */
	async resolveClientWalletWorkspaceSubOrgId(
		userId: string,
		preferred?: string | null
	): Promise<string> {
		if (preferred?.trim()) return preferred.trim()
		const { resolveUserWorkspace, ensureClientPersonalSubOrgId } =
			await import("@/common/session/resolve-user-workspace")
		const workspace = await resolveUserWorkspace(userId)
		if (workspace.activeSubOrgId) return workspace.activeSubOrgId
		return ensureClientPersonalSubOrgId(userId)
	}

	async loadWallet(userId: string, workspaceSubOrgId: string): Promise<Wallet> {
		const [wallet] = await db
			.select()
			.from(clientWallets)
			.where(
				and(
					eq(clientWallets.userId, userId),
					eq(clientWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		const recent = await db
			.select()
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.userId, userId),
					eq(clientWalletLedger.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.orderBy(desc(clientWalletLedger.createdAt))
			.limit(20)
		const titles = await this.appointmentTitlesById(recent.map(r => r.appointmentId))
		const pendingRefundPhp = recent
			.filter(r => r.entryType === "refund_pending")
			.reduce((sum, r) => sum + Math.abs(r.amountPhp), 0)
		return {
			availableBalancePhp: wallet?.availableBalancePhp ?? 0,
			recentLedger: recent.map(row => shapeLedger(row, titles)),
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
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.userId,
			input.appointmentId
		)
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
					workspaceSubOrgId: apply.workspaceSubOrgId ?? workspaceSubOrgId,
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
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.userId,
			input.appointmentId
		)
		const amountPhp = Math.floor(input.intent.amount)
		if (amountPhp <= 0) {
			return {
				creditedPhp: 0,
				balancePhp: await this.loadAvailableBalancePhp(input.userId, workspaceSubOrgId),
			}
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
				const bal = await this.loadAvailableBalancePhpTx(tx, input.userId, workspaceSubOrgId)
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
				workspaceSubOrgId,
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

			await this.appendEsnappedRefundReceivableTx(tx, {
				intent: input.intent,
				appointmentId: input.appointmentId,
				amountPhp,
				reason: input.reason,
			})

			return { creditedPhp: amountPhp, balancePhp }
		})
	}

	/**
	 * A superseded e-Snapped invoice (quote revised/cancelled) was paid anyway: credit the client
	 * wallet and record the ENP receivable. Idempotent per intent.
	 */
	async creditFromSupersededEsnappedInvoice(input: {
		intent: PaymentIntentRow
		reason: string
	}): Promise<{ creditedPhp: number }> {
		const amountPhp = Math.floor(input.intent.amount)
		if (input.intent.provider !== "esnapped" || amountPhp <= 0) return { creditedPhp: 0 }
		const userId = input.intent.userId
		const appointmentId = input.intent.appointmentId ?? null
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(userId, appointmentId)

		return db.transaction(async tx => {
			const [existing] = await tx
				.select({ id: clientWalletLedger.id })
				.from(clientWalletLedger)
				.where(
					and(
						eq(clientWalletLedger.paymentIntentId, input.intent.id),
						inArray(clientWalletLedger.entryType, ["cancel_credit", "migration"])
					)
				)
				.limit(1)
			if (existing) return { creditedPhp: 0 }

			await this.appendLedgerTx(tx, {
				userId,
				workspaceSubOrgId,
				amountPhp,
				entryType: "cancel_credit",
				remainingPhp: amountPhp,
				appointmentId,
				paymentIntentId: input.intent.id,
				metadata: { supersededEsnappedInvoice: true, reason: input.reason.slice(0, 500) },
			})
			await this.appendEsnappedRefundReceivableTx(tx, {
				intent: input.intent,
				appointmentId,
				amountPhp,
				reason: input.reason,
			})
			return { creditedPhp: amountPhp }
		})
	}

	/** True when a client no-show fee was already applied for this appointment. */
	async hasClientNoShowFeeForAppointment(appointmentId: string): Promise<boolean> {
		if (await this.hasCancellationFeeDebtForAppointment(appointmentId)) return true
		const rows = await db
			.select({ id: clientWalletLedger.id, metadata: clientWalletLedger.metadata })
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.appointmentId, appointmentId),
					eq(clientWalletLedger.entryType, "cancellation_fee")
				)
			)
		return rows.some(row => {
			const meta = row.metadata
			return (
				meta !== null &&
				typeof meta === "object" &&
				(meta as Record<string, unknown>).trigger === CLIENT_NO_SHOW_FEE_TRIGGER
			)
		})
	}

	/**
	 * Net the fixed no-show fee from a held meeting payment into client wallet credit +
	 * ENP earnings (fee credited to the assigned notary).
	 * Does not require pre-existing client wallet balance (unlike debitCancellationFee).
	 */
	async creditFromNoShowCancel(input: {
		userId: string
		enpUserId: string
		appointmentId: string
		intent: PaymentIntentRow
		reason: string
		graceMinutes?: number
	}): Promise<{ creditedPhp: number; feePhp: number; balancePhp: number }> {
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.userId,
			input.appointmentId
		)
		const paidPhp = Math.floor(input.intent.amount)
		const { feePhp, creditPhp } = allocateNoShowFeeFromPaymentPhp(
			paidPhp,
			CLIENT_CANCELLATION_FEE_PHP
		)
		const graceMinutes = input.graceMinutes ?? env.CLIENT_NO_SHOW_GRACE_MINUTES

		if (await this.hasClientNoShowFeeForAppointment(input.appointmentId)) {
			const balancePhp = await this.loadAvailableBalancePhp(input.userId, workspaceSubOrgId)
			return { creditedPhp: 0, feePhp: 0, balancePhp }
		}

		return db.transaction(async tx => {
			const existingCredit = await tx
				.select({ id: clientWalletLedger.id })
				.from(clientWalletLedger)
				.where(
					and(
						eq(clientWalletLedger.paymentIntentId, input.intent.id),
						inArray(clientWalletLedger.entryType, ["cancel_credit", "migration"])
					)
				)
				.limit(1)
			if (existingCredit[0]) {
				const bal = await this.loadAvailableBalancePhpTx(tx, input.userId, workspaceSubOrgId)
				return { creditedPhp: 0, feePhp: 0, balancePhp: bal }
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
						enpCancelCredit: true,
						releasedFromAppointmentId: input.appointmentId,
						releasedAt: now.toISOString(),
						releaseReason: input.reason.slice(0, 500),
						cancelledBy: "enp",
						noShowFeePhp: feePhp,
						noShowFeeTrigger: CLIENT_NO_SHOW_FEE_TRIGGER,
						noShowFeeEnpUserId: input.enpUserId,
					},
					updatedAt: now,
				})
				.where(eq(paymentIntents.id, input.intent.id))

			let balancePhp = await this.loadAvailableBalancePhpTx(tx, input.userId, workspaceSubOrgId)

			if (creditPhp > 0) {
				balancePhp = await this.appendLedgerTx(tx, {
					userId: input.userId,
					workspaceSubOrgId,
					amountPhp: creditPhp,
					entryType: "cancel_credit",
					remainingPhp: creditPhp,
					appointmentId: input.appointmentId,
					paymentIntentId: input.intent.id,
					metadata: {
						cancelledBy: "enp",
						reason: input.reason.slice(0, 500),
						trigger: CLIENT_NO_SHOW_FEE_TRIGGER,
						feePhp,
						creditedToEnpUserId: input.enpUserId,
					},
				})
			} else {
				await this.ensureWalletTx(tx, input.userId, workspaceSubOrgId)
				balancePhp = await this.loadAvailableBalancePhpTx(tx, input.userId, workspaceSubOrgId)
			}

			if (feePhp > 0) {
				/** Fee is taken from the held payment and credited to the ENP earnings wallet. */
				await this.appendLedgerTx(tx, {
					userId: input.userId,
					workspaceSubOrgId,
					amountPhp: -feePhp,
					entryType: "cancellation_fee",
					appointmentId: input.appointmentId,
					paymentIntentId: input.intent.id,
					metadata: {
						trigger: CLIENT_NO_SHOW_FEE_TRIGGER,
						graceMinutes,
						feePhp,
						fromHeldPayment: true,
						creditedToEnpUserId: input.enpUserId,
						...(creditPhp === 0 ? { fullyConsumedHeldPayment: true } : {}),
					},
					skipBalanceUpdate: true,
				})

				await this.appendEnpLedgerTx(tx, {
					userId: input.enpUserId,
					amountPhp: feePhp,
					entryType: "no_show_fee",
					appointmentId: input.appointmentId,
					paymentIntentId: input.intent.id,
					metadata: {
						trigger: CLIENT_NO_SHOW_FEE_TRIGGER,
						graceMinutes,
						feePhp,
						fromClientUserId: input.userId,
						fromHeldPayment: true,
					},
				})
			}

			await this.appendEsnappedRefundReceivableTx(tx, {
				intent: input.intent,
				appointmentId: input.appointmentId,
				enpUserId: input.enpUserId,
				amountPhp: paidPhp,
				reason: input.reason,
			})

			return { creditedPhp: creditPhp, feePhp, balancePhp }
		})
	}

	async debitCancellationFee(input: {
		userId: string
		appointmentId: string
		feePhp?: number
	}): Promise<number> {
		const feePhp = input.feePhp ?? CLIENT_CANCELLATION_FEE_PHP
		const workspaceSubOrgId = await this.resolveWorkspaceForAppointment(
			input.userId,
			input.appointmentId
		)
		return db.transaction(async tx => {
			const bal = await this.loadAvailableBalancePhpTx(tx, input.userId, workspaceSubOrgId)
			if (bal < feePhp) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Insufficient QLegal Wallet balance to cover the ₱${feePhp} cancellation fee. Pay the fee first, then cancel.`,
				})
			}
			await this.allocateFromCreditsTx(tx, {
				userId: input.userId,
				workspaceSubOrgId,
				amountPhp: feePhp,
				debitEntryType: "cancellation_fee",
				appointmentId: input.appointmentId,
				metadata: { feePhp },
			})
			return this.loadAvailableBalancePhpTx(tx, input.userId, workspaceSubOrgId)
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
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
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
		const workspaceSubOrgId = row.workspaceSubOrgId?.trim() || (await this.workspaceFromCtx(ctx))
		const walletBalancePhp = await this.loadAvailableBalancePhp(ctx.userId, workspaceSubOrgId)
		const appliedRows = await db
			.select({ amountPhp: clientWalletLedger.amountPhp, entryType: clientWalletLedger.entryType })
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.appointmentId, appointmentId),
					inArray(clientWalletLedger.entryType, ["quote_apply", "quote_apply_reversal"])
				)
			)
		const walletAppliedPhp = appliedRows.reduce((sum, row) => {
			const amount = Math.abs(row.amountPhp)
			return row.entryType === "quote_apply" ? sum + amount : sum - amount
		}, 0)
		/** Applied funds are restored on cancel — fee is deferred to the next quote. */
		const projectedBalance = walletBalancePhp + creditToWalletPhp + Math.max(0, walletAppliedPhp)
		const deferFeeToNextQuotePhp = cancellationFeePhp
		const requiresCancellationFeePayment = false
		const netTokenCreditAfterCancelPhp = projectedBalance

		return {
			appointmentId,
			isFirstFreeCancellation,
			cancellationFeePhp,
			/** Legacy field names: values are PHP wallet amounts (tokens unused for clients). */
			reusableTokenCreditTokens: 0,
			reusableTokenCreditPhp: walletBalancePhp,
			creditToTokenPhp: creditToWalletPhp,
			creditToTokenTokens: 0,
			requiresCancellationFeePayment,
			deferFeeToNextQuotePhp,
			netTokenCreditAfterCancelPhp,
			netTokenCreditAfterCancelTokens: 0,
		}
	}

	async sumPendingCancellationFeePhp(clientUserId: string): Promise<number> {
		const [row] = await db
			.select({
				total: sql<number>`coalesce(sum(${clientCancellationFeeDebts.amountPhp}), 0)`.mapWith(
					Number
				),
			})
			.from(clientCancellationFeeDebts)
			.where(
				and(
					eq(clientCancellationFeeDebts.clientUserId, clientUserId),
					eq(clientCancellationFeeDebts.status, "pending")
				)
			)
		return Math.max(0, Math.floor(row?.total ?? 0))
	}

	async countPendingCancellationFees(clientUserId: string): Promise<number> {
		const [row] = await db
			.select({
				count: sql<number>`count(*)::int`.mapWith(Number),
			})
			.from(clientCancellationFeeDebts)
			.where(
				and(
					eq(clientCancellationFeeDebts.clientUserId, clientUserId),
					eq(clientCancellationFeeDebts.status, "pending")
				)
			)
		return Math.max(0, Math.floor(row?.count ?? 0))
	}

	async hasCancellationFeeDebtForAppointment(sourceAppointmentId: string): Promise<boolean> {
		const [row] = await db
			.select({ id: clientCancellationFeeDebts.id })
			.from(clientCancellationFeeDebts)
			.where(eq(clientCancellationFeeDebts.sourceAppointmentId, sourceAppointmentId))
			.limit(1)
		return Boolean(row)
	}

	/**
	 * Record a deferred ₱50 fee to bill on the client's next paid quote.
	 * Idempotent per source appointment.
	 */
	async recordCancellationFeeDebt(input: {
		clientUserId: string
		enpUserId: string
		sourceAppointmentId: string
		reason: ClientCancellationFeeDebtReason
		amountPhp?: number
	}): Promise<{ recorded: boolean; amountPhp: number }> {
		const amountPhp = Math.max(0, Math.floor(input.amountPhp ?? CLIENT_CANCELLATION_FEE_PHP))
		if (amountPhp <= 0) return { recorded: false, amountPhp: 0 }

		if (await this.hasCancellationFeeDebtForAppointment(input.sourceAppointmentId)) {
			return { recorded: false, amountPhp }
		}

		const now = new Date()
		try {
			await db.insert(clientCancellationFeeDebts).values({
				clientUserId: input.clientUserId,
				enpUserId: input.enpUserId,
				sourceAppointmentId: input.sourceAppointmentId,
				amountPhp,
				reason: input.reason,
				status: "pending",
				createdAt: now,
				updatedAt: now,
			})
			return { recorded: true, amountPhp }
		} catch {
			/** Unique source appointment — concurrent insert. */
			return { recorded: false, amountPhp }
		}
	}

	/**
	 * Mark pending debts collected when a new quote is paid and credit each original ENP.
	 */
	async collectPendingCancellationFeeDebts(input: {
		clientUserId: string
		collectedOnAppointmentId: string
	}): Promise<{ collectedCount: number; collectedPhp: number }> {
		const pending = await db
			.select()
			.from(clientCancellationFeeDebts)
			.where(
				and(
					eq(clientCancellationFeeDebts.clientUserId, input.clientUserId),
					eq(clientCancellationFeeDebts.status, "pending")
				)
			)
			.orderBy(asc(clientCancellationFeeDebts.createdAt))

		if (pending.length === 0) return { collectedCount: 0, collectedPhp: 0 }

		let collectedPhp = 0
		await db.transaction(async tx => {
			const now = new Date()
			for (const debt of pending) {
				const [updated] = await tx
					.update(clientCancellationFeeDebts)
					.set({
						status: "collected",
						collectedOnAppointmentId: input.collectedOnAppointmentId,
						updatedAt: now,
					})
					.where(
						and(
							eq(clientCancellationFeeDebts.id, debt.id),
							eq(clientCancellationFeeDebts.status, "pending")
						)
					)
					.returning({ id: clientCancellationFeeDebts.id })
				if (!updated) continue

				collectedPhp += debt.amountPhp
				const entryType: EnpWalletLedgerEntryType = enpLedgerEntryTypeForDebtReason(debt.reason)
				await this.appendEnpLedgerTx(tx, {
					userId: debt.enpUserId,
					amountPhp: debt.amountPhp,
					entryType,
					appointmentId: debt.sourceAppointmentId,
					metadata: {
						trigger: "deferred_cancellation_fee",
						reason: debt.reason,
						sourceAppointmentId: debt.sourceAppointmentId,
						collectedOnAppointmentId: input.collectedOnAppointmentId,
						debtId: debt.id,
					},
				})
			}
		})

		return { collectedCount: pending.length, collectedPhp }
	}

	async applyToQuote(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string },
		opts?: { quoteTotalPhp?: number }
	): Promise<WalletApplyToQuoteResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (esnappedEnabled()) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Quotes are paid through the e-invoice emailed to you. Your wallet balance is kept for cancellation credits and fees.",
			})
		}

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

		const workspaceSubOrgId = row.workspaceSubOrgId?.trim() || (await this.workspaceFromCtx(ctx))
		const balance = await this.loadAvailableBalancePhp(ctx.userId, workspaceSubOrgId)
		if (balance <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "QLegal Wallet balance is empty" })
		}
		if (balance < remainingDueBefore) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Insufficient wallet balance. Need ₱${remainingDueBefore.toLocaleString("en-PH")}, available ₱${balance.toLocaleString("en-PH")}. Top up your wallet, then pay the full quote.`,
			})
		}

		const applyPhp = remainingDueBefore
		const availableBalancePhp = await db.transaction(async tx => {
			await this.allocateFromCreditsTx(tx, {
				userId: ctx.userId!,
				workspaceSubOrgId,
				amountPhp: applyPhp,
				debitEntryType: "quote_apply",
				appointmentId: row.id,
				metadata: { quoteTotalPhp: quoteTotal },
			})
			return this.loadAvailableBalancePhpTx(tx, ctx.userId!, workspaceSubOrgId)
		})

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

		const fullyCovered = true
		await tryConfirmAppointmentAfterOnlineBookingPayment(
			row.id,
			(clientId, enpId) => {
				const payload = { appointmentId: row.id, status: "confirmed" as const }
				this.events.emitToUser(clientId, "appointments:updated", payload)
				if (enpId !== clientId) {
					this.events.emitToUser(enpId, "appointments:updated", payload)
				}
			},
			confirmedAppointmentId => this.enqueueIndependentEnpCalendarSync(confirmedAppointmentId)
		)
		await this.collectPendingCancellationFeeDebts({
			clientUserId: row.clientUserId,
			collectedOnAppointmentId: row.id,
		})
		await tryFinalizeDocumentReviewAfterQuotePayment(
			row.id,
			(clientId, enpId, payload) => {
				this.events.emitToUser(clientId, "document-review:updated", payload)
				if (enpId && enpId !== clientId) {
					this.events.emitToUser(enpId, "document-review:updated", payload)
				}
			},
			{
				bootstrapQuicksignMeetings: args =>
					this.documentReviewRequests.bootstrapQuicksignAfterQuoteFinalize(args),
			}
		)
		const [updated] = await db
			.select({ status: appointments.status })
			.from(appointments)
			.where(eq(appointments.id, row.id))
			.limit(1)
		const appointmentStatus = updated?.status ?? "confirmed"

		const refreshPayload = { appointmentId: row.id, status: "refresh" as const }
		this.events.emitToUser(row.clientUserId, "appointments:payment-updated", refreshPayload)
		if (row.enpUserId !== row.clientUserId) {
			this.events.emitToUser(row.enpUserId, "appointments:payment-updated", refreshPayload)
		}

		return {
			appliedPhp: applyPhp,
			remainingDuePhp: 0,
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
		const workspaceSubOrgId = row.workspaceSubOrgId?.trim() || (await this.workspaceFromCtx(ctx))
		const availableBalancePhp = await this.loadAvailableBalancePhp(ctx.userId, workspaceSubOrgId)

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

		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const balance = await this.loadAvailableBalancePhp(ctx.userId, workspaceSubOrgId)
		const requestedPhp = input.amountPhp ?? balance
		if (requestedPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "No wallet balance to refund" })
		}
		if (requestedPhp < WALLET_REFUND_MIN_PHP) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Minimum refund amount is ₱${WALLET_REFUND_MIN_PHP}`,
			})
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
					eq(clientWalletLedger.workspaceSubOrgId, workspaceSubOrgId),
					inArray(clientWalletLedger.entryType, ["cancel_credit", "migration"]),
					isNotNull(clientWalletLedger.remainingPhp),
					gt(clientWalletLedger.remainingPhp, 0),
					isNotNull(clientWalletLedger.paymentIntentId)
				)
			)
			.orderBy(asc(clientWalletLedger.createdAt))

		/** Draw down remaining credit (including partial leftovers after quote apply). */
		let remaining = requestedPhp
		const allocations: Array<{ credit: LedgerRow; take: number }> = []
		for (const credit of credits) {
			if (remaining <= 0) break
			const available = credit.remainingPhp ?? 0
			if (available <= 0 || !credit.paymentIntentId) continue
			const take = Math.min(available, remaining)
			if (take <= 0) continue
			allocations.push({ credit, take })
			remaining -= take
		}

		if (remaining > 0 || allocations.length === 0) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Not enough refundable wallet credit for that amount. Some balance may already be pending refund or no longer linked to an original payment.",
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

			const creditRemaining = credit.remainingPhp ?? 0
			await db.transaction(async tx => {
				await this.appendLedgerTx(tx, {
					userId: ctx.userId!,
					workspaceSubOrgId,
					amountPhp: -take,
					entryType: "refund_pending",
					paymentIntentId: intent.id,
					refundRequestId: request.id,
					sourceLedgerId: credit.id,
					metadata: { reserved: true, requestedPhp: take },
				})
				await tx
					.update(clientWalletLedger)
					.set({ remainingPhp: Math.max(0, creditRemaining - take) })
					.where(eq(clientWalletLedger.id, credit.id))
			})
		}

		const availableBalancePhp = await this.loadAvailableBalancePhp(ctx.userId, workspaceSubOrgId)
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

		const workspaceSubOrgId =
			pending[0]!.workspaceSubOrgId ??
			(await this.resolvePersonalWorkspaceSubOrgId(pending[0]!.userId))
		await db.transaction(async tx => {
			await this.appendLedgerTx(tx, {
				userId: pending[0]!.userId,
				workspaceSubOrgId,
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

		/**
		 * Do not invent a free/stub "paid" intent. When the wallet (including funds
		 * that will restore on cancel) cannot cover the fee, block until real money
		 * is available — previously stub succeeded intents skipped the wallet debit.
		 */
		throw new ORPCError("BAD_REQUEST", {
			message: `A ₱${preview.cancellationFeePhp} cancellation fee is required, but your QLegal Wallet balance is insufficient. Wait for available wallet credit or contact support before cancelling again.`,
		})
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
		const workspaceSubOrgId =
			pending[0]!.workspaceSubOrgId ??
			(await this.resolvePersonalWorkspaceSubOrgId(pending[0]!.userId))
		await db.transaction(async tx => {
			await this.appendLedgerTx(tx, {
				userId: pending[0]!.userId,
				workspaceSubOrgId,
				amountPhp: restorePhp,
				entryType: "refund_rejected",
				remainingPhp: restorePhp,
				paymentIntentId: pending[0]!.paymentIntentId,
				refundRequestId,
				sourceLedgerId: pending[0]!.sourceLedgerId,
				metadata: { restoredFrom: pending[0]!.id },
			})
			if (pending[0]!.sourceLedgerId) {
				const [src] = await tx
					.select()
					.from(clientWalletLedger)
					.where(eq(clientWalletLedger.id, pending[0]!.sourceLedgerId))
					.limit(1)
				const currentRemaining = src?.remainingPhp ?? 0
				await tx
					.update(clientWalletLedger)
					.set({ remainingPhp: currentRemaining + restorePhp })
					.where(eq(clientWalletLedger.id, pending[0]!.sourceLedgerId))
			}
		})
	}

	private async resolveQuoteTotalPhp(appointmentId: string): Promise<number> {
		/** Same fee source as booking-quote status / checkout (document fees, not type snapshots). */
		const notarialFeePhp = await resolveMeetingSessionFeeTotal(appointmentId)
		const [row] = await db
			.select({
				clientUserId: appointments.clientUserId,
				expectedSessionSignerCount: appointments.expectedSessionSignerCount,
				sessionSignerRoles: appointments.sessionSignerRoles,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
				enpUserId: appointments.enpUserId,
				durationMinutes: appointments.durationMinutes,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const qreditsConsumed = row
			? estimateAppointmentQreditsConsumed({
					expectedSessionSignerCount: row.expectedSessionSignerCount,
					sessionSignerRoles: row.sessionSignerRoles,
					sessionMode: row.sessionMode,
					appointmentPurpose: row.appointmentPurpose,
					durationMinutes: row.durationMinutes,
					clientRecordingRequested: row.clientRecordingRequested,
					enpRecordingRequested: row.enpRecordingRequested,
					enpUserId: row.enpUserId,
				})
			: 0
		const breakdownTotal = computeMeetingPaymentBreakdown(notarialFeePhp, {
			qreditsConsumed,
		}).totalPhp
		const outstanding = row?.clientUserId
			? await this.sumPendingCancellationFeePhp(row.clientUserId)
			: 0
		return breakdownTotal + outstanding
	}

	private async loadAvailableBalancePhpTx(
		tx: DbTx,
		userId: string,
		workspaceSubOrgId: string
	): Promise<number> {
		const [row] = await tx
			.select({ availableBalancePhp: clientWallets.availableBalancePhp })
			.from(clientWallets)
			.where(
				and(
					eq(clientWallets.userId, userId),
					eq(clientWallets.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		return row?.availableBalancePhp ?? 0
	}

	private async ensureWalletTx(tx: DbTx, userId: string, workspaceSubOrgId: string): Promise<void> {
		await tx
			.insert(clientWallets)
			.values({
				userId,
				workspaceSubOrgId,
				availableBalancePhp: 0,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing({
				target: [clientWallets.userId, clientWallets.workspaceSubOrgId],
			})
	}

	async loadEnpWallet(userId: string): Promise<EnpWallet> {
		const [wallet] = await db
			.select()
			.from(enpWallets)
			.where(eq(enpWallets.userId, userId))
			.limit(1)
		const recent = await db
			.select()
			.from(enpWalletLedger)
			.where(eq(enpWalletLedger.userId, userId))
			.orderBy(desc(enpWalletLedger.createdAt))
			.limit(20)
		return {
			availableBalancePhp: wallet?.availableBalancePhp ?? 0,
			recentLedger: recent.map(shapeEnpLedger),
			updatedAt: wallet?.updatedAt?.toISOString(),
		}
	}

	private async ensureEnpWalletTx(tx: DbTx, userId: string): Promise<void> {
		await tx
			.insert(enpWallets)
			.values({
				userId,
				availableBalancePhp: 0,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing()
	}

	private async loadEnpAvailableBalancePhpTx(tx: DbTx, userId: string): Promise<number> {
		const [row] = await tx
			.select({ availableBalancePhp: enpWallets.availableBalancePhp })
			.from(enpWallets)
			.where(eq(enpWallets.userId, userId))
			.limit(1)
		return row?.availableBalancePhp ?? 0
	}

	/**
	 * e-Snapped quote payments settle to the ENP through AltPayNet, so when QLegal refunds the
	 * client to the wallet the ENP owes that amount back (PROVISIONAL until AltPayNet confirms
	 * settlement-side refunds). Idempotent per payment intent.
	 */
	private async appendEsnappedRefundReceivableTx(
		tx: DbTx,
		input: {
			intent: PaymentIntentRow
			appointmentId: string | null
			amountPhp: number
			reason: string
			enpUserId?: string
		}
	): Promise<void> {
		if (input.intent.provider !== "esnapped" || input.amountPhp <= 0) return
		const [existing] = await tx
			.select({ id: enpWalletLedger.id })
			.from(enpWalletLedger)
			.where(
				and(
					eq(enpWalletLedger.paymentIntentId, input.intent.id),
					eq(enpWalletLedger.entryType, "esnapped_refund_receivable")
				)
			)
			.limit(1)
		if (existing) return

		let enpUserId = input.enpUserId ?? null
		if (!enpUserId && input.appointmentId) {
			const [apt] = await tx
				.select({ enpUserId: appointments.enpUserId })
				.from(appointments)
				.where(eq(appointments.id, input.appointmentId))
				.limit(1)
			enpUserId = apt?.enpUserId ?? null
		}
		if (!enpUserId && input.intent.enbAccessRequestId) {
			const [req] = await tx
				.select({ enpUserId: enbAccessRequests.enpUserId })
				.from(enbAccessRequests)
				.where(eq(enbAccessRequests.id, input.intent.enbAccessRequestId))
				.limit(1)
			enpUserId = req?.enpUserId ?? null
		}
		if (!enpUserId) return

		const meta =
			input.intent.metadata && typeof input.intent.metadata === "object"
				? (input.intent.metadata as Record<string, unknown>)
				: {}
		await this.appendEnpLedgerTx(tx, {
			userId: enpUserId,
			amountPhp: -input.amountPhp,
			entryType: "esnapped_refund_receivable",
			appointmentId: input.appointmentId,
			paymentIntentId: input.intent.id,
			allowNegative: true,
			metadata: {
				billerooCompanyCode: meta.billerooCompanyCode ?? null,
				billerooCompanyOwner: meta.billerooCompanyOwner ?? null,
				firmSubOrgId: meta.firmSubOrgId ?? null,
				invoiceId: meta.esnappedInvoiceId ?? input.intent.externalId ?? null,
				referenceNo: meta.esnappedReferenceNo ?? null,
				reason: input.reason.slice(0, 500),
			},
		})
	}

	private async appendEnpLedgerTx(
		tx: DbTx,
		input: {
			userId: string
			amountPhp: number
			entryType: EnpWalletLedgerEntryType
			appointmentId?: string | null
			paymentIntentId?: string | null
			metadata?: Record<string, unknown> | null
			allowNegative?: boolean
		}
	): Promise<number> {
		await this.ensureEnpWalletTx(tx, input.userId)
		const now = new Date()

		let balanceAfter = await this.loadEnpAvailableBalancePhpTx(tx, input.userId)
		if (input.amountPhp !== 0) {
			const updated = await atomicAdjustEnpWalletPhp(tx, {
				userId: input.userId,
				deltaPhp: input.amountPhp,
				now,
				allowNegative: input.allowNegative,
			})
			if (updated === null) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Insufficient ENP earnings balance",
				})
			}
			balanceAfter = updated
		}

		await tx.insert(enpWalletLedger).values({
			userId: input.userId,
			amountPhp: input.amountPhp,
			balanceAfterPhp: balanceAfter,
			entryType: input.entryType,
			appointmentId: input.appointmentId ?? null,
			paymentIntentId: input.paymentIntentId ?? null,
			metadata: input.metadata ?? null,
			createdAt: now,
		})

		return balanceAfter
	}

	private async appendLedgerTx(
		tx: DbTx,
		input: {
			userId: string
			workspaceSubOrgId: string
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
		await this.ensureWalletTx(tx, input.userId, input.workspaceSubOrgId)
		const now = new Date()

		let balanceAfter = await this.loadAvailableBalancePhpTx(
			tx,
			input.userId,
			input.workspaceSubOrgId
		)
		if (!input.skipBalanceUpdate && input.amountPhp !== 0) {
			const updated = await atomicAdjustClientWalletPhp(tx, {
				userId: input.userId,
				workspaceSubOrgId: input.workspaceSubOrgId,
				deltaPhp: input.amountPhp,
				now,
			})
			if (updated === null) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Insufficient QLegal Wallet balance",
				})
			}
			balanceAfter = updated
		}

		await tx.insert(clientWalletLedger).values({
			userId: input.userId,
			workspaceSubOrgId: input.workspaceSubOrgId,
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
			workspaceSubOrgId: string
			amountPhp: number
			debitEntryType:
				| "quote_apply"
				| "cancellation_fee"
				| "refund_pending"
				| "upload_limit_purchase"
				| "ctc_fee"
			appointmentId?: string
			/** When set, debit ledger rows reference this intent instead of the source credit's. */
			paymentIntentId?: string | null
			metadata?: Record<string, unknown>
		}
	): Promise<void> {
		const credits = await tx
			.select()
			.from(clientWalletLedger)
			.where(
				and(
					eq(clientWalletLedger.userId, input.userId),
					eq(clientWalletLedger.workspaceSubOrgId, input.workspaceSubOrgId),
					inArray(clientWalletLedger.entryType, ["cancel_credit", "migration", "top_up"]),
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
				workspaceSubOrgId: input.workspaceSubOrgId,
				amountPhp: -take,
				entryType: input.debitEntryType,
				appointmentId: input.appointmentId ?? null,
				paymentIntentId:
					input.paymentIntentId !== undefined ? input.paymentIntentId : credit.paymentIntentId,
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

	/** Idempotent credit after AltPayNet wallet_topup succeeds. */
	async creditFromSucceededTopUp(intent: PaymentIntentRow): Promise<{
		creditedPhp: number
		availableBalancePhp: number
	}> {
		const meta =
			intent.metadata && typeof intent.metadata === "object"
				? (intent.metadata as Record<string, unknown>)
				: {}
		const fromMeta = typeof meta.workspaceSubOrgId === "string" ? meta.workspaceSubOrgId.trim() : ""
		const workspaceSubOrgId =
			fromMeta || (await this.resolvePersonalWorkspaceSubOrgId(intent.userId))

		if (intent.purpose !== "wallet_topup") {
			return {
				creditedPhp: 0,
				availableBalancePhp: await this.loadAvailableBalancePhp(intent.userId, workspaceSubOrgId),
			}
		}
		if (intent.status !== "succeeded") {
			return {
				creditedPhp: 0,
				availableBalancePhp: await this.loadAvailableBalancePhp(intent.userId, workspaceSubOrgId),
			}
		}
		const amountPhp = Math.max(0, Math.floor(Number(intent.amount) || 0))
		if (amountPhp <= 0) {
			return {
				creditedPhp: 0,
				availableBalancePhp: await this.loadAvailableBalancePhp(intent.userId, workspaceSubOrgId),
			}
		}

		return db.transaction(async tx => {
			const existing = await tx
				.select({ id: clientWalletLedger.id })
				.from(clientWalletLedger)
				.where(
					and(
						eq(clientWalletLedger.paymentIntentId, intent.id),
						eq(clientWalletLedger.entryType, "top_up")
					)
				)
				.limit(1)
			if (existing[0]) {
				const bal = await this.loadAvailableBalancePhpTx(tx, intent.userId, workspaceSubOrgId)
				return { creditedPhp: 0, availableBalancePhp: bal }
			}

			const availableBalancePhp = await this.appendLedgerTx(tx, {
				userId: intent.userId,
				workspaceSubOrgId,
				amountPhp,
				entryType: "top_up",
				remainingPhp: amountPhp,
				paymentIntentId: intent.id,
				metadata: { source: "wallet_topup", workspaceSubOrgId },
			})
			return { creditedPhp: amountPhp, availableBalancePhp }
		})
	}

	/**
	 * Debit peso wallet for a document upload-limit upgrade and record a succeeded
	 * synthetic payment intent so existing entitlement resolution still works.
	 * Burns FIFO remainingPhp on top_up / cancel_credit / migration credits.
	 */
	async debitForUploadLimitUpgrade(input: {
		userId: string
		workspaceSubOrgId: string
		amountPhp: number
		targetLimitMb: number
		fromLimitMb: number
	}): Promise<{ paymentIntentId: string; availableBalancePhp: number }> {
		const amountPhp = Math.max(0, Math.floor(input.amountPhp))
		if (amountPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Upgrade amount must be positive" })
		}
		const workspaceSubOrgId = requireWorkspaceSubOrgId(input.workspaceSubOrgId)

		return db.transaction(async tx => {
			const balance = await this.loadAvailableBalancePhpTx(tx, input.userId, workspaceSubOrgId)
			if (balance < amountPhp) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Insufficient wallet balance (need ₱${amountPhp.toLocaleString("en-PH")}, have ₱${balance.toLocaleString("en-PH")})`,
				})
			}

			const now = new Date()
			const [intent] = await tx
				.insert(paymentIntents)
				.values({
					userId: input.userId,
					amount: amountPhp,
					currency: "PHP",
					status: "succeeded",
					description: `Document upload limit upgrade to ${input.targetLimitMb} MB (wallet)`,
					purpose: "document_upload_limit",
					provider: "wallet",
					paidAt: now,
					metadata: {
						targetLimitMb: input.targetLimitMb,
						fromLimitMb: input.fromLimitMb,
						paidWithWallet: true,
						workspaceSubOrgId,
					},
					createdAt: now,
					updatedAt: now,
				})
				.returning()

			if (!intent) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Could not create wallet upload-limit payment",
				})
			}

			await this.allocateFromCreditsTx(tx, {
				userId: input.userId,
				workspaceSubOrgId,
				amountPhp,
				debitEntryType: "upload_limit_purchase",
				paymentIntentId: intent.id,
				metadata: {
					targetLimitMb: input.targetLimitMb,
					fromLimitMb: input.fromLimitMb,
				},
			})

			const availableBalancePhp = await this.loadAvailableBalancePhpTx(
				tx,
				input.userId,
				workspaceSubOrgId
			)
			return { paymentIntentId: intent.id, availableBalancePhp }
		})
	}

	/**
	 * Debit peso wallet for a certified true copy quote and record a succeeded
	 * wallet payment intent linked to the ENB access request.
	 */
	async debitForCtcFee(input: {
		userId: string
		workspaceSubOrgId: string
		amountPhp: number
		enbAccessRequestId: string
		appointmentId?: string | null
		description: string
	}): Promise<{ paymentIntentId: string; availableBalancePhp: number }> {
		const amountPhp = Math.max(0, Math.floor(input.amountPhp))
		if (amountPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "CTC fee must be positive" })
		}
		const workspaceSubOrgId = requireWorkspaceSubOrgId(input.workspaceSubOrgId)

		return db.transaction(async tx => {
			const balance = await this.loadAvailableBalancePhpTx(tx, input.userId, workspaceSubOrgId)
			if (balance < amountPhp) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Insufficient wallet balance (need ₱${amountPhp.toLocaleString("en-PH")}, have ₱${balance.toLocaleString("en-PH")}). Top up your QLegal Wallet, then pay.`,
				})
			}

			const now = new Date()
			const [intent] = await tx
				.insert(paymentIntents)
				.values({
					userId: input.userId,
					appointmentId: input.appointmentId ?? null,
					enbAccessRequestId: input.enbAccessRequestId,
					amount: amountPhp,
					currency: "PHP",
					status: "succeeded",
					description: input.description,
					purpose: "ctc_request",
					provider: "wallet",
					paidAt: now,
					metadata: {
						paidWithWallet: true,
						workspaceSubOrgId,
						enbAccessRequestId: input.enbAccessRequestId,
					},
					createdAt: now,
					updatedAt: now,
				})
				.returning()

			if (!intent) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Could not create wallet CTC payment",
				})
			}

			await this.allocateFromCreditsTx(tx, {
				userId: input.userId,
				workspaceSubOrgId,
				amountPhp,
				debitEntryType: "ctc_fee",
				appointmentId: input.appointmentId ?? undefined,
				paymentIntentId: intent.id,
				metadata: {
					enbAccessRequestId: input.enbAccessRequestId,
				},
			})

			const availableBalancePhp = await this.loadAvailableBalancePhpTx(
				tx,
				input.userId,
				workspaceSubOrgId
			)
			return { paymentIntentId: intent.id, availableBalancePhp }
		})
	}
}
