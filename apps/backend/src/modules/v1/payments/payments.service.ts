import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNotNull, lt, lte, ne, or, sql } from "drizzle-orm"

import { auditEvents, paymentIntents, paymentRefundRequests, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import { assertTokenPurchaseModuleEnabled } from "@/modules/v1/platform-modules/lib/token-purchase-module"
import {
	isValidTokenPurchaseAmountPhp,
	TOKEN_PHP_PER_TOKEN,
} from "@/modules/v1/tokens/lib/token-purchase"

import { buildPaymentCaptureUpdate, settlementFieldsForApi } from "./lib/payment-settlement"
import {
	isPaymentInSubOrgScope,
	PAYMENT_SCOPE_MESSAGE,
	paymentInSubOrgScope,
} from "./lib/payment-tenant-scope"

type PaymentRow = typeof paymentIntents.$inferSelect
type PaymentDto = V1Outputs["payment"]["list"][number]
type CreateInput = V1Inputs["payment"]["create"]

@Injectable()
export class PaymentsService {
	private rowToDto(
		row: PaymentRow,
		openRefundRequestStatus?: "pending_approval" | "processing" | null,
		payer?: { name: string | null; email: string | null } | null
	): PaymentDto {
		const meta = (row.metadata ?? {}) as { paymentMethod?: string }
		return {
			id: row.id,
			appointmentId: row.appointmentId,
			userId: row.userId,
			userName: payer?.name ?? null,
			userEmail: payer?.email ?? null,
			amount: row.amount,
			currency: row.currency,
			status: row.status,
			description: row.description,
			purpose: row.purpose,
			provider: row.provider,
			referenceNumber: row.externalId,
			paymentMethod: meta.paymentMethod ?? null,
			paidAt: row.paidAt?.toISOString() ?? null,
			paidViaAdminOverride: row.paidViaAdminOverride,
			consumedAt: row.consumedAt?.toISOString() ?? null,
			refundedAt: row.refundedAt?.toISOString() ?? null,
			refundReason: row.refundReason ?? null,
			openRefundRequestStatus: openRefundRequestStatus ?? null,
			...settlementFieldsForApi(row),
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}

	async findAllForUser(userId: string): Promise<PaymentDto[]> {
		const rows = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.userId, userId))
			.orderBy(desc(paymentIntents.createdAt))
		return rows.map(r => this.rowToDto(r))
	}

	async findOneForUser(userId: string, id: string): Promise<PaymentDto> {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(and(eq(paymentIntents.id, id), eq(paymentIntents.userId, userId)))
			.limit(1)
		if (!row) throw new NotFoundException(`Payment ${id} not found`)
		return this.rowToDto(row)
	}

	/**
	 * PMT-2: amount/purpose/description are derived server-side from the priced entity.
	 * Prefer domain create endpoints (tokens.createPurchase, meeting fees, CTC/ENB) for
	 * live checkout; this route only creates a priced stub intent for authorized packs.
	 */
	async create(userId: string, data: CreateInput): Promise<PaymentDto> {
		await assertTokenPurchaseModuleEnabled()

		if (data.entity !== "token_pack") {
			await db.insert(auditEvents).values({
				actorUserId: userId,
				subOrgId: null,
				eventType: "payment_create_denied",
				targetTable: "payment_intents",
				targetId: null,
				payload: { reason: "unsupported_entity", entity: (data as { entity?: string }).entity },
			})
			throw new ORPCError("FORBIDDEN", {
				message: "Unsupported payment entity. Use the domain-specific purchase endpoint.",
			})
		}

		const tokenCount = Math.floor(data.tokenCount)
		const amountPhp = tokenCount * TOKEN_PHP_PER_TOKEN
		if (!isValidTokenPurchaseAmountPhp(amountPhp)) {
			await db.insert(auditEvents).values({
				actorUserId: userId,
				subOrgId: null,
				eventType: "payment_create_denied",
				targetTable: "payment_intents",
				targetId: null,
				payload: { reason: "invalid_token_pack", tokenCount, amountPhp },
			})
			throw new ORPCError("BAD_REQUEST", {
				message: `Token pack must total a multiple of ₱${TOKEN_PHP_PER_TOKEN} within the allowed purchase range.`,
			})
		}

		const now = new Date()
		const [row] = await db
			.insert(paymentIntents)
			.values({
				userId,
				amount: amountPhp,
				currency: data.currency ?? "PHP",
				status: "pending",
				description: `Token pack — ${tokenCount} token${tokenCount === 1 ? "" : "s"}`,
				purpose: "token_purchase",
				provider: "stub",
				externalId: `stub_${now.getTime()}`,
				metadata: {
					entity: "token_pack",
					tokenCount,
					phpPerToken: TOKEN_PHP_PER_TOKEN,
					checkoutHint: "Use domain token purchase for live TLPE checkout",
				},
			})
			.returning()
		if (!row) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create payment" })
		return this.rowToDto(row)
	}

	/** Admin override: creates a succeeded retake intent (audited separately by caller). */
	async createAdminRetakeGrant(
		targetUserId: string,
		adminActorId: string
	): Promise<{ id: string }> {
		const now = new Date()
		const capture = buildPaymentCaptureUpdate({
			provider: "stub",
			paidViaAdminOverride: true,
			now,
		})
		const [row] = await db
			.insert(paymentIntents)
			.values({
				userId: targetUserId,
				amount: 0,
				currency: "PHP",
				description: "Exam retake — admin override",
				purpose: "exam_retake",
				provider: "stub",
				externalId: `admin_override_${now.getTime()}`,
				paidViaAdminOverride: true,
				adminActorId,
				metadata: {},
				...capture,
				createdAt: now,
			})
			.returning()
		if (!row) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to grant retake" })
		return { id: row.id }
	}

	/** Admin override: mark an existing intent as paid (caller writes audit_events). */
	/**
	 * `subOrgIds`: a firm admin's scope (`tenantSubOrgIds`); null for platform admins/accounting.
	 * T-014: a firm admin may only mark their own enterprise's payments paid.
	 */
	async markSucceededByAdmin(
		paymentIntentId: string,
		adminActorId: string,
		subOrgIds?: string[] | null
	): Promise<PaymentDto> {
		const now = new Date()
		const [existing] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, paymentIntentId))
			.limit(1)
		if (!existing) throw new NotFoundException(`Payment ${paymentIntentId} not found`)
		if (subOrgIds && !(await isPaymentInSubOrgScope(paymentIntentId, subOrgIds))) {
			throw new ForbiddenException(PAYMENT_SCOPE_MESSAGE)
		}
		if (existing.status !== "pending" && existing.status !== "processing") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only pending payment intents can be marked paid by admin",
			})
		}
		const capture = buildPaymentCaptureUpdate({
			provider: existing.provider,
			paidViaAdminOverride: true,
			now,
		})
		const [row] = await db
			.update(paymentIntents)
			.set({
				...capture,
				paidViaAdminOverride: true,
				adminActorId,
			})
			.where(eq(paymentIntents.id, paymentIntentId))
			.returning()
		if (!row) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to mark payment paid" })
		}
		return this.rowToDto(row)
	}

	async findAllForAdmin(subOrgIds?: string[] | null): Promise<PaymentDto[]> {
		if (subOrgIds && subOrgIds.length === 0) return []

		const rows =
			subOrgIds && subOrgIds.length > 0
				? await db
						.select({
							intent: paymentIntents,
							userName: users.name,
							userEmail: users.email,
						})
						.from(paymentIntents)
						.leftJoin(users, eq(paymentIntents.userId, users.id))
						.where(paymentInSubOrgScope(subOrgIds))
						.orderBy(desc(paymentIntents.createdAt))
				: await db
						.select({
							intent: paymentIntents,
							userName: users.name,
							userEmail: users.email,
						})
						.from(paymentIntents)
						.leftJoin(users, eq(paymentIntents.userId, users.id))
						.orderBy(desc(paymentIntents.createdAt))
		if (rows.length === 0) return []

		const openRequests = await db
			.select({
				paymentIntentId: paymentRefundRequests.paymentIntentId,
				status: paymentRefundRequests.status,
			})
			.from(paymentRefundRequests)
			.where(
				or(
					eq(paymentRefundRequests.status, "pending_approval"),
					eq(paymentRefundRequests.status, "processing")
				)
			)

		const openByIntent = new Map<string, "pending_approval" | "processing">()
		for (const request of openRequests) {
			if (request.status === "pending_approval" || request.status === "processing") {
				openByIntent.set(request.paymentIntentId, request.status)
			}
		}

		return rows.map(r =>
			this.rowToDto(r.intent, openByIntent.get(r.intent.id) ?? null, {
				name: r.userName,
				email: r.userEmail,
			})
		)
	}

	async getPaymentDtoById(paymentIntentId: string): Promise<PaymentDto> {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, paymentIntentId))
			.limit(1)
		if (!row) throw new NotFoundException(`Payment ${paymentIntentId} not found`)

		const [openRequest] = await db
			.select({ status: paymentRefundRequests.status })
			.from(paymentRefundRequests)
			.where(
				and(
					eq(paymentRefundRequests.paymentIntentId, paymentIntentId),
					or(
						eq(paymentRefundRequests.status, "pending_approval"),
						eq(paymentRefundRequests.status, "processing")
					)
				)
			)
			.limit(1)

		const openStatus =
			openRequest?.status === "pending_approval" || openRequest?.status === "processing"
				? openRequest.status
				: null
		return this.rowToDto(row, openStatus)
	}

	/** G1: expire stale checkout intents (in-process cron). */
	async expireStalePendingIntents(maxAgeMinutes: number): Promise<number> {
		const cutoff = new Date(Date.now() - maxAgeMinutes * 60_000)
		const now = new Date()
		const updated = await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.status, "pending"),
					lt(paymentIntents.createdAt, cutoff),
					/** e-Snapped quote invoices live until paid or superseded (retried by their own cron). */
					ne(paymentIntents.provider, "esnapped"),
					/** Quanby bank transfers await ENP proof + admin confirm; do not auto-cancel. */
					ne(paymentIntents.provider, "external")
				)
			)
			.returning({ id: paymentIntents.id })

		/**
		 * Token purchases move to `processing` as soon as the TLPE checkout link is created.
		 * Abandoned processing checkouts were never reaped and caused TLPE /sync storms.
		 * External bank transfers also use `processing` while proof is under review — leave them.
		 */
		const staleTokenPurchases = await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.purpose, "token_purchase"),
					eq(paymentIntents.status, "processing"),
					lt(paymentIntents.createdAt, cutoff),
					ne(paymentIntents.provider, "external")
				)
			)
			.returning({ id: paymentIntents.id })

		return updated.length + staleTokenPurchases.length
	}

	async runSettlementCycle(): Promise<{ backfilled: number; settled: number }> {
		const now = new Date()
		const backfilled = await this.backfillLegacySettlementStatuses(now)
		const settled = await this.markIntentsSettledDue(now)
		return { backfilled, settled }
	}

	private async markIntentsSettledDue(now: Date): Promise<number> {
		const updated = await db
			.update(paymentIntents)
			.set({
				settlementStatus: "settled",
				settledAt: now,
				updatedAt: now,
			})
			.where(
				and(
					eq(paymentIntents.status, "succeeded"),
					eq(paymentIntents.settlementStatus, "pending"),
					isNotNull(paymentIntents.settlementDueAt),
					lte(paymentIntents.settlementDueAt, now)
				)
			)
			.returning({ id: paymentIntents.id })
		return updated.length
	}

	private async backfillLegacySettlementStatuses(now: Date): Promise<number> {
		const updated = await db
			.update(paymentIntents)
			.set({
				settlementStatus: "settled",
				settledAt: sql`COALESCE(${paymentIntents.paidAt}, ${now})`,
				settlementDueAt: null,
				updatedAt: now,
			})
			.where(
				and(
					eq(paymentIntents.status, "succeeded"),
					eq(paymentIntents.settlementStatus, "not_applicable"),
					inArray(paymentIntents.provider, ["tlpe", "hitpay", "visa_src", "paymongo"]),
					eq(paymentIntents.paidViaAdminOverride, false)
				)
			)
			.returning({ id: paymentIntents.id })
		return updated.length
	}
}
