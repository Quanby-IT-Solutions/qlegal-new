import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, inArray } from "drizzle-orm"

import type {
	CreditSubOrgTokensResult,
	EnpTokenGrantRequest,
	ListEnpTokenGrantRequestsResult,
	ListSubOrgTokenAllocationsResult,
	ListSubOrgTokenMembersResult,
	SubOrgTokenAllocationRequest,
	SubOrgTokenGrantResult,
	SubOrgTokenPool,
} from "@repo/contracts"
import {
	enpProfiles,
	enpTokenGrantRequests,
	paymentIntents,
	platformTokenLedger,
	subOrgs,
	subOrgTokenAllocationRequests,
	subOrgTokenLedger,
	subOrgTokenWallets,
	users,
	clientTokenLedger,
	clientTokenWallets,
	type ClientTokenLedgerEntryType,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl, quanbyTokenBankTransferInstructions } from "@/config/env.config"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { atomicCreditTokenWalletAgainstDebt } from "@/modules/v1/payments/lib/atomic-balance"
import { TOKEN_PHP_PER_TOKEN, TOKEN_SIGNUP_BONUS } from "@/modules/v1/tokens/lib/token-purchase"

import { EventsService } from "../events/events.service"
import { atomicDebitPlatformTokenWallet } from "../warehouse-tokens/lib/token-supply-wallets"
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

	async approveAllocation(
		input: { requestId: string },
		actorUserId: string
	): Promise<SubOrgTokenAllocationRequest> {
		const now = new Date()
		const result = await db.transaction(async tx => {
			const [updated] = await tx
				.update(subOrgTokenAllocationRequests)
				.set({
					quotedByUserId: actorUserId,
					quotedAt: now,
					status: "approved",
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
					message: "Only a pending request can be approved",
				})
			}
			const tokensToCredit = updated.requestedTokens
			const platform = await atomicDebitPlatformTokenWallet(tx, {
				tokens: tokensToCredit,
				now,
			})
			if (!platform) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"NotarioPH does not have enough warehouse-supplied tokens to fulfill this request. Request more tokens from the warehouse first.",
				})
			}
			const credited = await atomicCreditSubOrgTokenWallet(tx, {
				subOrgId: updated.subOrgId,
				tokens: tokensToCredit,
				now,
			})
			await tx.insert(subOrgTokenLedger).values({
				subOrgId: updated.subOrgId,
				amountTokens: tokensToCredit,
				balanceAfterTokens: credited.availableTokens,
				entryType: "allocation_purchase",
				allocationRequestId: updated.id,
				actorUserId,
				metadata: { tokensToCredit, source: "warehouse_grant" },
				createdAt: now,
			})
			await tx.insert(platformTokenLedger).values({
				amountTokens: -tokensToCredit,
				balanceAfterTokens: platform.availableTokens,
				entryType: "sub_org_allocation",
				allocationRequestId: updated.id,
				actorUserId,
				metadata: { subOrgId: updated.subOrgId, tokensToCredit },
				createdAt: now,
			})
			return updated
		})
		const shaped = await this.loadAllocation(result.id)
		void this.sendApprovedEmail(shaped).catch(err => {
			this.log.warn(
				`Failed to email allocation approval ${result.id}: ${err instanceof Error ? err.message : String(err)}`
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
					inArray(subOrgTokenAllocationRequests.status, ["pending"])
				)
			)
			.returning()
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only a pending request can be rejected",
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
					eq(subOrgTokenAllocationRequests.status, "pending")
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
		const bank = quanbyTokenBankTransferInstructions()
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
			bankTransfer: {
				bankName: bank.bankName,
				accountName: bank.accountName,
				accountNumber: bank.accountNumber,
				notes: bank.notes,
				phpPerToken: TOKEN_PHP_PER_TOKEN,
			},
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
		_ctx: QlegalSessionContext | null,
		_input: { requestedTokens: number }
	): Promise<SubOrgTokenAllocationRequest> {
		throw new ORPCError("BAD_REQUEST", {
			message:
				"Sub-organization token restock no longer uses in-app requests. Transfer payment to Quanby's bank account, then wait for a superadmin to credit your inventory.",
		})
	}

	/**
	 * Superadmin credits a firm/sub-org inventory after confirming an offline bank transfer.
	 * Debits the NotarioPH pool; does not create an allocation request row.
	 */
	async creditSubOrgTokens(
		input: { subOrgId: string; tokens: number },
		actorUserId: string
	): Promise<CreditSubOrgTokensResult> {
		const tokensToCredit = Math.floor(input.tokens)
		if (tokensToCredit <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Tokens must be a positive integer" })
		}
		const subOrgId = input.subOrgId.trim()
		if (!subOrgId) {
			throw new ORPCError("BAD_REQUEST", { message: "Sub-organization is required" })
		}

		const [org] = await db
			.select({ id: subOrgs.id, name: subOrgs.name, ownerId: subOrgs.ownerId })
			.from(subOrgs)
			.where(eq(subOrgs.id, subOrgId))
			.limit(1)
		if (!org) {
			throw new ORPCError("NOT_FOUND", { message: "Sub-organization not found" })
		}

		const now = new Date()
		const credited = await db.transaction(async tx => {
			const platform = await atomicDebitPlatformTokenWallet(tx, {
				tokens: tokensToCredit,
				now,
			})
			if (!platform) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"NotarioPH does not have enough warehouse-supplied tokens to fulfill this credit. Request more tokens from the warehouse first.",
				})
			}
			const wallet = await atomicCreditSubOrgTokenWallet(tx, {
				subOrgId,
				tokens: tokensToCredit,
				now,
			})
			await tx.insert(subOrgTokenLedger).values({
				subOrgId,
				amountTokens: tokensToCredit,
				balanceAfterTokens: wallet.availableTokens,
				entryType: "allocation_purchase",
				actorUserId,
				metadata: {
					tokensToCredit,
					source: "manual_bank_transfer",
					expectedAmountPhp: tokensToCredit * TOKEN_PHP_PER_TOKEN,
				},
				createdAt: now,
			})
			await tx.insert(platformTokenLedger).values({
				amountTokens: -tokensToCredit,
				balanceAfterTokens: platform.availableTokens,
				entryType: "sub_org_allocation",
				actorUserId,
				metadata: {
					subOrgId,
					tokensToCredit,
					source: "manual_bank_transfer",
				},
				createdAt: now,
			})
			return wallet
		})

		void this.sendCreditedEmail({
			subOrgId,
			subOrgName: org.name,
			ownerId: org.ownerId,
			tokensCredited: tokensToCredit,
		}).catch(err => {
			this.log.warn(
				`Failed to email firm token credit for ${subOrgId}: ${err instanceof Error ? err.message : String(err)}`
			)
		})

		return {
			ok: true,
			subOrgId,
			subOrgName: org.name,
			tokensCredited: tokensToCredit,
			availableTokens: credited.availableTokens,
			expectedAmountPhp: tokensToCredit * TOKEN_PHP_PER_TOKEN,
		}
	}

	/**
	 * @deprecated In-app TLPE payment for firm allocation is disabled. Superadmin credits manually.
	 */
	async creditFromSucceededAllocation(
		intent: PaymentIntentRow
	): Promise<{ credited: boolean; availableTokens: number }> {
		this.log.warn(
			`Ignoring succeeded sub_org_token_allocation payment intent ${intent.id}; firm restock is offline bank transfer only`
		)
		return { credited: false, availableTokens: 0 }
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

	private async sendApprovedEmail(row: SubOrgTokenAllocationRequest): Promise<void> {
		const inventoryUrl = `${publicAppUrl()}/admin/tokens`
		await this.email.sendTransactional(row.requestedByEmail, "sub_org_token_allocation_approved", {
			name: row.requestedByName,
			orgName: row.subOrgName,
			requestedTokens: String(row.requestedTokens),
			inventoryUrl,
		})
	}

	private async sendCreditedEmail(input: {
		subOrgId: string
		subOrgName: string
		ownerId: string
		tokensCredited: number
	}): Promise<void> {
		const [owner] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, input.ownerId))
			.limit(1)
		if (!owner?.email) return
		const inventoryUrl = `${publicAppUrl()}/admin/tokens`
		await this.email.sendTransactional(owner.email, "sub_org_token_allocation_approved", {
			name: owner.name,
			orgName: input.subOrgName,
			requestedTokens: String(input.tokensCredited),
			inventoryUrl,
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
