import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq } from "drizzle-orm"

import type {
	ListPlatformTokenSupplyRequestsResult,
	PlatformInventory,
	PlatformTokenSupplyRequest,
	WarehouseInventory,
	WarehouseSupplyResult,
} from "@repo/contracts"
import {
	PLATFORM_TOKEN_WALLET_ID,
	WAREHOUSE_TOKEN_WALLET_ID,
	platformTokenLedger,
	platformTokenSupplyRequests,
	platformTokenWallets,
	users,
	warehouseTokenLedger,
	warehouseTokenWallets,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import {
	atomicCreditPlatformTokenWallet,
	atomicCreditWarehouseTokenWallet,
	atomicDebitWarehouseTokenWallet,
	ensurePlatformTokenWalletTx,
	ensureWarehouseTokenWalletTx,
} from "./lib/token-supply-wallets"

type SupplyRow = typeof platformTokenSupplyRequests.$inferSelect

function shapeSupply(
	row: SupplyRow,
	requestedByName: string,
	requestedByEmail: string
): PlatformTokenSupplyRequest {
	return {
		id: row.id,
		requestedByUserId: row.requestedByUserId,
		requestedByName,
		requestedByEmail,
		requestedTokens: row.requestedTokens,
		status: row.status,
		rejectedReason: row.rejectedReason,
		createdAt: row.createdAt.toISOString(),
		decidedAt: row.decidedAt?.toISOString() ?? null,
		updatedAt: row.updatedAt.toISOString(),
	}
}

@Injectable()
export class WarehouseTokensService {
	private async loadSupply(requestId: string): Promise<PlatformTokenSupplyRequest> {
		const [row] = await db
			.select({
				request: platformTokenSupplyRequests,
				requestedByName: users.name,
				requestedByEmail: users.email,
			})
			.from(platformTokenSupplyRequests)
			.innerJoin(users, eq(platformTokenSupplyRequests.requestedByUserId, users.id))
			.where(eq(platformTokenSupplyRequests.id, requestId))
			.limit(1)
		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: "Supply request not found" })
		}
		return shapeSupply(row.request, row.requestedByName, row.requestedByEmail)
	}

	async getWarehouseInventory(): Promise<WarehouseInventory> {
		const now = new Date()
		await db.transaction(async tx => {
			await ensureWarehouseTokenWalletTx(tx, now)
			await ensurePlatformTokenWalletTx(tx, now)
		})
		const [[warehouse], [platform], ledger] = await Promise.all([
			db
				.select({
					availableTokens: warehouseTokenWallets.availableTokens,
					updatedAt: warehouseTokenWallets.updatedAt,
				})
				.from(warehouseTokenWallets)
				.where(eq(warehouseTokenWallets.id, WAREHOUSE_TOKEN_WALLET_ID))
				.limit(1),
			db
				.select({ availableTokens: platformTokenWallets.availableTokens })
				.from(platformTokenWallets)
				.where(eq(platformTokenWallets.id, PLATFORM_TOKEN_WALLET_ID))
				.limit(1),
			db
				.select()
				.from(warehouseTokenLedger)
				.orderBy(desc(warehouseTokenLedger.createdAt))
				.limit(20),
		])
		return {
			availableTokens: warehouse?.availableTokens ?? 0,
			notarioPhAvailableTokens: platform?.availableTokens ?? 0,
			recentLedger: ledger.map(row => ({
				id: row.id,
				amountTokens: row.amountTokens,
				balanceAfterTokens: row.balanceAfterTokens,
				entryType: row.entryType,
				supplyRequestId: row.supplyRequestId,
				createdAt: row.createdAt.toISOString(),
			})),
			updatedAt: (warehouse?.updatedAt ?? now).toISOString(),
		}
	}

	async stockWarehouse(actorUserId: string, tokens: number): Promise<WarehouseInventory> {
		const amount = Math.floor(tokens)
		if (amount <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Token amount must be positive" })
		}
		const now = new Date()
		await db.transaction(async tx => {
			const credited = await atomicCreditWarehouseTokenWallet(tx, { tokens: amount, now })
			await tx.insert(warehouseTokenLedger).values({
				amountTokens: amount,
				balanceAfterTokens: credited.availableTokens,
				entryType: "mint",
				actorUserId,
				metadata: { source: "warehouse_stock" },
				createdAt: now,
			})
		})
		return this.getWarehouseInventory()
	}

	private async transferToNotarioPh(input: {
		tokens: number
		actorUserId: string
		supplyRequestId?: string | null
	}): Promise<{ warehouseAvailableTokens: number; notarioPhAvailableTokens: number }> {
		const amount = Math.floor(input.tokens)
		if (amount <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Token amount must be positive" })
		}
		const now = new Date()
		return db.transaction(async tx => {
			const warehouse = await atomicDebitWarehouseTokenWallet(tx, { tokens: amount, now })
			if (!warehouse) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Warehouse inventory does not have enough tokens",
				})
			}
			const platform = await atomicCreditPlatformTokenWallet(tx, { tokens: amount, now })
			await tx.insert(warehouseTokenLedger).values({
				amountTokens: -amount,
				balanceAfterTokens: warehouse.availableTokens,
				entryType: "supply",
				supplyRequestId: input.supplyRequestId ?? null,
				actorUserId: input.actorUserId,
				metadata: { destination: "notarioph" },
				createdAt: now,
			})
			await tx.insert(platformTokenLedger).values({
				amountTokens: amount,
				balanceAfterTokens: platform.availableTokens,
				entryType: "warehouse_supply",
				supplyRequestId: input.supplyRequestId ?? null,
				actorUserId: input.actorUserId,
				metadata: { source: "warehouse" },
				createdAt: now,
			})
			return {
				warehouseAvailableTokens: warehouse.availableTokens,
				notarioPhAvailableTokens: platform.availableTokens,
			}
		})
	}

	async directSupply(actorUserId: string, tokens: number): Promise<WarehouseSupplyResult> {
		const balances = await this.transferToNotarioPh({ tokens, actorUserId })
		return { ...balances, request: null }
	}

	async listSupplyRequests(input: {
		status?: PlatformTokenSupplyRequest["status"]
		limit?: number
		offset?: number
	}): Promise<ListPlatformTokenSupplyRequestsResult> {
		const limit = input.limit ?? 50
		const offset = input.offset ?? 0
		const where = input.status ? eq(platformTokenSupplyRequests.status, input.status) : undefined
		const [rows, [totalRow]] = await Promise.all([
			db
				.select({
					request: platformTokenSupplyRequests,
					requestedByName: users.name,
					requestedByEmail: users.email,
				})
				.from(platformTokenSupplyRequests)
				.innerJoin(users, eq(platformTokenSupplyRequests.requestedByUserId, users.id))
				.where(where)
				.orderBy(desc(platformTokenSupplyRequests.createdAt))
				.limit(limit)
				.offset(offset),
			db.select({ n: count() }).from(platformTokenSupplyRequests).where(where),
		])
		return {
			items: rows.map(row =>
				shapeSupply(row.request, row.requestedByName, row.requestedByEmail)
			),
			total: totalRow?.n ?? 0,
		}
	}

	async approveSupply(
		actorUserId: string,
		requestId: string
	): Promise<WarehouseSupplyResult> {
		const now = new Date()
		const [updated] = await db
			.update(platformTokenSupplyRequests)
			.set({
				status: "approved",
				decidedByUserId: actorUserId,
				decidedAt: now,
				updatedAt: now,
			})
			.where(
				and(
					eq(platformTokenSupplyRequests.id, requestId),
					eq(platformTokenSupplyRequests.status, "pending")
				)
			)
			.returning()
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", { message: "Only a pending request can be approved" })
		}
		try {
			const balances = await this.transferToNotarioPh({
				tokens: updated.requestedTokens,
				actorUserId,
				supplyRequestId: updated.id,
			})
			return { ...balances, request: await this.loadSupply(updated.id) }
		} catch (error) {
			await db
				.update(platformTokenSupplyRequests)
				.set({
					status: "pending",
					decidedByUserId: null,
					decidedAt: null,
					updatedAt: new Date(),
				})
				.where(eq(platformTokenSupplyRequests.id, updated.id))
			throw error
		}
	}

	async rejectSupply(
		actorUserId: string,
		requestId: string,
		reason?: string
	): Promise<PlatformTokenSupplyRequest> {
		const now = new Date()
		const [updated] = await db
			.update(platformTokenSupplyRequests)
			.set({
				status: "rejected",
				decidedByUserId: actorUserId,
				decidedAt: now,
				rejectedReason: reason?.trim() || null,
				updatedAt: now,
			})
			.where(
				and(
					eq(platformTokenSupplyRequests.id, requestId),
					eq(platformTokenSupplyRequests.status, "pending")
				)
			)
			.returning()
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", { message: "Only a pending request can be rejected" })
		}
		return this.loadSupply(updated.id)
	}

	async getPlatformInventory(): Promise<PlatformInventory> {
		const now = new Date()
		await db.transaction(async tx => {
			await ensureWarehouseTokenWalletTx(tx, now)
			await ensurePlatformTokenWalletTx(tx, now)
		})
		const [[platform], [warehouse], [open], ledger] = await Promise.all([
			db
				.select({
					availableTokens: platformTokenWallets.availableTokens,
					updatedAt: platformTokenWallets.updatedAt,
				})
				.from(platformTokenWallets)
				.where(eq(platformTokenWallets.id, PLATFORM_TOKEN_WALLET_ID))
				.limit(1),
			db
				.select({ availableTokens: warehouseTokenWallets.availableTokens })
				.from(warehouseTokenWallets)
				.where(eq(warehouseTokenWallets.id, WAREHOUSE_TOKEN_WALLET_ID))
				.limit(1),
			db
				.select()
				.from(platformTokenSupplyRequests)
				.where(eq(platformTokenSupplyRequests.status, "pending"))
				.orderBy(desc(platformTokenSupplyRequests.createdAt))
				.limit(1),
			db
				.select()
				.from(platformTokenLedger)
				.orderBy(desc(platformTokenLedger.createdAt))
				.limit(20),
		])
		return {
			availableTokens: platform?.availableTokens ?? 0,
			warehouseAvailableTokens: warehouse?.availableTokens ?? 0,
			openRequest: open
				? {
						id: open.id,
						requestedTokens: open.requestedTokens,
						status: open.status,
						createdAt: open.createdAt.toISOString(),
					}
				: null,
			recentLedger: ledger.map(row => ({
				id: row.id,
				amountTokens: row.amountTokens,
				balanceAfterTokens: row.balanceAfterTokens,
				entryType: row.entryType,
				supplyRequestId: row.supplyRequestId,
				allocationRequestId: row.allocationRequestId,
				createdAt: row.createdAt.toISOString(),
			})),
			updatedAt: (platform?.updatedAt ?? now).toISOString(),
		}
	}

	async createSupplyRequest(
		ctx: QlegalSessionContext | null,
		requestedTokens: number
	): Promise<PlatformTokenSupplyRequest> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}
		const amount = Math.floor(requestedTokens)
		if (amount <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Token amount must be positive" })
		}
		const now = new Date()
		const [created] = await db
			.insert(platformTokenSupplyRequests)
			.values({
				requestedByUserId: ctx.userId,
				requestedTokens: amount,
				status: "pending",
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!created) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create supply request" })
		}
		return this.loadSupply(created.id)
	}

	async listMySupplyRequests(): Promise<ListPlatformTokenSupplyRequestsResult> {
		return this.listSupplyRequests({ limit: 100, offset: 0 })
	}
}
