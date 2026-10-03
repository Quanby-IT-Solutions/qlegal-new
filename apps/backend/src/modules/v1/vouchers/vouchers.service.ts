import { Injectable, Logger } from "@nestjs/common"
import { randomInt, randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, ilike, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm"

import {
	QREDIT_VOUCHER_CODE_ALPHABET,
	QREDIT_VOUCHER_CODE_LENGTH,
	type GenerateQreditVouchersInput,
	type GenerateQreditVouchersResult,
	type ListQreditVouchersInput,
	type ListQreditVouchersResult,
	type QreditVoucher,
	type RedeemQreditVoucherResult,
} from "@repo/contracts"
import {
	clientTokenLedger,
	clientTokenWallets,
	qreditVouchers,
	users,
	type ClientTokenLedgerEntryType,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { ensureClientPersonalSubOrgId } from "@/common/session/resolve-user-workspace"
import { EventsService } from "@/modules/v1/events/events.service"
import { atomicCreditTokenWalletAgainstDebt } from "@/modules/v1/payments/lib/atomic-balance"

type VoucherRow = typeof qreditVouchers.$inferSelect
type RedeemerInfo = { userId: string; name: string | null; email: string | null }

const MAX_GENERATE_ATTEMPTS = 5

export function generateVoucherCode(): string {
	let code = ""
	for (let i = 0; i < QREDIT_VOUCHER_CODE_LENGTH; i++) {
		code += QREDIT_VOUCHER_CODE_ALPHABET[randomInt(QREDIT_VOUCHER_CODE_ALPHABET.length)]
	}
	return code
}

function shapeVoucher(row: VoucherRow, redeemer: RedeemerInfo | null): QreditVoucher {
	return {
		id: row.id,
		code: row.code,
		qredits: row.qredits,
		batchId: row.batchId,
		label: row.label,
		status: row.revokedAt ? "revoked" : row.redeemedAt ? "redeemed" : "active",
		createdAt: row.createdAt.toISOString(),
		redeemedAt: row.redeemedAt?.toISOString() ?? null,
		redeemedBy: row.redeemedByUserId
			? (redeemer ?? { userId: row.redeemedByUserId, name: null, email: null })
			: null,
		revokedAt: row.revokedAt?.toISOString() ?? null,
	}
}

@Injectable()
export class VouchersService {
	private readonly log = new Logger(VouchersService.name)

	constructor(
		private readonly events: EventsService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	async generate(
		input: GenerateQreditVouchersInput,
		actorUserId: string
	): Promise<GenerateQreditVouchersResult> {
		const batchId = randomUUID()
		const label = input.label?.trim() || null
		const created: VoucherRow[] = []

		for (
			let attempt = 0;
			attempt < MAX_GENERATE_ATTEMPTS && created.length < input.count;
			attempt++
		) {
			const remaining = input.count - created.length
			const codes = new Set<string>()
			while (codes.size < remaining) codes.add(generateVoucherCode())

			const rows = await db
				.insert(qreditVouchers)
				.values(
					[...codes].map(code => ({
						code,
						qredits: input.qredits,
						batchId,
						label,
						createdByUserId: actorUserId,
					}))
				)
				.onConflictDoNothing({ target: qreditVouchers.code })
				.returning()
			created.push(...rows)
		}

		if (created.length < input.count) {
			this.log.error(
				`Voucher batch ${batchId} only produced ${created.length}/${input.count} unique codes`
			)
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: `Only ${created.length} of ${input.count} codes could be generated. Please try again.`,
			})
		}

		this.log.log(
			`Voucher batch ${batchId}: ${created.length} codes × ${input.qredits} Qredits by ${actorUserId}`
		)
		return { batchId, vouchers: created.map(row => shapeVoucher(row, null)) }
	}

	async list(input: ListQreditVouchersInput): Promise<ListQreditVouchersResult> {
		const filters: SQL[] = []
		if (input.status === "active") {
			filters.push(isNull(qreditVouchers.redeemedAt), isNull(qreditVouchers.revokedAt))
		} else if (input.status === "redeemed") {
			filters.push(isNotNull(qreditVouchers.redeemedAt))
		} else if (input.status === "revoked") {
			filters.push(isNotNull(qreditVouchers.revokedAt))
		}
		const search = input.search?.trim()
		if (search) {
			const pattern = `%${search.replace(/[%_\\]/g, m => `\\${m}`)}%`
			const redeemerMatch = db
				.select({ id: users.id })
				.from(users)
				.where(or(ilike(users.email, pattern), ilike(users.name, pattern)))
			const searchFilter = or(
				ilike(qreditVouchers.code, pattern),
				ilike(qreditVouchers.label, pattern),
				inArray(qreditVouchers.redeemedByUserId, redeemerMatch)
			)
			if (searchFilter) filters.push(searchFilter)
		}
		const where = filters.length ? and(...filters) : undefined

		const [rows, [totalRow]] = await Promise.all([
			db
				.select()
				.from(qreditVouchers)
				.where(where)
				.orderBy(desc(qreditVouchers.createdAt), qreditVouchers.code)
				.limit(input.limit)
				.offset(input.offset),
			db.select({ total: count() }).from(qreditVouchers).where(where),
		])

		const redeemerIds = [
			...new Set(rows.map(r => r.redeemedByUserId).filter((id): id is string => Boolean(id))),
		]
		const redeemers = redeemerIds.length
			? await db
					.select({ userId: users.id, name: users.name, email: users.email })
					.from(users)
					.where(inArray(users.id, redeemerIds))
			: []
		const redeemerById = new Map(redeemers.map(r => [r.userId, r]))

		return {
			items: rows.map(row =>
				shapeVoucher(
					row,
					row.redeemedByUserId ? (redeemerById.get(row.redeemedByUserId) ?? null) : null
				)
			),
			total: totalRow?.total ?? 0,
		}
	}

	async revoke(id: string): Promise<QreditVoucher> {
		const [row] = await db
			.update(qreditVouchers)
			.set({ revokedAt: new Date() })
			.where(
				and(
					eq(qreditVouchers.id, id),
					isNull(qreditVouchers.redeemedAt),
					isNull(qreditVouchers.revokedAt)
				)
			)
			.returning()
		if (row) return shapeVoucher(row, null)

		const [existing] = await db.select().from(qreditVouchers).where(eq(qreditVouchers.id, id))
		if (!existing) throw new ORPCError("NOT_FOUND", { message: "Voucher not found." })
		throw new ORPCError("BAD_REQUEST", {
			message: existing.redeemedAt
				? "This voucher has already been redeemed."
				: "This voucher is already revoked.",
		})
	}

	async redeem(userId: string, code: string): Promise<RedeemQreditVoucherResult> {
		await this.rateLimit.check(`voucher-redeem:${userId}`, {
			limit: 10,
			windowMs: 15 * 60_000,
			message: "Too many voucher attempts. Please wait a few minutes and try again.",
		})

		const workspaceSubOrgId = await ensureClientPersonalSubOrgId(userId)

		const result = await db.transaction(async tx => {
			const now = new Date()
			const [claimed] = await tx
				.update(qreditVouchers)
				.set({ redeemedByUserId: userId, redeemedAt: now })
				.where(
					and(
						eq(qreditVouchers.code, code),
						isNull(qreditVouchers.redeemedAt),
						isNull(qreditVouchers.revokedAt)
					)
				)
				.returning()
			if (!claimed) return null

			await tx
				.insert(clientTokenWallets)
				.values({
					userId,
					workspaceSubOrgId,
					availableTokens: 0,
					tokenDebt: 0,
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoNothing()

			const applied = await atomicCreditTokenWalletAgainstDebt(tx, {
				userId,
				workspaceSubOrgId,
				creditTokens: claimed.qredits,
				now,
			})

			await tx.insert(clientTokenLedger).values({
				userId,
				workspaceSubOrgId,
				amountTokens: claimed.qredits,
				balanceAfterTokens: applied.availableTokens,
				entryType: "voucher_redeem" satisfies ClientTokenLedgerEntryType,
				metadata: {
					voucherId: claimed.id,
					voucherCode: claimed.code,
					batchId: claimed.batchId,
					debtRepaid: applied.debtRepaid,
					creditedToBalance: applied.creditedToBalance,
				},
				createdAt: now,
			})
			if (applied.debtRepaid > 0) {
				await tx.insert(clientTokenLedger).values({
					userId,
					workspaceSubOrgId,
					amountTokens: 0,
					balanceAfterTokens: applied.availableTokens,
					entryType: "debt_repay" satisfies ClientTokenLedgerEntryType,
					metadata: {
						debtRepaid: applied.debtRepaid,
						fromVoucherId: claimed.id,
						tokenDebtAfter: applied.tokenDebt,
					},
					createdAt: now,
				})
			}

			return {
				code: claimed.code,
				qredits: claimed.qredits,
				availableTokens: applied.availableTokens,
				tokenDebt: applied.tokenDebt,
				debtRepaid: applied.debtRepaid,
			}
		})

		if (!result) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This voucher code is invalid or has already been used.",
			})
		}

		this.events.emitToUser(userId, "tokens:balance-updated", {
			availableTokens: result.availableTokens,
			tokenDebt: result.tokenDebt,
			reason: "voucher_redeem",
		})
		this.log.log(`Voucher ${result.code} redeemed by ${userId} for ${result.qredits} Qredits`)
		return result
	}
}
