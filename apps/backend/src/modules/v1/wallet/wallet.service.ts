import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, gt, inArray, isNotNull, sql } from "drizzle-orm"

import {
	WALLET_REFUND_MIN_PHP,
	type ClientCancelPreview,
	type EnpWallet,
	type EnpWalletLedgerEntry,
	type Wallet,
	type WalletLedgerEntry,
	type WalletRequestRefundResult,
} from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	clientWalletLedger,
	clientWallets,
	enpWalletLedger,
	enpWallets,
	paymentIntents,
	type ClientWalletLedgerEntryType,
	type EnpWalletLedgerEntryType,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { EventsService } from "@/modules/v1/events/events.service"
import {
	atomicAdjustClientWalletPhp,
	atomicAdjustEnpWalletPhp,
} from "@/modules/v1/payments/lib/atomic-balance"
import { PaymentRefundService } from "@/modules/v1/payments/payment-refund.service"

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

/** Legacy top-up credits stay spendable until the balance is used or refunded. */
const ALLOCATABLE_CREDIT_ENTRY_TYPES: ClientWalletLedgerEntryType[] = [
	"cancel_credit",
	"migration",
	"top_up",
]

@Injectable()
export class WalletService {
	constructor(
		private readonly events: EventsService,
		private readonly refunds: PaymentRefundService
	) {}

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



	async getClientCancelPreview(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<ClientCancelPreview> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({ id: appointments.id, clientUserId: appointments.clientUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		if (ctx.userId !== row.clientUserId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the client can preview cancel fees" })
		}

		const [intent] = await db
			.select({ amount: paymentIntents.amount })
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
		const paidPhp = intent ? Math.floor(intent.amount) : 0

		return {
			appointmentId,
			isFirstFreeCancellation: true,
			cancellationFeePhp: 0,
			reusableTokenCreditTokens: 0,
			reusableTokenCreditPhp: 0,
			/** Paid amount that will not be returned (legacy field name). */
			creditToTokenPhp: paidPhp,
			creditToTokenTokens: 0,
			requiresCancellationFeePayment: false,
			deferFeeToNextQuotePhp: 0,
			netTokenCreditAfterCancelPhp: 0,
			netTokenCreditAfterCancelTokens: 0,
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
			debitEntryType: "quote_apply" | "cancellation_fee" | "refund_pending"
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
					inArray(clientWalletLedger.entryType, ALLOCATABLE_CREDIT_ENTRY_TYPES),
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
}
