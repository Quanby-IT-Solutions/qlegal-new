import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm"

import type {
	FirmCreditTopUpPaymentStatus,
	FirmCreditTopUpRequest,
	FirmCreditsMine,
	FirmWallet,
	FirmWalletLedgerEntry,
	MeetingPaymentBrands,
} from "@repo/contracts"
import {
	appointments,
	auditEvents,
	enpProfiles,
	firmCreditTopUpRequests,
	firmWalletLedger,
	firmWallets,
	paymentIntents,
	subOrgs,
	users,
	type FirmCreditTopUpRequestStatus,
	type FirmWalletLedgerEntryType,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"
import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeFirmCreditTopUpPaymentCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import { resolveTlpeCheckoutExternalId } from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured, tlpeDevTestSimulateEnabled } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { settlementFieldsForApi, buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"

import { EventsService } from "../events/events.service"
import { MessagesService } from "../messages/messages.service"

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type FirmWalletRow = typeof firmWallets.$inferSelect
type LedgerRow = typeof firmWalletLedger.$inferSelect
type TopUpRequestRow = typeof firmCreditTopUpRequests.$inferSelect

const OPEN_TOP_UP_STATUSES: FirmCreditTopUpRequestStatus[] = [
	"pending_quote",
	"awaiting_payment",
	"payment_submitted",
]

function shapeWallet(row: FirmWalletRow): FirmWallet {
	return {
		subOrgId: row.subOrgId,
		availableCredits: row.availableCredits,
		creditsPerAppointment: row.creditsPerAppointment,
		coversClientPlatformFee: row.coversClientPlatformFee,
		updatedAt: row.updatedAt.toISOString(),
	}
}

function shapeLedger(row: LedgerRow): FirmWalletLedgerEntry {
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		amountCredits: row.amountCredits,
		balanceAfterCredits: row.balanceAfterCredits,
		entryType: row.entryType,
		appointmentId: row.appointmentId,
		actorUserId: row.actorUserId,
		createdAt: row.createdAt.toISOString(),
	}
}

function shapeTopUpRequest(
	row: TopUpRequestRow,
	extras?: {
		subOrgName?: string | null
		requestedByName?: string | null
		requestedByEmail?: string | null
	}
): FirmCreditTopUpRequest {
	const meta = (row.metadata ?? null) as Record<string, unknown> | null
	const checkoutUrl =
		typeof meta?.checkoutUrl === "string" && meta.checkoutUrl.trim()
			? meta.checkoutUrl.trim()
			: null
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		subOrgName: extras?.subOrgName ?? null,
		requestedByUserId: row.requestedByUserId,
		requestedByName: extras?.requestedByName ?? null,
		requestedByEmail: extras?.requestedByEmail ?? null,
		requestedCredits: row.requestedCredits,
		quotedCredits: row.quotedCredits,
		note: row.note,
		amountPhp: row.amountPhp,
		currency: row.currency,
		status: row.status,
		paymentIntentId: row.paymentIntentId,
		paymentReference: row.paymentReference,
		checkoutUrl,
		quotedByUserId: row.quotedByUserId,
		quotedAt: row.quotedAt?.toISOString() ?? null,
		reviewedByUserId: row.reviewedByUserId,
		reviewedAt: row.reviewedAt?.toISOString() ?? null,
		rejectionReason: row.rejectionReason,
		fulfilledLedgerId: row.fulfilledLedgerId,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	}
}

@Injectable()
export class FirmCreditsService {
	private readonly log = new Logger(FirmCreditsService.name)

	constructor(
		private readonly messages: MessagesService,
		private readonly tlpe: TlpeService,
		private readonly events: EventsService
	) {}

	async ensureWallet(subOrgId: string): Promise<FirmWallet> {
		const existing = await this.getWallet(subOrgId)
		if (existing) return existing

		const [inserted] = await db
			.insert(firmWallets)
			.values({
				subOrgId,
				availableCredits: 0,
				creditsPerAppointment: 1,
				coversClientPlatformFee: true,
			})
			.onConflictDoNothing()
			.returning()

		if (inserted) return shapeWallet(inserted)
		const after = await this.getWallet(subOrgId)
		if (!after) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create firm wallet" })
		}
		return after
	}

	async getWallet(subOrgId: string): Promise<FirmWallet | null> {
		const [row] = await db
			.select()
			.from(firmWallets)
			.where(eq(firmWallets.subOrgId, subOrgId))
			.limit(1)
		return row ? shapeWallet(row) : null
	}

	async listLedger(subOrgId: string, limit = 50): Promise<{ items: FirmWalletLedgerEntry[] }> {
		const rows = await db
			.select()
			.from(firmWalletLedger)
			.where(eq(firmWalletLedger.subOrgId, subOrgId))
			.orderBy(desc(firmWalletLedger.createdAt))
			.limit(limit)
		return { items: rows.map(shapeLedger) }
	}

	/**
	 * Resolve which firm sub-org the caller may view for enterprise credits.
	 * Prefer a scoped sub-org that already has a wallet; else env fallback if allowed.
	 */
	async resolveCallerBillingSubOrgId(ctx: QlegalSessionContext): Promise<string | null> {
		const scoped = ctx.subOrgIds.filter(Boolean)
		const fallbackId = env.ENTERPRISE_FIRM_BILLING_SUB_ORG_ID

		if (ctx.role === "admin" || ctx.role === "super_admin") {
			if (fallbackId) {
				const wallet = await this.getWallet(fallbackId)
				if (wallet) return fallbackId
			}
			if (scoped[0]) return scoped[0]
			return fallbackId ?? null
		}

		if (ctx.role !== "sub_org_admin") return null

		for (const id of scoped) {
			const wallet = await this.getWallet(id)
			if (wallet) return id
		}

		if (fallbackId && scoped.includes(fallbackId)) return fallbackId
		return scoped[0] ?? null
	}

	async getMine(ctx: QlegalSessionContext): Promise<FirmCreditsMine> {
		if (ctx.role !== "sub_org_admin" && ctx.role !== "admin" && ctx.role !== "super_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only firm or platform admins can view firm credits",
			})
		}

		const subOrgId = await this.resolveCallerBillingSubOrgId(ctx)
		if (!subOrgId) {
			return {
				subOrgId: null,
				subOrgName: null,
				wallet: null,
				appointmentsRemaining: 0,
				lowBalance: false,
			}
		}

		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, subOrgId))
			.limit(1)
		const wallet = await this.getWallet(subOrgId)
		const per = Math.max(1, wallet?.creditsPerAppointment ?? 1)
		const available = wallet?.availableCredits ?? 0
		const appointmentsRemaining = wallet ? Math.max(0, Math.floor(available / per)) : 0
		const lowBalance = Boolean(wallet && available < per)

		return {
			subOrgId,
			subOrgName: org?.name ?? null,
			wallet,
			appointmentsRemaining,
			lowBalance,
		}
	}

	async listMyLedger(
		ctx: QlegalSessionContext,
		input: { limit?: number }
	): Promise<{ items: FirmWalletLedgerEntry[] }> {
		const mine = await this.getMine(ctx)
		if (!mine.subOrgId || !mine.wallet) {
			return { items: [] }
		}
		return this.listLedger(mine.subOrgId, input.limit ?? 50)
	}

	async requestTopUp(
		ctx: QlegalSessionContext,
		input: { credits: number; note?: string }
	): Promise<FirmCreditTopUpRequest> {
		if (ctx.role !== "sub_org_admin" && ctx.role !== "admin" && ctx.role !== "super_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only firm or platform admins can request credit top-ups",
			})
		}

		const credits = Math.floor(input.credits)
		if (credits <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Requested credits must be positive" })
		}

		const subOrgId = await this.resolveCallerBillingSubOrgId(ctx)
		if (!subOrgId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No firm billing organization is linked to your account yet",
			})
		}

		if (ctx.role === "sub_org_admin" && !ctx.subOrgIds.includes(subOrgId)) {
			throw new ORPCError("FORBIDDEN", { message: "Not allowed for this organization" })
		}

		await this.ensureWallet(subOrgId)

		const [inserted] = await db
			.insert(firmCreditTopUpRequests)
			.values({
				subOrgId,
				requestedByUserId: ctx.userId,
				requestedCredits: credits,
				note: input.note?.trim() || null,
				status: "pending_quote",
			})
			.returning()

		if (!inserted) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create top-up request" })
		}

		await db.insert(auditEvents).values({
			actorUserId: ctx.userId,
			subOrgId,
			eventType: "firm_credit_top_up_requested",
			targetTable: "firm_credit_top_up_requests",
			targetId: inserted.id,
			payload: {
				requestedCredits: credits,
				note: input.note?.trim() || null,
			},
		})

		const shaped = await this.loadTopUpRequest(inserted.id)
		if (!shaped) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load top-up request" })
		}

		void this.messages
			.notifySuperAdminsFirmCreditTopUpRequested({
				subOrgName: shaped.subOrgName ?? "Firm",
				requestedCredits: credits,
				requesterName: shaped.requestedByName,
				requesterEmail: shaped.requestedByEmail,
				adminPath: "/admin/firm-credits",
			})
			.catch(err => {
				this.log.warn(
					`Failed to DM superadmins about top-up ${inserted.id}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			})

		this.log.log(
			`Firm credit top-up requested: id=${inserted.id} subOrg=${subOrgId} credits=${credits} by=${ctx.userId}`
		)

		return shaped
	}

	async listMyTopUpRequests(
		ctx: QlegalSessionContext,
		input: { limit?: number }
	): Promise<{ items: FirmCreditTopUpRequest[] }> {
		const subOrgId = await this.resolveCallerBillingSubOrgId(ctx)
		if (!subOrgId) return { items: [] }
		if (ctx.role === "sub_org_admin" && !ctx.subOrgIds.includes(subOrgId)) {
			throw new ORPCError("FORBIDDEN", { message: "Not allowed for this organization" })
		}
		return this.listTopUpRequests({
			subOrgId,
			status: "all",
			limit: input.limit ?? 50,
		})
	}

	async listTopUpRequests(input: {
		subOrgId?: string
		status?:
			| "open"
			| "all"
			| FirmCreditTopUpRequestStatus
		limit?: number
	}): Promise<{ items: FirmCreditTopUpRequest[] }> {
		const limit = Math.min(100, Math.max(1, input.limit ?? 50))
		const filters = []
		if (input.subOrgId) filters.push(eq(firmCreditTopUpRequests.subOrgId, input.subOrgId))
		if (!input.status || input.status === "open") {
			filters.push(inArray(firmCreditTopUpRequests.status, OPEN_TOP_UP_STATUSES))
		} else if (input.status !== "all") {
			filters.push(eq(firmCreditTopUpRequests.status, input.status))
		}

		const rows = await db
			.select({
				request: firmCreditTopUpRequests,
				subOrgName: subOrgs.name,
				requestedByName: users.name,
				requestedByEmail: users.email,
			})
			.from(firmCreditTopUpRequests)
			.leftJoin(subOrgs, eq(subOrgs.id, firmCreditTopUpRequests.subOrgId))
			.leftJoin(users, eq(users.id, firmCreditTopUpRequests.requestedByUserId))
			.where(filters.length > 0 ? and(...filters) : undefined)
			.orderBy(desc(firmCreditTopUpRequests.createdAt))
			.limit(limit)

		return {
			items: rows.map(r =>
				shapeTopUpRequest(r.request, {
					subOrgName: r.subOrgName,
					requestedByName: r.requestedByName,
					requestedByEmail: r.requestedByEmail,
				})
			),
		}
	}

	async quoteTopUpRequest(
		actorUserId: string,
		input: { requestId: string; amountPhp: number; quotedCredits?: number; note?: string }
	): Promise<FirmCreditTopUpRequest> {
		const amountPhp = Math.floor(input.amountPhp)
		if (amountPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Price must be a positive PHP amount" })
		}

		const request = await this.requireTopUpRow(input.requestId)
		if (request.status !== "pending_quote" && request.status !== "awaiting_payment") {
			throw new ORPCError("BAD_REQUEST", {
				message: `Cannot set price while request is ${request.status}`,
			})
		}

		const quotedCredits = Math.floor(input.quotedCredits ?? request.requestedCredits)
		if (quotedCredits <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Quoted credits must be positive" })
		}

		const now = new Date()
		const note = input.note?.trim()
		const [updated] = await db
			.update(firmCreditTopUpRequests)
			.set({
				status: "awaiting_payment",
				amountPhp,
				quotedCredits,
				note: note || request.note,
				quotedByUserId: actorUserId,
				quotedAt: now,
				updatedAt: now,
				metadata: {
					...(typeof request.metadata === "object" && request.metadata ? request.metadata : {}),
					checkoutUrl: null,
				},
			})
			.where(eq(firmCreditTopUpRequests.id, request.id))
			.returning()

		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to quote top-up request" })
		}

		await db.insert(auditEvents).values({
			actorUserId,
			subOrgId: request.subOrgId,
			eventType: "firm_credit_top_up_quoted",
			targetTable: "firm_credit_top_up_requests",
			targetId: request.id,
			payload: { amountPhp, quotedCredits },
		})

		const shaped = await this.loadTopUpRequest(request.id)
		if (!shaped) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load top-up request" })
		}

		void this.messages
			.notifyFirmCreditTopUpQuoted({
				recipientUserId: request.requestedByUserId,
				subOrgName: shaped.subOrgName ?? "your firm",
				credits: quotedCredits,
				amountPhp,
			})
			.catch(err => {
				this.log.warn(
					`Failed to DM requester about quote ${request.id}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			})

		return shaped
	}

	async rejectTopUpRequest(
		actorUserId: string,
		input: { requestId: string; reason: string }
	): Promise<FirmCreditTopUpRequest> {
		const reason = input.reason.trim()
		if (!reason) {
			throw new ORPCError("BAD_REQUEST", { message: "Rejection reason is required" })
		}

		const request = await this.requireTopUpRow(input.requestId)
		if (!OPEN_TOP_UP_STATUSES.includes(request.status)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Cannot reject a request that is ${request.status}`,
			})
		}

		const now = new Date()
		await db
			.update(firmCreditTopUpRequests)
			.set({
				status: "rejected",
				rejectionReason: reason,
				reviewedByUserId: actorUserId,
				reviewedAt: now,
				updatedAt: now,
			})
			.where(eq(firmCreditTopUpRequests.id, request.id))

		await db.insert(auditEvents).values({
			actorUserId,
			subOrgId: request.subOrgId,
			eventType: "firm_credit_top_up_rejected",
			targetTable: "firm_credit_top_up_requests",
			targetId: request.id,
			payload: { reason },
		})

		const shaped = await this.loadTopUpRequest(request.id)
		if (!shaped) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load top-up request" })
		}
		return shaped
	}

	async cancelTopUpRequest(
		ctx: QlegalSessionContext,
		input: { requestId: string }
	): Promise<FirmCreditTopUpRequest> {
		const request = await this.requireTopUpRow(input.requestId)
		await this.assertCallerCanAccessRequest(ctx, request)

		if (request.status !== "pending_quote" && request.status !== "awaiting_payment") {
			throw new ORPCError("BAD_REQUEST", {
				message: `Cannot cancel a request that is ${request.status}`,
			})
		}

		const now = new Date()
		await db
			.update(firmCreditTopUpRequests)
			.set({
				status: "cancelled",
				reviewedByUserId: ctx.userId,
				reviewedAt: now,
				updatedAt: now,
			})
			.where(eq(firmCreditTopUpRequests.id, request.id))

		const shaped = await this.loadTopUpRequest(request.id)
		if (!shaped) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load top-up request" })
		}
		return shaped
	}

	async submitTopUpPayment(
		ctx: QlegalSessionContext,
		input: { requestId: string; paymentReference: string }
	): Promise<FirmCreditTopUpRequest> {
		const paymentReference = input.paymentReference.trim()
		if (!paymentReference) {
			throw new ORPCError("BAD_REQUEST", { message: "Payment reference is required" })
		}

		const request = await this.requireTopUpRow(input.requestId)
		await this.assertCallerCanAccessRequest(ctx, request)

		if (request.status !== "awaiting_payment" && request.status !== "payment_submitted") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This request is not awaiting payment",
			})
		}
		if (!request.amountPhp || !request.quotedCredits) {
			throw new ORPCError("BAD_REQUEST", { message: "Quanby has not set a price yet" })
		}

		const now = new Date()
		await db
			.update(firmCreditTopUpRequests)
			.set({
				status: "payment_submitted",
				paymentReference,
				updatedAt: now,
			})
			.where(eq(firmCreditTopUpRequests.id, request.id))

		await db.insert(auditEvents).values({
			actorUserId: ctx.userId,
			subOrgId: request.subOrgId,
			eventType: "firm_credit_top_up_payment_submitted",
			targetTable: "firm_credit_top_up_requests",
			targetId: request.id,
			payload: { paymentReference },
		})

		const shaped = await this.loadTopUpRequest(request.id)
		if (!shaped) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load top-up request" })
		}

		void this.messages
			.notifySuperAdminsFirmCreditTopUpPaymentSubmitted({
				subOrgName: shaped.subOrgName ?? "Firm",
				credits: request.quotedCredits,
				amountPhp: request.amountPhp,
				paymentReference,
				requesterName: shaped.requestedByName,
				requesterEmail: shaped.requestedByEmail,
				adminPath: "/admin/firm-credits",
			})
			.catch(() => undefined)

		return shaped
	}

	async listTopUpPaymentBrands(
		ctx: QlegalSessionContext,
		input: { requestId: string }
	): Promise<MeetingPaymentBrands> {
		const request = await this.requireTopUpRow(input.requestId)
		await this.assertCallerCanAccessRequest(ctx, request)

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

	async getTopUpPaymentStatus(
		ctx: QlegalSessionContext,
		input: { requestId: string }
	): Promise<FirmCreditTopUpPaymentStatus> {
		const request = await this.requireTopUpRow(input.requestId)
		await this.assertCallerCanAccessRequest(ctx, request)

		if (request.status === "completed") {
			const succeeded = await this.findSucceededTopUpIntent(request.id)
			return this.shapeTopUpPaymentStatus(request, succeeded)
		}

		const succeeded = await this.findSucceededTopUpIntent(request.id)
		if (succeeded) {
			await this.fulfillTopUpRequest({
				requestId: request.id,
				actorUserId: ctx.userId,
				source: "payment_webhook",
				paymentIntentId: succeeded.id,
			}).catch(err => {
				this.log.warn(
					`Fulfill after status sync failed for ${request.id}: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			})
			const refreshed = await this.requireTopUpRow(request.id)
			return this.shapeTopUpPaymentStatus(refreshed, succeeded)
		}

		const active = await this.findActiveTopUpIntent(request.id)
		if (active) {
			const synced = await this.trySyncTopUpIntentFromTlpe(active, request.id, ctx.userId)
			const latestRequest = await this.requireTopUpRow(request.id)
			return this.shapeTopUpPaymentStatus(latestRequest, synced ?? active)
		}

		return this.shapeTopUpPaymentStatus(request, null)
	}

	async startTopUpCheckout(
		ctx: QlegalSessionContext,
		input: { requestId: string; paymentOptionCode?: string }
	): Promise<FirmCreditTopUpPaymentStatus & { paymentIntentId: string; status: NonNullable<FirmCreditTopUpPaymentStatus["status"]> }> {
		const request = await this.requireTopUpRow(input.requestId)
		await this.assertCallerCanAccessRequest(ctx, request)

		if (request.status !== "awaiting_payment" && request.status !== "payment_submitted") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This request is not awaiting payment",
			})
		}
		if (!request.amountPhp || request.amountPhp <= 0 || !request.quotedCredits) {
			throw new ORPCError("BAD_REQUEST", { message: "Quanby has not set a price yet" })
		}

		const existingPaid = await this.findSucceededTopUpIntent(request.id)
		if (existingPaid) {
			await this.fulfillTopUpRequest({
				requestId: request.id,
				actorUserId: ctx.userId,
				source: "payment_webhook",
				paymentIntentId: existingPaid.id,
			}).catch(() => undefined)
			const refreshed = await this.requireTopUpRow(request.id)
			const shaped = this.shapeTopUpPaymentStatus(refreshed, existingPaid)
			return { ...shaped, paymentIntentId: existingPaid.id, status: existingPaid.status }
		}

		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message:
					"Online checkout is not configured. Submit a payment reference instead, or ask Quanby ops.",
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
		await db
			.update(paymentIntents)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(paymentIntents.purpose, "firm_credit_top_up"),
					inArray(paymentIntents.status, ["pending", "processing"]),
					sql`${paymentIntents.metadata}->>'firmCreditTopUpRequestId' = ${request.id}`
				)
			)

		const [payer] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: ctx.userId,
				amount: request.amountPhp,
				currency: request.currency || "PHP",
				status: "pending",
				description: `Firm platform credits · ${request.quotedCredits} credits`,
				purpose: "firm_credit_top_up",
				provider: "tlpe",
				metadata: { firmCreditTopUpRequestId: request.id },
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create payment intent" })
		}

		try {
			const tlpeResult = await this.tlpe.createEasyPaymentLink({
				amountPhp: request.amountPhp,
				transactionId: intent.id,
				description: `Firm platform credits · ${request.quotedCredits}`,
				callbackUrl: tlpeFirmCreditTopUpPaymentCallbackUrl(request.id),
				customer: {
					email: payer?.email,
					name: payer?.name,
				},
				paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference,
			})

			const tlpeExternalId = resolveTlpeCheckoutExternalId(tlpeResult.tlpeTransactionId, intent.id)
			const [updated] = await db
				.update(paymentIntents)
				.set({
					...(tlpeExternalId ? { externalId: tlpeExternalId } : {}),
					status: "processing",
					metadata: {
						firmCreditTopUpRequestId: request.id,
						checkoutUrl: tlpeResult.link,
						merchantReferenceId: intent.id,
						paymentOptionCode: tlpeResolvedOption?.code ?? null,
						paymentBrandLabel: tlpeResolvedOption?.value ?? explicitPreference ?? null,
					},
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
				.returning()

			const finalIntent = updated ?? intent

			await db
				.update(firmCreditTopUpRequests)
				.set({
					paymentIntentId: finalIntent.id,
					status: "awaiting_payment",
					updatedAt: new Date(),
					metadata: {
						...(typeof request.metadata === "object" && request.metadata ? request.metadata : {}),
						checkoutUrl: tlpeResult.link,
					},
				})
				.where(eq(firmCreditTopUpRequests.id, request.id))

			const latest = await this.requireTopUpRow(request.id)
			const shaped = this.shapeTopUpPaymentStatus(latest, finalIntent)
			return { ...shaped, paymentIntentId: finalIntent.id, status: finalIntent.status }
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

	private shapeTopUpPaymentStatus(
		request: TopUpRequestRow,
		intent: typeof paymentIntents.$inferSelect | null
	): FirmCreditTopUpPaymentStatus {
		const meta = intent ? this.paymentMetadata(intent) : null
		const paid = intent?.status === "succeeded" || request.status === "completed"
		return {
			requestId: request.id,
			required: true,
			credits: Math.max(0, request.quotedCredits ?? request.requestedCredits),
			totalFeePhp: Math.max(0, request.amountPhp ?? 0),
			paid,
			paymentIntentId: intent?.id ?? request.paymentIntentId,
			status: intent?.status ?? null,
			qrCode: meta?.qrCode ?? null,
			checkoutUrl: meta?.checkoutUrl ?? null,
			paymentProvider: "tlpe",
			tlpeTestMode: tlpeDevTestSimulateEnabled(),
			selectedPaymentBrand: meta?.paymentBrandLabel ?? null,
			requestStatus: request.status,
			...settlementFieldsForApi(intent),
		}
	}

	private async findSucceededTopUpIntent(requestId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.purpose, "firm_credit_top_up"),
					eq(paymentIntents.status, "succeeded"),
					sql`${paymentIntents.metadata}->>'firmCreditTopUpRequestId' = ${requestId}`
				)
			)
			.orderBy(desc(paymentIntents.updatedAt))
			.limit(1)
		return row ?? null
	}

	private async findActiveTopUpIntent(requestId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.purpose, "firm_credit_top_up"),
					inArray(paymentIntents.status, ["pending", "processing"]),
					sql`${paymentIntents.metadata}->>'firmCreditTopUpRequestId' = ${requestId}`
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	private async trySyncTopUpIntentFromTlpe(
		intent: typeof paymentIntents.$inferSelect,
		requestId: string,
		actorUserId: string
	): Promise<typeof paymentIntents.$inferSelect | null> {
		if (!this.tlpe.isConfigured()) return null

		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			log: this.log,
			logLabel: "TLPE firm credit top-up sync failed",
		})
		if (!remote) return null

		if (intent.status === "succeeded") {
			await this.fulfillTopUpRequest({
				requestId,
				actorUserId,
				source: "payment_webhook",
				paymentIntentId: intent.id,
			}).catch(() => undefined)
			return intent
		}

		const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
		const [updated] = await db
			.update(paymentIntents)
			.set({
				...capture,
				...(remote.transactionId && (!intent.externalId || intent.externalId === intent.id)
					? { externalId: remote.transactionId }
					: {}),
			})
			.where(eq(paymentIntents.id, intent.id))
			.returning()
		const finalRow = updated ?? intent

		await this.fulfillTopUpRequest({
			requestId,
			actorUserId,
			source: "payment_webhook",
			paymentIntentId: finalRow.id,
		}).catch(err => {
			this.log.warn(
				`Fulfill after TLPE sync failed for ${requestId}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		})

		this.events.emitToUser(actorUserId, "firm-credits:top-up-updated", {
			paymentIntentId: finalRow.id,
			requestId,
			status: "succeeded" as const,
		})

		return finalRow
	}

	async confirmTopUpPayment(
		actorUserId: string,
		input: { requestId: string }
	): Promise<FirmCreditTopUpRequest> {
		const request = await this.requireTopUpRow(input.requestId)
		if (
			request.status !== "awaiting_payment" &&
			request.status !== "payment_submitted"
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Cannot confirm payment while request is ${request.status}`,
			})
		}
		return this.fulfillTopUpRequest({
			requestId: request.id,
			actorUserId,
			source: "admin_confirm",
		})
	}

	/**
	 * Apply credits after payment success (webhook or admin confirm). Idempotent.
	 */
	async fulfillTopUpRequest(input: {
		requestId: string
		actorUserId: string
		source: "admin_confirm" | "payment_webhook"
		paymentIntentId?: string
	}): Promise<FirmCreditTopUpRequest> {
		const request = await this.requireTopUpRow(input.requestId)
		if (request.status === "completed" && request.fulfilledLedgerId) {
			const shaped = await this.loadTopUpRequest(request.id)
			if (!shaped) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load top-up request" })
			}
			return shaped
		}
		if (request.status === "rejected" || request.status === "cancelled") {
			throw new ORPCError("BAD_REQUEST", {
				message: `Cannot fulfill a request that is ${request.status}`,
			})
		}

		const credits = Math.floor(request.quotedCredits ?? request.requestedCredits)
		if (credits <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "No credits to apply" })
		}

		await this.ensureWallet(request.subOrgId)

		const fulfilled = await db.transaction(async tx => {
			const [locked] = await tx
				.select()
				.from(firmCreditTopUpRequests)
				.where(eq(firmCreditTopUpRequests.id, request.id))
				.limit(1)
			if (!locked) {
				throw new ORPCError("NOT_FOUND", { message: "Top-up request not found" })
			}
			if (locked.status === "completed" && locked.fulfilledLedgerId) {
				return locked
			}

			const [wallet] = await tx
				.select()
				.from(firmWallets)
				.where(eq(firmWallets.subOrgId, locked.subOrgId))
				.limit(1)
			if (!wallet) {
				throw new ORPCError("NOT_FOUND", { message: "Firm wallet not found" })
			}

			const next = wallet.availableCredits + credits
			const now = new Date()
			await tx
				.update(firmWallets)
				.set({ availableCredits: next, updatedAt: now })
				.where(eq(firmWallets.subOrgId, locked.subOrgId))

			const [ledger] = await tx
				.insert(firmWalletLedger)
				.values({
					subOrgId: locked.subOrgId,
					amountCredits: credits,
					balanceAfterCredits: next,
					entryType: "top_up",
					actorUserId: input.actorUserId,
					metadata: {
						note: locked.note,
						topUpRequestId: locked.id,
						amountPhp: locked.amountPhp,
						source: input.source,
						paymentIntentId: input.paymentIntentId ?? locked.paymentIntentId,
					},
				})
				.returning()

			if (!ledger) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to write credit ledger" })
			}

			const [updated] = await tx
				.update(firmCreditTopUpRequests)
				.set({
					status: "completed",
					fulfilledLedgerId: ledger.id,
					paymentIntentId: input.paymentIntentId ?? locked.paymentIntentId,
					reviewedByUserId: input.actorUserId,
					reviewedAt: now,
					updatedAt: now,
				})
				.where(eq(firmCreditTopUpRequests.id, locked.id))
				.returning()

			return updated ?? locked
		})

		await db.insert(auditEvents).values({
			actorUserId: input.actorUserId,
			subOrgId: fulfilled.subOrgId,
			eventType: "firm_credit_top_up_completed",
			targetTable: "firm_credit_top_up_requests",
			targetId: fulfilled.id,
			payload: {
				credits,
				amountPhp: fulfilled.amountPhp,
				source: input.source,
				paymentIntentId: input.paymentIntentId ?? fulfilled.paymentIntentId,
			},
		})

		const shaped = await this.loadTopUpRequest(fulfilled.id)
		if (!shaped) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load top-up request" })
		}
		return shaped
	}

	async fulfillTopUpFromPaymentIntent(paymentIntentId: string): Promise<void> {
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, paymentIntentId))
			.limit(1)
		if (!intent || intent.purpose !== "firm_credit_top_up") return
		if (intent.status !== "succeeded") return

		const meta = (intent.metadata ?? null) as Record<string, unknown> | null
		const requestId =
			typeof meta?.firmCreditTopUpRequestId === "string"
				? meta.firmCreditTopUpRequestId
				: null
		if (!requestId) {
			this.log.warn(`firm_credit_top_up intent ${intent.id} missing request id in metadata`)
			return
		}

		await this.fulfillTopUpRequest({
			requestId,
			actorUserId: intent.userId,
			source: "payment_webhook",
			paymentIntentId: intent.id,
		})
	}

	private async loadTopUpRequest(requestId: string): Promise<FirmCreditTopUpRequest | null> {
		const [row] = await db
			.select({
				request: firmCreditTopUpRequests,
				subOrgName: subOrgs.name,
				requestedByName: users.name,
				requestedByEmail: users.email,
			})
			.from(firmCreditTopUpRequests)
			.leftJoin(subOrgs, eq(subOrgs.id, firmCreditTopUpRequests.subOrgId))
			.leftJoin(users, eq(users.id, firmCreditTopUpRequests.requestedByUserId))
			.where(eq(firmCreditTopUpRequests.id, requestId))
			.limit(1)
		if (!row) return null
		return shapeTopUpRequest(row.request, {
			subOrgName: row.subOrgName,
			requestedByName: row.requestedByName,
			requestedByEmail: row.requestedByEmail,
		})
	}

	private async requireTopUpRow(requestId: string): Promise<TopUpRequestRow> {
		const [row] = await db
			.select()
			.from(firmCreditTopUpRequests)
			.where(eq(firmCreditTopUpRequests.id, requestId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: "Top-up request not found" })
		}
		return row
	}

	private async assertCallerCanAccessRequest(
		ctx: QlegalSessionContext,
		request: TopUpRequestRow
	): Promise<void> {
		if (ctx.role === "super_admin") return
		const billingId = await this.resolveCallerBillingSubOrgId(ctx)
		if (billingId && billingId === request.subOrgId) return
		if (request.requestedByUserId === ctx.userId) return
		if (ctx.role === "sub_org_admin" && ctx.subOrgIds.includes(request.subOrgId)) return
		throw new ORPCError("FORBIDDEN", { message: "Not allowed for this top-up request" })
	}

	async topUp(input: {
		subOrgId: string
		credits: number
		actorUserId: string
		note?: string
	}): Promise<FirmWallet> {
		const credits = Math.floor(input.credits)
		if (credits <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Top-up credits must be a positive integer" })
		}

		await this.ensureWallet(input.subOrgId)

		return db.transaction(async tx => {
			const [wallet] = await tx
				.select()
				.from(firmWallets)
				.where(eq(firmWallets.subOrgId, input.subOrgId))
				.limit(1)
			if (!wallet) {
				throw new ORPCError("NOT_FOUND", { message: "Firm wallet not found" })
			}

			const next = wallet.availableCredits + credits
			const now = new Date()
			await tx
				.update(firmWallets)
				.set({ availableCredits: next, updatedAt: now })
				.where(eq(firmWallets.subOrgId, input.subOrgId))

			await tx.insert(firmWalletLedger).values({
				subOrgId: input.subOrgId,
				amountCredits: credits,
				balanceAfterCredits: next,
				entryType: "top_up",
				actorUserId: input.actorUserId,
				metadata: input.note?.trim() ? { note: input.note.trim() } : null,
			})

			return {
				...shapeWallet(wallet),
				availableCredits: next,
				updatedAt: now.toISOString(),
			}
		})
	}

	/**
	 * Resolve the firm credit wallet that covers platform fees for this appointment, if any.
	 * ENPs usually live on a personal workspace; firm billing is the Admin-created law firm
	 * (membership audit / ENTERPRISE_FIRM_BILLING_SUB_ORG_ID), not that personal row.
	 */
	async resolveBillingWalletForAppointment(appointmentId: string): Promise<{
		subOrgId: string
		wallet: FirmWalletRow
	} | null> {
		const [apt] = await db
			.select({ enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return null

		const [enp] = await db
			.select({
				subOrgId: enpProfiles.subOrgId,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, apt.enpUserId))
			.limit(1)

		const candidateIds: string[] = []

		if (enp?.subOrgId) candidateIds.push(enp.subOrgId)

		const firmFromMembership = enp?.email
			? await this.findLatestFirmSubOrgIdForEnpEmail(enp.email)
			: null
		if (firmFromMembership) candidateIds.push(firmFromMembership)

		const fallbackId = env.ENTERPRISE_FIRM_BILLING_SUB_ORG_ID?.trim()
		if (fallbackId) candidateIds.push(fallbackId)

		const seen = new Set<string>()
		for (const id of candidateIds) {
			if (!id || seen.has(id)) continue
			seen.add(id)
			const [wallet] = await db
				.select()
				.from(firmWallets)
				.where(and(eq(firmWallets.subOrgId, id), eq(firmWallets.coversClientPlatformFee, true)))
				.limit(1)
			if (!wallet) continue

			const [org] = await db
				.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
				.from(subOrgs)
				.where(eq(subOrgs.id, id))
				.limit(1)
			if (!org || org.deletedAt) continue
			// Prefer firm wallets; allow personal only if it somehow has a covering wallet.
			if (org.kind === "firm" || id === enp?.subOrgId) {
				return { subOrgId: wallet.subOrgId, wallet }
			}
		}

		return null
	}

	/** Latest Admin firm membership for this ENP (DocOnChain invite/move/join audit). */
	private async findLatestFirmSubOrgIdForEnpEmail(enpEmail: string): Promise<string | null> {
		const email = enpEmail.trim().toLowerCase()
		if (!email) return null

		const [hit] = await db
			.select({
				firmSubOrgId: auditEvents.targetId,
				kind: subOrgs.kind,
				deletedAt: subOrgs.deletedAt,
			})
			.from(auditEvents)
			.innerJoin(subOrgs, eq(subOrgs.id, auditEvents.targetId))
			.where(
				and(
					inArray(auditEvents.eventType, [
						"admin_doconchain_member_moved",
						"admin_doconchain_member_joined",
						"admin_doconchain_member_invited",
					]),
					eq(auditEvents.targetTable, "sub_orgs"),
					isNotNull(auditEvents.targetId),
					eq(subOrgs.kind, "firm"),
					isNull(subOrgs.deletedAt),
					sql`lower(coalesce(${auditEvents.payload}->>'email', '')) = ${email}`
				)
			)
			.orderBy(desc(auditEvents.occurredAt))
			.limit(1)

		return hit?.firmSubOrgId?.trim() || null
	}

	async isFirmSponsoredPlatformFee(appointmentId: string): Promise<boolean> {
		const resolved = await this.resolveBillingWalletForAppointment(appointmentId)
		return Boolean(resolved)
	}

	async assertCreditsAvailableForStart(appointmentId: string): Promise<void> {
		const resolved = await this.resolveBillingWalletForAppointment(appointmentId)
		if (!resolved) return

		const need = Math.max(1, resolved.wallet.creditsPerAppointment)
		if (resolved.wallet.availableCredits < need) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Firm platform credits are insufficient (${resolved.wallet.availableCredits} available, ${need} required). Top up the firm credit wallet before starting this meeting.`,
			})
		}
	}

	/**
	 * Debit firm credits once when an appointment ends. Idempotent per appointmentId.
	 * Insufficient balance still debits (may go negative) so end-session is not blocked after work is done.
	 */
	async debitForCompletedAppointment(input: {
		appointmentId: string
		kind?: string | null
	}): Promise<{ debited: boolean; skippedReason?: string }> {
		if (input.kind === "commission_hearing") {
			return { debited: false, skippedReason: "commission_hearing" }
		}

		const resolved = await this.resolveBillingWalletForAppointment(input.appointmentId)
		if (!resolved) {
			return { debited: false, skippedReason: "no_firm_wallet" }
		}

		const cost = Math.max(1, resolved.wallet.creditsPerAppointment)

		try {
			return await db.transaction(async tx => {
				const already = await this.findAppointmentDebitTx(tx, input.appointmentId)
				if (already) {
					return { debited: false, skippedReason: "already_debited" }
				}

				const [wallet] = await tx
					.select()
					.from(firmWallets)
					.where(eq(firmWallets.subOrgId, resolved.subOrgId))
					.limit(1)
				if (!wallet) {
					return { debited: false, skippedReason: "wallet_missing" }
				}

				const next = wallet.availableCredits - cost
				if (next < 0) {
					this.log.warn(
						`Firm wallet ${resolved.subOrgId} going negative (${wallet.availableCredits} → ${next}) after appointment ${input.appointmentId}`
					)
				}

				const now = new Date()
				await tx
					.update(firmWallets)
					.set({ availableCredits: next, updatedAt: now })
					.where(eq(firmWallets.subOrgId, resolved.subOrgId))

				await tx.insert(firmWalletLedger).values({
					subOrgId: resolved.subOrgId,
					amountCredits: -cost,
					balanceAfterCredits: next,
					entryType: "appointment_debit" satisfies FirmWalletLedgerEntryType,
					appointmentId: input.appointmentId,
					metadata: { creditsPerAppointment: cost },
				})

				return { debited: true }
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			// Unique index race: another path already debited this appointment.
			if (/firm_wallet_ledger_appointment_debit_uidx|duplicate key|unique constraint/i.test(msg)) {
				return { debited: false, skippedReason: "already_debited" }
			}
			this.log.warn(
				`Firm credit debit failed for appointment ${input.appointmentId}: ${msg.slice(0, 300)}`
			)
			return { debited: false, skippedReason: "error" }
		}
	}

	private async findAppointmentDebitTx(tx: DbTx, appointmentId: string) {
		const [row] = await tx
			.select({ id: firmWalletLedger.id })
			.from(firmWalletLedger)
			.where(
				and(
					eq(firmWalletLedger.appointmentId, appointmentId),
					eq(firmWalletLedger.entryType, "appointment_debit")
				)
			)
			.limit(1)
		return row ?? null
	}
}
