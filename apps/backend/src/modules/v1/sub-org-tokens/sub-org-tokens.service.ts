import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, inArray } from "drizzle-orm"

import type {
	EnpTokenGrantRequest,
	ListEnpTokenGrantRequestsResult,
	ListSubOrgTokenAllocationsResult,
	ListSubOrgTokenMembersResult,
	MeetingPaymentBrands,
	PaySubOrgTokenAllocationResult,
	SubOrgTokenAllocationPayStatus,
	SubOrgTokenAllocationRequest,
	SubOrgTokenGrantResult,
	SubOrgTokenPool,
} from "@repo/contracts"
import {
	clientTokenLedger,
	clientTokenWallets,
	enpProfiles,
	enpTokenGrantRequests,
	paymentIntents,
	subOrgs,
	subOrgTokenAllocationRequests,
	subOrgTokenLedger,
	subOrgTokenWallets,
	users,
	type ClientTokenLedgerEntryType,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import {
	isTlpeBrandUnavailableOnTestApi,
	tlpeBrandUnavailableMessage,
} from "@/services/tlpe/tlpe-brand-availability"
import { tlpeSubOrgTokenAllocationCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { resolveTlpePaymentOption } from "@/services/tlpe/tlpe-options"
import {
	extractTlpeTransactionIdFromCheckoutUrl,
	resolveTlpeCheckoutExternalId,
} from "@/services/tlpe/tlpe-sync-transaction-ids"
import { tlpeConfigured } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { atomicCreditTokenWalletAgainstDebt } from "@/modules/v1/payments/lib/atomic-balance"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"
import { TOKEN_SIGNUP_BONUS } from "@/modules/v1/tokens/lib/token-purchase"

import { EventsService } from "../events/events.service"
import { shouldCreditSubOrgTokenAllocation } from "./lib/allocation-credit"
import { isFirmEnpManagedBySubOrgAdmin } from "./lib/firm-enp-token-scope"
import {
	atomicCreditSubOrgTokenWallet,
	atomicDebitSubOrgTokenWallet,
	ensureSubOrgTokenWalletTx,
} from "./lib/sub-org-token-wallet"

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type PaymentIntentRow = typeof paymentIntents.$inferSelect
type AllocationRow = typeof subOrgTokenAllocationRequests.$inferSelect
type GrantRow = typeof enpTokenGrantRequests.$inferSelect

function paymentMetadata(row: PaymentIntentRow): {
	checkoutUrl: string | null
	qrCode: string | null
	paymentBrandLabel: string | null
	tokensToCredit: number
	allocationRequestId: string | null
	subOrgId: string | null
} {
	const meta =
		typeof row.metadata === "object" && row.metadata
			? (row.metadata as Record<string, unknown>)
			: {}
	const checkoutUrl = typeof meta.checkoutUrl === "string" ? meta.checkoutUrl.trim() || null : null
	const qrCode = typeof meta.qrCode === "string" ? meta.qrCode.trim() || null : null
	const paymentBrandLabel =
		typeof meta.paymentBrandLabel === "string" ? meta.paymentBrandLabel.trim() || null : null
	const tokensToCredit =
		typeof meta.tokensToCredit === "number" && Number.isFinite(meta.tokensToCredit)
			? Math.max(0, Math.floor(meta.tokensToCredit))
			: 0
	const allocationRequestId =
		typeof meta.allocationRequestId === "string" ? meta.allocationRequestId.trim() || null : null
	const subOrgId = typeof meta.subOrgId === "string" ? meta.subOrgId.trim() || null : null
	return {
		checkoutUrl,
		qrCode: qrCode ?? checkoutUrl,
		paymentBrandLabel,
		tokensToCredit,
		allocationRequestId,
		subOrgId,
	}
}

function shapeAllocation(
	row: AllocationRow,
	orgName: string,
	requestedByName: string,
	requestedByEmail: string
): SubOrgTokenAllocationRequest {
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		subOrgName: orgName,
		requestedByUserId: row.requestedByUserId,
		requestedByName,
		requestedByEmail,
		requestedTokens: row.requestedTokens,
		quotedAmountPhp: row.quotedAmountPhp,
		status: row.status,
		createdAt: row.createdAt.toISOString(),
		quotedAt: row.quotedAt?.toISOString() ?? null,
		updatedAt: row.updatedAt.toISOString(),
	}
}

function shapeGrant(row: GrantRow, enpName: string, enpEmail: string): EnpTokenGrantRequest {
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		enpUserId: row.enpUserId,
		enpName,
		enpEmail,
		requestedTokens: row.requestedTokens,
		status: row.status,
		createdAt: row.createdAt.toISOString(),
		decidedAt: row.decidedAt?.toISOString() ?? null,
	}
}

@Injectable()
export class SubOrgTokensService {
	private readonly log = new Logger(SubOrgTokensService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	private requireUser(ctx: QlegalSessionContext | null): string {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return ctx.userId
	}

	private requireTenantSubOrgId(ctx: QlegalSessionContext | null): string {
		this.requireUser(ctx)
		const ids = tenantSubOrgIds(ctx)
		if (!ids || ids.length === 0) {
			throw new ORPCError("FORBIDDEN", { message: "No sub-organization is assigned to this admin" })
		}
		return ids[0]!
	}

	async listAllocations(input: {
		status?: SubOrgTokenAllocationRequest["status"]
		limit?: number
		offset?: number
	}): Promise<ListSubOrgTokenAllocationsResult> {
		const limit = input.limit ?? 50
		const offset = input.offset ?? 0
		const statusFilter = input.status
			? eq(subOrgTokenAllocationRequests.status, input.status)
			: undefined

		const [totalRow] = await db
			.select({ n: count() })
			.from(subOrgTokenAllocationRequests)
			.where(statusFilter)

		const rows = await db
			.select({
				request: subOrgTokenAllocationRequests,
				orgName: subOrgs.name,
				requestedByName: users.name,
				requestedByEmail: users.email,
			})
			.from(subOrgTokenAllocationRequests)
			.innerJoin(subOrgs, eq(subOrgTokenAllocationRequests.subOrgId, subOrgs.id))
			.innerJoin(users, eq(subOrgTokenAllocationRequests.requestedByUserId, users.id))
			.where(statusFilter)
			.orderBy(desc(subOrgTokenAllocationRequests.createdAt))
			.limit(limit)
			.offset(offset)

		return {
			total: Number(totalRow?.n ?? 0),
			items: rows.map(r =>
				shapeAllocation(r.request, r.orgName, r.requestedByName, r.requestedByEmail)
			),
		}
	}

	async quoteAllocation(
		input: { requestId: string; amountPhp: number },
		actorUserId: string
	): Promise<SubOrgTokenAllocationRequest> {
		const amountPhp = Math.floor(input.amountPhp)
		if (amountPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Quoted amount must be a positive PHP amount" })
		}
		const now = new Date()
		const [updated] = await db
			.update(subOrgTokenAllocationRequests)
			.set({
				quotedAmountPhp: amountPhp,
				quotedByUserId: actorUserId,
				quotedAt: now,
				status: "quoted",
				updatedAt: now,
			})
			.where(
				and(
					eq(subOrgTokenAllocationRequests.id, input.requestId),
					eq(subOrgTokenAllocationRequests.status, "pending")
				)
			)
			.returning()
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only a pending request can be quoted",
			})
		}
		const shaped = await this.loadAllocation(updated.id)
		void this.sendQuoteEmail(shaped).catch(err => {
			this.log.warn(
				`Failed to email allocation quote ${updated.id}: ${err instanceof Error ? err.message : String(err)}`
			)
		})
		return shaped
	}

	async rejectAllocation(
		input: { requestId: string; reason?: string },
		_actorUserId: string
	): Promise<SubOrgTokenAllocationRequest> {
		const now = new Date()
		const [updated] = await db
			.update(subOrgTokenAllocationRequests)
			.set({
				status: "rejected",
				rejectedReason: input.reason?.trim() || null,
				updatedAt: now,
			})
			.where(
				and(
					eq(subOrgTokenAllocationRequests.id, input.requestId),
					inArray(subOrgTokenAllocationRequests.status, ["pending", "quoted"])
				)
			)
			.returning()
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only a pending or quoted request can be rejected",
			})
		}
		return this.loadAllocation(updated.id)
	}

	async getPool(ctx: QlegalSessionContext | null): Promise<SubOrgTokenPool> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		await db.transaction(async tx => {
			await ensureSubOrgTokenWalletTx(tx, subOrgId)
		})
		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, subOrgId))
			.limit(1)
		const [wallet] = await db
			.select()
			.from(subOrgTokenWallets)
			.where(eq(subOrgTokenWallets.subOrgId, subOrgId))
			.limit(1)
		const [open] = await db
			.select()
			.from(subOrgTokenAllocationRequests)
			.where(
				and(
					eq(subOrgTokenAllocationRequests.subOrgId, subOrgId),
					inArray(subOrgTokenAllocationRequests.status, ["pending", "quoted"])
				)
			)
			.orderBy(desc(subOrgTokenAllocationRequests.createdAt))
			.limit(1)
		const ledger = await db
			.select()
			.from(subOrgTokenLedger)
			.where(eq(subOrgTokenLedger.subOrgId, subOrgId))
			.orderBy(desc(subOrgTokenLedger.createdAt))
			.limit(20)
		return {
			subOrgId,
			subOrgName: org?.name ?? "Sub-organization",
			availableTokens: wallet?.availableTokens ?? 0,
			openAllocation: open
				? {
						id: open.id,
						requestedTokens: open.requestedTokens,
						quotedAmountPhp: open.quotedAmountPhp,
						status: open.status,
						createdAt: open.createdAt.toISOString(),
					}
				: null,
			recentLedger: ledger.map(row => ({
				id: row.id,
				amountTokens: row.amountTokens,
				balanceAfterTokens: row.balanceAfterTokens,
				entryType: row.entryType,
				paymentIntentId: row.paymentIntentId,
				allocationRequestId: row.allocationRequestId,
				grantRequestId: row.grantRequestId,
				enpUserId: row.enpUserId,
				createdAt: row.createdAt.toISOString(),
			})),
			updatedAt: (wallet?.updatedAt ?? new Date()).toISOString(),
		}
	}

	async createAllocation(
		ctx: QlegalSessionContext | null,
		input: { requestedTokens: number }
	): Promise<SubOrgTokenAllocationRequest> {
		const userId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const requestedTokens = Math.floor(input.requestedTokens)
		if (requestedTokens <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Requested tokens must be a positive integer" })
		}
		try {
			const [row] = await db
				.insert(subOrgTokenAllocationRequests)
				.values({
					subOrgId,
					requestedByUserId: userId,
					requestedTokens,
					status: "pending",
				})
				.returning()
			if (!row)
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create request" })
			return this.loadAllocation(row.id)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("sub_org_token_allocation_requests_open_uidx") || msg.includes("unique")) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"You already have an open token request. Wait for it to be quoted, paid, or rejected.",
				})
			}
			throw e
		}
	}

	async listPaymentBrands(ctx: QlegalSessionContext | null): Promise<MeetingPaymentBrands> {
		this.requireTenantSubOrgId(ctx)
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

	async payAllocation(
		ctx: QlegalSessionContext | null,
		input: { requestId: string; paymentOptionCode?: string }
	): Promise<PaySubOrgTokenAllocationResult> {
		const userId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const [request] = await db
			.select()
			.from(subOrgTokenAllocationRequests)
			.where(eq(subOrgTokenAllocationRequests.id, input.requestId))
			.limit(1)
		if (!request || request.subOrgId !== subOrgId) {
			throw new ORPCError("NOT_FOUND", { message: "Allocation request not found" })
		}
		if (request.status !== "quoted" || !request.quotedAmountPhp || request.quotedAmountPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This request does not have a price to pay yet",
			})
		}

		if (!tlpeConfigured()) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "AltPayNet TLPE is not configured on this server",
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
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "sub_org_token_allocation"),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)

		const [payer] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)

		const amountPhp = request.quotedAmountPhp
		const tokensToCredit = request.requestedTokens
		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId,
				amount: amountPhp,
				currency: "PHP",
				status: "pending",
				description: `Sub-org token allocation · ${tokensToCredit} tokens`,
				purpose: "sub_org_token_allocation",
				provider: "tlpe",
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create payment intent" })
		}

		await db
			.update(subOrgTokenAllocationRequests)
			.set({ paymentIntentId: intent.id, updatedAt: now })
			.where(eq(subOrgTokenAllocationRequests.id, request.id))

		try {
			const tlpeResult = await this.tlpe.createEasyPaymentLink({
				amountPhp,
				transactionId: intent.id,
				description: `QLegal sub-org tokens · ${tokensToCredit}`,
				callbackUrl: tlpeSubOrgTokenAllocationCallbackUrl(intent.id),
				customer: {
					email: payer?.email,
					name: payer?.name,
				},
				paymentOptionCode: tlpeResolvedOption?.value ?? explicitPreference,
			})
			const tlpeGatewayId =
				tlpeResult.tlpeTransactionId ?? extractTlpeTransactionIdFromCheckoutUrl(tlpeResult.link)
			const tlpeExternalId = resolveTlpeCheckoutExternalId(tlpeGatewayId, intent.id)
			const [updated] = await db
				.update(paymentIntents)
				.set({
					...(tlpeExternalId ? { externalId: tlpeExternalId } : {}),
					status: "processing",
					metadata: {
						tokensToCredit,
						allocationRequestId: request.id,
						subOrgId,
						checkoutUrl: tlpeResult.link,
						merchantReferenceId: intent.id,
						...(tlpeGatewayId ? { tlpeTransactionId: tlpeGatewayId } : {}),
						paymentOptionCode: tlpeResolvedOption?.code ?? null,
						paymentBrandLabel: tlpeResolvedOption?.value ?? null,
					},
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
				.returning()
			const finalRow = updated ?? intent
			const meta = paymentMetadata(finalRow)
			return {
				paymentIntentId: finalRow.id,
				checkoutUrl: meta.checkoutUrl,
				tokensToCredit,
				amountPhp,
				status: finalRow.status,
				qrCode: meta.qrCode,
				selectedPaymentBrand: meta.paymentBrandLabel,
				tlpeTestMode: this.tlpe.isTestMode(),
			}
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

	async getPayStatus(
		ctx: QlegalSessionContext | null,
		paymentIntentId: string,
		opts?: { syncFromRemote?: boolean; tlpeTransactionId?: string | null }
	): Promise<SubOrgTokenAllocationPayStatus> {
		const userId = this.requireUser(ctx)
		this.requireTenantSubOrgId(ctx)
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.id, paymentIntentId),
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "sub_org_token_allocation")
				)
			)
			.limit(1)
		if (!intent) {
			throw new ORPCError("NOT_FOUND", { message: "Allocation payment not found" })
		}

		let row = intent
		if (row.status === "succeeded") {
			await this.creditFromSucceededAllocation(row)
		} else if ((row.status === "pending" || row.status === "processing") && opts?.syncFromRemote) {
			const synced = await this.trySyncAndCredit(row, {
				force: true,
				transactionIdHint: opts?.tlpeTransactionId,
			})
			if (synced) row = synced
		}

		const meta = paymentMetadata(row)
		const pool = row.status === "succeeded" ? await this.getPool(ctx) : null
		return {
			paymentIntentId: row.id,
			status: row.status,
			paid: row.status === "succeeded",
			amountPhp: Math.max(0, Math.floor(Number(row.amount) || 0)),
			tokensToCredit: meta.tokensToCredit,
			checkoutUrl: meta.checkoutUrl,
			qrCode: meta.qrCode,
			selectedPaymentBrand: meta.paymentBrandLabel,
			availableTokens: pool?.availableTokens,
		}
	}

	async creditFromSucceededAllocation(
		intent: PaymentIntentRow
	): Promise<{ credited: boolean; availableTokens: number }> {
		const meta = paymentMetadata(intent)
		let tokensToCredit = meta.tokensToCredit
		let subOrgId = meta.subOrgId
		let allocationRequestId = meta.allocationRequestId

		if ((!tokensToCredit || !subOrgId) && allocationRequestId) {
			const [req] = await db
				.select()
				.from(subOrgTokenAllocationRequests)
				.where(eq(subOrgTokenAllocationRequests.id, allocationRequestId))
				.limit(1)
			if (req) {
				tokensToCredit = tokensToCredit || req.requestedTokens
				subOrgId = subOrgId || req.subOrgId
			}
		}
		if (!subOrgId) {
			const [req] = await db
				.select()
				.from(subOrgTokenAllocationRequests)
				.where(eq(subOrgTokenAllocationRequests.paymentIntentId, intent.id))
				.limit(1)
			if (req) {
				subOrgId = req.subOrgId
				allocationRequestId = allocationRequestId || req.id
				tokensToCredit = tokensToCredit || req.requestedTokens
			}
		}

		const precheck = shouldCreditSubOrgTokenAllocation({
			purpose: intent.purpose,
			status: intent.status,
			tokensToCredit,
			existingLedgerForIntent: false,
		})
		if (!precheck.credit && precheck.reason !== "already_credited") {
			return { credited: false, availableTokens: 0 }
		}
		if (!subOrgId) {
			this.log.warn(`Allocation credit missing subOrgId for intent ${intent.id}`)
			return { credited: false, availableTokens: 0 }
		}

		return db.transaction(async tx => {
			const [existing] = await tx
				.select({ id: subOrgTokenLedger.id })
				.from(subOrgTokenLedger)
				.where(eq(subOrgTokenLedger.paymentIntentId, intent.id))
				.limit(1)
			const gate = shouldCreditSubOrgTokenAllocation({
				purpose: intent.purpose,
				status: intent.status,
				tokensToCredit,
				existingLedgerForIntent: Boolean(existing),
			})
			if (!gate.credit) {
				const [wallet] = await tx
					.select({ availableTokens: subOrgTokenWallets.availableTokens })
					.from(subOrgTokenWallets)
					.where(eq(subOrgTokenWallets.subOrgId, subOrgId))
					.limit(1)
				return { credited: false, availableTokens: wallet?.availableTokens ?? 0 }
			}

			const now = new Date()
			const credited = await atomicCreditSubOrgTokenWallet(tx, {
				subOrgId,
				tokens: tokensToCredit,
				now,
			})
			try {
				await tx.insert(subOrgTokenLedger).values({
					subOrgId,
					amountTokens: tokensToCredit,
					balanceAfterTokens: credited.availableTokens,
					entryType: "allocation_purchase",
					paymentIntentId: intent.id,
					allocationRequestId,
					actorUserId: intent.userId,
					metadata: {
						amountPhp: Number(intent.amount),
						tokensToCredit,
					},
					createdAt: now,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				if (msg.includes("sub_org_token_ledger_payment_intent_uidx") || msg.includes("unique")) {
					return { credited: false, availableTokens: credited.availableTokens }
				}
				throw e
			}
			if (allocationRequestId) {
				await tx
					.update(subOrgTokenAllocationRequests)
					.set({ status: "paid", updatedAt: now, paymentIntentId: intent.id })
					.where(eq(subOrgTokenAllocationRequests.id, allocationRequestId))
			}
			return { credited: true, availableTokens: credited.availableTokens }
		})
	}

	async listGrantQueue(ctx: QlegalSessionContext | null): Promise<ListEnpTokenGrantRequestsResult> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const rows = await db
			.select({
				request: enpTokenGrantRequests,
				enpName: users.name,
				enpEmail: users.email,
			})
			.from(enpTokenGrantRequests)
			.innerJoin(users, eq(enpTokenGrantRequests.enpUserId, users.id))
			.where(
				and(
					eq(enpTokenGrantRequests.subOrgId, subOrgId),
					eq(enpTokenGrantRequests.status, "pending")
				)
			)
			.orderBy(desc(enpTokenGrantRequests.createdAt))
		return {
			items: rows.map(r => shapeGrant(r.request, r.enpName, r.enpEmail)),
		}
	}

	async listMembers(ctx: QlegalSessionContext | null): Promise<ListSubOrgTokenMembersResult> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const rows = await db
			.select({
				userId: users.id,
				name: users.name,
				email: users.email,
				availableTokens: clientTokenWallets.availableTokens,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.leftJoin(clientTokenWallets, eq(clientTokenWallets.userId, users.id))
			.where(eq(enpProfiles.subOrgId, subOrgId))
			.orderBy(users.name)
		return {
			items: rows.map(r => ({
				userId: r.userId,
				name: r.name,
				email: r.email,
				availableTokens: r.availableTokens ?? 0,
			})),
		}
	}

	async approveGrant(
		ctx: QlegalSessionContext | null,
		input: { requestId: string }
	): Promise<SubOrgTokenGrantResult> {
		const actorId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const [request] = await db
			.select()
			.from(enpTokenGrantRequests)
			.where(eq(enpTokenGrantRequests.id, input.requestId))
			.limit(1)
		if (!request || request.subOrgId !== subOrgId) {
			throw new ORPCError("NOT_FOUND", { message: "Grant request not found" })
		}
		if (request.status !== "pending") {
			throw new ORPCError("BAD_REQUEST", { message: "Only a pending request can be approved" })
		}
		const result = await this.transferToEnp({
			subOrgId,
			enpUserId: request.enpUserId,
			tokens: request.requestedTokens,
			actorUserId: actorId,
			grantRequestId: request.id,
		})
		const now = new Date()
		await db
			.update(enpTokenGrantRequests)
			.set({
				status: "approved",
				decidedByUserId: actorId,
				decidedAt: now,
				updatedAt: now,
			})
			.where(eq(enpTokenGrantRequests.id, request.id))
		void this.sendGrantDecisionEmail(request.enpUserId, {
			approved: true,
			tokens: request.requestedTokens,
		})
		return result
	}

	async rejectGrant(
		ctx: QlegalSessionContext | null,
		input: { requestId: string; reason?: string }
	): Promise<EnpTokenGrantRequest> {
		const actorId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const now = new Date()
		const [updated] = await db
			.update(enpTokenGrantRequests)
			.set({
				status: "rejected",
				decidedByUserId: actorId,
				decidedAt: now,
				rejectedReason: input.reason?.trim() || null,
				updatedAt: now,
			})
			.where(
				and(
					eq(enpTokenGrantRequests.id, input.requestId),
					eq(enpTokenGrantRequests.subOrgId, subOrgId),
					eq(enpTokenGrantRequests.status, "pending")
				)
			)
			.returning()
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", { message: "Only a pending request can be rejected" })
		}
		void this.sendGrantDecisionEmail(updated.enpUserId, {
			approved: false,
			tokens: updated.requestedTokens,
		})
		const [enp] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, updated.enpUserId))
			.limit(1)
		return shapeGrant(updated, enp?.name ?? "ENP", enp?.email ?? "unknown@example.com")
	}

	async directGrant(
		ctx: QlegalSessionContext | null,
		input: { enpUserId: string; tokens: number }
	): Promise<SubOrgTokenGrantResult> {
		const actorId = this.requireUser(ctx)
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const [member] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(and(eq(enpProfiles.userId, input.enpUserId), eq(enpProfiles.subOrgId, subOrgId)))
			.limit(1)
		if (!member) {
			throw new ORPCError("FORBIDDEN", {
				message: "That user is not an ENP in your sub-organization",
			})
		}
		const tokens = Math.floor(input.tokens)
		const now = new Date()
		const [created] = await db
			.insert(enpTokenGrantRequests)
			.values({
				subOrgId,
				enpUserId: input.enpUserId,
				requestedTokens: tokens,
				status: "approved",
				decidedByUserId: actorId,
				decidedAt: now,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		const result = await this.transferToEnp({
			subOrgId,
			enpUserId: input.enpUserId,
			tokens,
			actorUserId: actorId,
			grantRequestId: created?.id ?? null,
		})
		void this.sendGrantDecisionEmail(input.enpUserId, { approved: true, tokens })
		return result
	}

	async createEnpGrantRequest(
		ctx: QlegalSessionContext | null,
		input: { requestedTokens: number }
	): Promise<EnpTokenGrantRequest> {
		const userId = this.requireUser(ctx)
		if (!(await isFirmEnpManagedBySubOrgAdmin(userId))) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENPs in a firm sub-organization can request tokens from an admin",
			})
		}
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", { message: "ENP profile not found" })
		}
		const requestedTokens = Math.floor(input.requestedTokens)
		try {
			const [row] = await db
				.insert(enpTokenGrantRequests)
				.values({
					subOrgId: enp.subOrgId,
					enpUserId: userId,
					requestedTokens,
					status: "pending",
				})
				.returning()
			if (!row)
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create request" })
			const [self] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, userId))
				.limit(1)
			return shapeGrant(row, self?.name ?? "ENP", self?.email ?? "unknown@example.com")
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("enp_token_grant_requests_open_uidx") || msg.includes("unique")) {
				throw new ORPCError("BAD_REQUEST", {
					message: "You already have a pending token request",
				})
			}
			throw e
		}
	}

	async listMyEnpGrantRequests(
		ctx: QlegalSessionContext | null
	): Promise<ListEnpTokenGrantRequestsResult> {
		const userId = this.requireUser(ctx)
		const [self] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const rows = await db
			.select()
			.from(enpTokenGrantRequests)
			.where(eq(enpTokenGrantRequests.enpUserId, userId))
			.orderBy(desc(enpTokenGrantRequests.createdAt))
			.limit(50)
		return {
			items: rows.map(row =>
				shapeGrant(row, self?.name ?? "ENP", self?.email ?? "unknown@example.com")
			),
		}
	}

	private async transferToEnp(input: {
		subOrgId: string
		enpUserId: string
		tokens: number
		actorUserId: string
		grantRequestId: string | null
	}): Promise<SubOrgTokenGrantResult> {
		const tokens = Math.floor(input.tokens)
		if (tokens <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Token amount must be a positive integer" })
		}
		const result = await db.transaction(async tx => {
			const now = new Date()
			const pool = await atomicDebitSubOrgTokenWallet(tx, {
				subOrgId: input.subOrgId,
				tokens,
				now,
			})
			if (!pool) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Not enough tokens in the sub-organization inventory",
				})
			}
			await this.ensureEnpWalletTx(tx, input.enpUserId)
			const applied = await atomicCreditTokenWalletAgainstDebt(tx, {
				userId: input.enpUserId,
				creditTokens: tokens,
				now,
			})
			await tx.insert(subOrgTokenLedger).values({
				subOrgId: input.subOrgId,
				amountTokens: -tokens,
				balanceAfterTokens: pool.availableTokens,
				entryType: "enp_grant",
				grantRequestId: input.grantRequestId,
				actorUserId: input.actorUserId,
				enpUserId: input.enpUserId,
				createdAt: now,
			})
			await tx.insert(clientTokenLedger).values({
				userId: input.enpUserId,
				amountTokens: tokens,
				balanceAfterTokens: applied.availableTokens,
				entryType: "sub_org_grant" satisfies ClientTokenLedgerEntryType,
				metadata: {
					subOrgId: input.subOrgId,
					grantRequestId: input.grantRequestId,
					actorUserId: input.actorUserId,
					debtRepaid: applied.debtRepaid,
				},
				createdAt: now,
			})
			return {
				ok: true as const,
				availableTokens: pool.availableTokens,
				enpAvailableTokens: applied.availableTokens,
			}
		})
		this.events.emitToUser(input.enpUserId, "tokens:balance-updated", {
			availableTokens: result.enpAvailableTokens,
		})
		return result
	}

	private async ensureEnpWalletTx(tx: DbTx, userId: string): Promise<void> {
		const inserted = await tx
			.insert(clientTokenWallets)
			.values({
				userId,
				availableTokens: TOKEN_SIGNUP_BONUS,
				tokenDebt: 0,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing()
			.returning({ userId: clientTokenWallets.userId })
		if (inserted.length === 0) return
		await tx.insert(clientTokenLedger).values({
			userId,
			amountTokens: TOKEN_SIGNUP_BONUS,
			balanceAfterTokens: TOKEN_SIGNUP_BONUS,
			entryType: "signup_bonus",
			metadata: { reason: "new_user_welcome", tokens: TOKEN_SIGNUP_BONUS },
		})
	}

	private async loadAllocation(id: string): Promise<SubOrgTokenAllocationRequest> {
		const [row] = await db
			.select({
				request: subOrgTokenAllocationRequests,
				orgName: subOrgs.name,
				requestedByName: users.name,
				requestedByEmail: users.email,
			})
			.from(subOrgTokenAllocationRequests)
			.innerJoin(subOrgs, eq(subOrgTokenAllocationRequests.subOrgId, subOrgs.id))
			.innerJoin(users, eq(subOrgTokenAllocationRequests.requestedByUserId, users.id))
			.where(eq(subOrgTokenAllocationRequests.id, id))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Allocation request not found" })
		return shapeAllocation(row.request, row.orgName, row.requestedByName, row.requestedByEmail)
	}

	private async trySyncAndCredit(
		intent: PaymentIntentRow,
		opts?: { force?: boolean; transactionIdHint?: string | null }
	): Promise<PaymentIntentRow | null> {
		if (!this.tlpe.isConfigured()) return null
		const hint = opts?.transactionIdHint?.trim() || null
		const remote = await trySyncPaymentIntentFromTlpe({
			intentId: intent.id,
			externalId: intent.externalId,
			metadata: intent.metadata,
			transactionIdHint: hint,
			log: this.log,
			logLabel: "TLPE sub-org token allocation sync failed",
			force: opts?.force ?? false,
		})
		if (!remote) return null
		if (!remote.paid) {
			const [failed] = await db
				.update(paymentIntents)
				.set({ status: "failed", updatedAt: new Date() })
				.where(
					and(
						eq(paymentIntents.id, intent.id),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)
				.returning()
			return failed ?? { ...intent, status: "failed" as const }
		}
		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId: remote.transactionId,
				merchantReferenceId: remote.merchantReferenceId,
				amountPhp: remote.amountPhp,
			},
			actorUserId: intent.userId,
			source: "sub-org-tokens.trySyncAndCredit",
		})
		if (!owned) return null
		const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
		const [updated] = await db
			.update(paymentIntents)
			.set({
				...capture,
				...(remote.transactionId && (!intent.externalId || intent.externalId === intent.id)
					? { externalId: remote.transactionId }
					: {}),
			})
			.where(
				and(
					eq(paymentIntents.id, intent.id),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.returning()
		const finalRow = updated ?? { ...intent, status: "succeeded" as const }
		if (finalRow.status === "succeeded") {
			await this.creditFromSucceededAllocation(finalRow)
		}
		return finalRow
	}

	private async sendQuoteEmail(row: SubOrgTokenAllocationRequest): Promise<void> {
		const payUrl = `${publicAppUrl()}/admin/tokens`
		await this.email.sendTransactional(row.requestedByEmail, "sub_org_token_allocation_quoted", {
			name: row.requestedByName,
			orgName: row.subOrgName,
			requestedTokens: String(row.requestedTokens),
			amountPhp: String(row.quotedAmountPhp ?? 0),
			payUrl,
		})
	}

	private async sendGrantDecisionEmail(
		enpUserId: string,
		input: { approved: boolean; tokens: number }
	): Promise<void> {
		const [enp] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, enpUserId))
			.limit(1)
		if (!enp?.email) return
		const template = input.approved ? "enp_token_grant_approved" : "enp_token_grant_rejected"
		try {
			await this.email.sendTransactional(enp.email, template, {
				name: enp.name,
				tokens: String(input.tokens),
			})
		} catch (err) {
			this.log.warn(
				`Failed to send grant email to ${enp.email}: ${err instanceof Error ? err.message : String(err)}`
			)
		}
	}
}
