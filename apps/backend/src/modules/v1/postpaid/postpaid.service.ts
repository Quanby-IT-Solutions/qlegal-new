import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, ne, sql } from "drizzle-orm"

import {
	appointments,
	clientTokenLedger,
	clientTokenWallets,
	paymentIntents,
	postpaidStatements,
	users,
	type ClientTokenLedgerEntryType,
	type PostpaidStatementStatus,
} from "@repo/db/schema"

import { BillerooService } from "@/services/billeroo/billeroo.service"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env, publicAppUrl } from "@/config/env.config"
import { EventsService } from "@/modules/v1/events/events.service"
import { atomicMoveUnbilledToStatement } from "@/modules/v1/payments/lib/atomic-balance"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { TOKEN_PHP_PER_TOKEN } from "@/modules/v1/tokens/lib/token-purchase"
import {
	billerooRedeemLedgerMetadata,
	TokensService,
	type PostpaidSettler,
} from "@/modules/v1/tokens/tokens.service"

import {
	postpaidDueAt,
	postpaidPeriodContaining,
	postpaidPeriodLabel,
	previousPostpaidPeriod,
} from "./lib/postpaid-period"
import { loadPostpaidWalletStatus } from "./lib/postpaid-status"
import { postpaidChargeLabel, summarizePostpaidUsage } from "./lib/postpaid-usage"

type StatementRow = typeof postpaidStatements.$inferSelect

/** Statements the ENP still owes money on (or paid but not yet redeemed on Billeroo). */
const OPEN_STATUSES: PostpaidStatementStatus[] = ["pending_issue", "issued", "overdue", "paid"]

export type PostpaidStatementView = {
	id: string
	userId: string
	workspaceSubOrgId: string
	periodStart: string
	periodEnd: string
	periodLabel: string
	usageTokens: number
	amountPhp: number
	status: PostpaidStatementStatus
	billerooInvoiceReference: string | null
	issuedAt: string | null
	dueAt: string | null
	paidAt: string | null
	settledAt: string | null
	createdAt: string
}

export type PostpaidUsageItem = {
	id: string
	createdAt: string
	entryType: string
	chargeLabel: string
	totalTokens: number
	postpaidTokens: number
	coveredByBalanceTokens: number
	postpaidPhp: number
	appointmentId: string | null
	appointmentTitle: string | null
	appointmentScheduledAt: string | null
	clientName: string | null
}

export type PostpaidUsageSubtotal = {
	entryType: string
	chargeLabel: string
	count: number
	postpaidTokens: number
	postpaidPhp: number
}

function iso(d: Date | null | undefined): string | null {
	return d ? d.toISOString() : null
}

function toStatementView(row: StatementRow): PostpaidStatementView {
	return {
		id: row.id,
		userId: row.userId,
		workspaceSubOrgId: row.workspaceSubOrgId,
		periodStart: row.periodStart.toISOString(),
		periodEnd: row.periodEnd.toISOString(),
		periodLabel: postpaidPeriodLabel(row.periodStart),
		usageTokens: row.usageTokens,
		amountPhp: row.amountPhp,
		status: row.status,
		billerooInvoiceReference: row.billerooInvoiceReference,
		issuedAt: iso(row.issuedAt),
		dueAt: iso(row.dueAt),
		paidAt: iso(row.paidAt),
		settledAt: iso(row.settledAt),
		createdAt: row.createdAt.toISOString(),
	}
}

function formatDueDate(d: Date | null): string {
	if (!d) return ""
	return d.toLocaleDateString("en-PH", {
		month: "long",
		day: "numeric",
		year: "numeric",
		timeZone: "Asia/Manila",
	})
}

function csvCell(value: string | number | null): string {
	const s = value === null ? "" : String(value)
	return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

function errorMessage(e: unknown): string {
	return e instanceof Error ? e.message : String(e)
}

@Injectable()
export class PostpaidService implements OnModuleInit, PostpaidSettler {
	private readonly log = new Logger(PostpaidService.name)

	constructor(
		private readonly tokens: TokensService,
		private readonly billeroo: BillerooService,
		private readonly events: EventsService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	onModuleInit(): void {
		this.tokens.registerPostpaidSettler(this)
	}

	// ---------------------------------------------------------------------------
	// Monthly statement run
	// ---------------------------------------------------------------------------

	/** Bill last month's unbilled usage, then (re)issue every statement still pending. */
	async runStatementIssueCycle(now = new Date()): Promise<{ created: number; issued: number }> {
		const created = await this.createStatementsForPeriod(now)
		const issued = await this.issuePendingStatements(now)
		return { created, issued }
	}

	/**
	 * One statement per wallet with unbilled postpaid ledger rows before the period end.
	 * Idempotent: the (wallet, periodStart) unique index plus the `postpaidStatementId IS NULL`
	 * filter mean a second run finds nothing left to attach.
	 */
	async createStatementsForPeriod(now = new Date()): Promise<number> {
		const { periodStart, periodEnd } = previousPostpaidPeriod(now)
		const wallets = await db
			.select({
				userId: clientTokenLedger.userId,
				workspaceSubOrgId: clientTokenLedger.workspaceSubOrgId,
			})
			.from(clientTokenLedger)
			.where(
				and(
					gt(clientTokenLedger.postpaidTokens, 0),
					isNull(clientTokenLedger.postpaidStatementId),
					isNotNull(clientTokenLedger.workspaceSubOrgId),
					lt(clientTokenLedger.createdAt, periodEnd)
				)
			)
			.groupBy(clientTokenLedger.userId, clientTokenLedger.workspaceSubOrgId)

		let created = 0
		for (const wallet of wallets) {
			if (!wallet.workspaceSubOrgId) continue
			try {
				const made = await this.createStatementForWallet({
					userId: wallet.userId,
					workspaceSubOrgId: wallet.workspaceSubOrgId,
					periodStart,
					periodEnd,
					now,
				})
				if (made) created += 1
			} catch (e) {
				this.log.error(
					`postpaid statement create failed user=${wallet.userId} ws=${wallet.workspaceSubOrgId}: ${errorMessage(e)}`
				)
			}
		}
		return created
	}

	private async createStatementForWallet(input: {
		userId: string
		workspaceSubOrgId: string
		periodStart: Date
		periodEnd: Date
		now: Date
	}): Promise<boolean> {
		const { userId, workspaceSubOrgId, periodStart, periodEnd, now } = input
		return db.transaction(async tx => {
			const [inserted] = await tx
				.insert(postpaidStatements)
				.values({
					userId,
					workspaceSubOrgId,
					periodStart,
					periodEnd,
					usageTokens: 0,
					amountPhp: 0,
					status: "pending_issue",
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoNothing()
				.returning()

			let statement = inserted
			if (!statement) {
				const [existing] = await tx
					.select()
					.from(postpaidStatements)
					.where(
						and(
							eq(postpaidStatements.userId, userId),
							eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId),
							eq(postpaidStatements.periodStart, periodStart)
						)
					)
					.limit(1)
				// Late rows for an already-invoiced period roll into next month's statement.
				if (!existing || existing.status !== "pending_issue") return false
				statement = existing
			}

			const attached = await tx
				.update(clientTokenLedger)
				.set({ postpaidStatementId: statement.id })
				.where(
					and(
						eq(clientTokenLedger.userId, userId),
						eq(clientTokenLedger.workspaceSubOrgId, workspaceSubOrgId),
						gt(clientTokenLedger.postpaidTokens, 0),
						isNull(clientTokenLedger.postpaidStatementId),
						lt(clientTokenLedger.createdAt, periodEnd)
					)
				)
				.returning({ postpaidTokens: clientTokenLedger.postpaidTokens })

			const tokens = attached.reduce((sum, row) => sum + row.postpaidTokens, 0)
			if (tokens <= 0) {
				if (inserted) await tx.delete(postpaidStatements).where(eq(postpaidStatements.id, inserted.id))
				return false
			}

			await atomicMoveUnbilledToStatement(tx, { userId, workspaceSubOrgId, tokens, now })

			const usageTokens = statement.usageTokens + tokens
			await tx
				.update(postpaidStatements)
				.set({
					usageTokens,
					amountPhp: usageTokens * TOKEN_PHP_PER_TOKEN,
					updatedAt: now,
				})
				.where(eq(postpaidStatements.id, statement.id))
			return Boolean(inserted)
		})
	}

	async issuePendingStatements(now = new Date()): Promise<number> {
		const pending = await db
			.select()
			.from(postpaidStatements)
			.where(eq(postpaidStatements.status, "pending_issue"))
			.orderBy(postpaidStatements.createdAt)
		let issued = 0
		for (const statement of pending) {
			if (await this.issueStatement(statement, now)) issued += 1
		}
		return issued
	}

	/**
	 * Email the ENP a Billeroo purchase-request invoice for the statement. A failed call
	 * leaves the statement in `pending_issue` (with `metadata.lastError`) for the next run.
	 */
	async issueStatement(statement: StatementRow, now = new Date()): Promise<boolean> {
		if (statement.status !== "pending_issue" || statement.usageTokens <= 0) return false
		const amountPhp = statement.usageTokens * TOKEN_PHP_PER_TOKEN
		const dueAt = postpaidDueAt(now, env.POSTPAID_GRACE_DAYS)
		const label = postpaidPeriodLabel(statement.periodStart)

		if (!this.billeroo.isConfigured()) {
			const [row] = await db
				.update(postpaidStatements)
				.set({
					status: "issued",
					amountPhp,
					issuedAt: now,
					dueAt,
					metadata: { ...(statement.metadata ?? {}), collection: "manual" },
					updatedAt: now,
				})
				.where(and(eq(postpaidStatements.id, statement.id), eq(postpaidStatements.status, "pending_issue")))
				.returning()
			if (row) await this.notifyIssued(row)
			return Boolean(row)
		}

		let intentId: string | null = null
		try {
			const company = await this.billeroo.ensureCompanyForQuote(
				statement.userId,
				statement.workspaceSubOrgId
			)
			const [intent] = await db
				.insert(paymentIntents)
				.values({
					userId: statement.userId,
					amount: amountPhp,
					currency: "PHP",
					status: "pending",
					description: `Postpaid Qredit statement · ${label} · ${statement.usageTokens} Qredits`,
					purpose: "postpaid_statement",
					provider: "billeroo",
					metadata: {
						postpaidStatementId: statement.id,
						workspaceSubOrgId: statement.workspaceSubOrgId,
						tokensToCredit: statement.usageTokens,
					},
					createdAt: now,
					updatedAt: now,
				})
				.returning({ id: paymentIntents.id })
			if (!intent) throw new Error("Could not create payment intent")
			intentId = intent.id

			const purchase = await this.billeroo.createPurchaseRequestForTokenIntent({
				company,
				paymentIntentId: intent.id,
				amountPhp,
				tokensToCredit: statement.usageTokens,
			})

			await db
				.update(paymentIntents)
				.set({
					status: "processing",
					billerooInvoiceReference: purchase.invoiceReference,
					metadata: {
						postpaidStatementId: statement.id,
						workspaceSubOrgId: statement.workspaceSubOrgId,
						tokensToCredit: statement.usageTokens,
						billerooInvoiceReference: purchase.invoiceReference,
						billerooCompanyCode: purchase.companyCode,
						voucherCount: purchase.voucherCount,
						voucherFee: purchase.voucherFee,
						billerooMerchantReference: purchase.merchantReference,
						billerooPaymentEmail: company.email,
						paymentBrandLabel: "Billeroo email invoice",
					},
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))

			const [row] = await db
				.update(postpaidStatements)
				.set({
					status: "issued",
					amountPhp,
					paymentIntentId: intent.id,
					billerooInvoiceReference: purchase.invoiceReference,
					issuedAt: now,
					dueAt,
					metadata: { ...(statement.metadata ?? {}), lastError: null },
					updatedAt: new Date(),
				})
				.where(and(eq(postpaidStatements.id, statement.id), eq(postpaidStatements.status, "pending_issue")))
				.returning()
			if (row) await this.notifyIssued(row)
			return Boolean(row)
		} catch (e) {
			const message = errorMessage(e)
			this.log.warn(`postpaid statement issue failed id=${statement.id}: ${message}`)
			if (intentId) {
				await db
					.update(paymentIntents)
					.set({ status: "failed", updatedAt: new Date() })
					.where(eq(paymentIntents.id, intentId))
			}
			await db
				.update(postpaidStatements)
				.set({
					metadata: {
						...(statement.metadata ?? {}),
						lastError: message,
						lastAttemptAt: now.toISOString(),
					},
					updatedAt: new Date(),
				})
				.where(eq(postpaidStatements.id, statement.id))
			return false
		}
	}

	// ---------------------------------------------------------------------------
	// Daily reminders and overdue suspension
	// ---------------------------------------------------------------------------

	async runOverdueCycle(now = new Date()): Promise<{ reminded: number; overdue: number }> {
		const reminderCutoff = new Date(
			now.getTime() + env.POSTPAID_REMINDER_DAYS_BEFORE_DUE * 24 * 60 * 60_000
		)
		const dueSoon = await db
			.update(postpaidStatements)
			.set({ reminderSentAt: now, updatedAt: now })
			.where(
				and(
					eq(postpaidStatements.status, "issued"),
					isNull(postpaidStatements.reminderSentAt),
					isNotNull(postpaidStatements.dueAt),
					lte(postpaidStatements.dueAt, reminderCutoff),
					gt(postpaidStatements.dueAt, now)
				)
			)
			.returning()
		for (const row of dueSoon) {
			await this.notify(row, "postpaid_statement_reminder", "postpaid:statement-reminder")
		}

		const overdue = await db
			.update(postpaidStatements)
			.set({ status: "overdue", updatedAt: now })
			.where(
				and(
					eq(postpaidStatements.status, "issued"),
					isNotNull(postpaidStatements.dueAt),
					lte(postpaidStatements.dueAt, now)
				)
			)
			.returning()
		for (const row of overdue) {
			await db
				.update(clientTokenWallets)
				.set({ postpaidSuspendedAt: now, updatedAt: now })
				.where(
					and(
						eq(clientTokenWallets.userId, row.userId),
						eq(clientTokenWallets.workspaceSubOrgId, row.workspaceSubOrgId),
						isNull(clientTokenWallets.postpaidSuspendedAt)
					)
				)
			await this.notify(row, "postpaid_statement_overdue", "postpaid:suspended")
			await this.emitBalanceSafe(row.userId, row.workspaceSubOrgId)
		}
		return { reminded: dueSoon.length, overdue: overdue.length }
	}

	// ---------------------------------------------------------------------------
	// Settlement
	// ---------------------------------------------------------------------------

	/**
	 * Billeroo generate webhook for a postpaid invoice: mark it paid (never credits the
	 * spendable balance), lift the suspension, then try to redeem the vouchers.
	 */
	async settleStatementFromBillerooGenerate(payload: {
		invoiceReference: string
		invoiceAmount: number
		voucherCount: number
		companyCode: string
	}): Promise<{ matched: boolean; credited: boolean }> {
		const invoiceReference = payload.invoiceReference.trim()
		if (!invoiceReference) return { matched: false, credited: false }

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.billerooInvoiceReference, invoiceReference),
					eq(paymentIntents.purpose, "postpaid_statement")
				)
			)
			.limit(1)
		if (!intent) return { matched: false, credited: false }

		const meta =
			typeof intent.metadata === "object" && intent.metadata
				? (intent.metadata as Record<string, unknown>)
				: {}
		const expectedCompany =
			typeof meta.billerooCompanyCode === "string" ? meta.billerooCompanyCode.trim() : ""
		if (expectedCompany && expectedCompany !== payload.companyCode.trim()) {
			this.log.warn(
				`Postpaid generate webhook company mismatch invoice=${invoiceReference} expected=${expectedCompany} got=${payload.companyCode}`
			)
			return { matched: true, credited: false }
		}

		if (intent.status !== "succeeded") {
			await db
				.update(paymentIntents)
				.set({
					...buildPaymentCaptureUpdate({ provider: intent.provider }),
					metadata: {
						...meta,
						billerooGenerateReceived: true,
						billerooGenerateCompanyCode: payload.companyCode,
						billerooGenerateVoucherCount: payload.voucherCount,
						billerooGenerateInvoiceAmount: payload.invoiceAmount,
					},
				})
				.where(eq(paymentIntents.id, intent.id))
		}

		const [statement] = await db
			.select()
			.from(postpaidStatements)
			.where(eq(postpaidStatements.paymentIntentId, intent.id))
			.limit(1)
		if (!statement) {
			this.log.warn(`Postpaid generate webhook: no statement for intent ${intent.id}`)
			return { matched: true, credited: false }
		}

		const paid = await this.markStatementPaid(statement, new Date())
		const settled = await this.trySettleStatement(paid ?? statement)
		return { matched: true, credited: settled }
	}

	/** Called from the Billeroo wallet sync before vouchers are counted as spendable. */
	async settlePaidStatementsForWallet(userId: string, workspaceSubOrgId: string): Promise<void> {
		const paid = await db
			.select()
			.from(postpaidStatements)
			.where(
				and(
					eq(postpaidStatements.userId, userId),
					eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId),
					eq(postpaidStatements.status, "paid")
				)
			)
		for (const statement of paid) {
			await this.trySettleStatement(statement)
		}
	}

	/** Retry voucher redemption for every paid statement (AltPayNet approval lands later). */
	async runSettlementCycle(): Promise<number> {
		const paid = await db
			.select()
			.from(postpaidStatements)
			.where(eq(postpaidStatements.status, "paid"))
		let settled = 0
		for (const statement of paid) {
			if (await this.trySettleStatement(statement)) settled += 1
		}
		return settled
	}

	private async markStatementPaid(statement: StatementRow, now: Date): Promise<StatementRow | null> {
		if (statement.status !== "issued" && statement.status !== "overdue") return null
		const [row] = await db
			.update(postpaidStatements)
			.set({ status: "paid", paidAt: now, updatedAt: now })
			.where(
				and(
					eq(postpaidStatements.id, statement.id),
					inArray(postpaidStatements.status, ["issued", "overdue"])
				)
			)
			.returning()
		if (row) await this.liftSuspensionIfClear(row.userId, row.workspaceSubOrgId)
		return row ?? null
	}

	/**
	 * Redeem the paid statement's vouchers and write the settlement ledger row. The redeem
	 * reference is derived from the statement id, so retries never redeem twice.
	 */
	async trySettleStatement(statement: StatementRow): Promise<boolean> {
		if (statement.status !== "paid") return false
		let redeem: Awaited<ReturnType<TokensService["redeemPostpaidStatementVouchers"]>> = null
		try {
			redeem = await this.tokens.redeemPostpaidStatementVouchers({
				statementId: statement.id,
				enpUserId: statement.userId,
				workspaceSubOrgId: statement.workspaceSubOrgId,
				voucherCount: statement.usageTokens,
			})
		} catch (e) {
			if (e instanceof ORPCError && e.code === "PRECONDITION_FAILED") return false
			this.log.warn(`postpaid redeem failed statement=${statement.id}: ${errorMessage(e)}`)
			return false
		}
		return this.finalizeSettlement(statement, {
			settlement: "billeroo",
			...billerooRedeemLedgerMetadata(redeem),
		})
	}

	private async finalizeSettlement(
		statement: StatementRow,
		metadata: Record<string, unknown>
	): Promise<boolean> {
		const now = new Date()
		const settled = await db.transaction(async tx => {
			const [row] = await tx
				.update(postpaidStatements)
				.set({ status: "settled", settledAt: now, updatedAt: now })
				.where(
					and(eq(postpaidStatements.id, statement.id), eq(postpaidStatements.status, "paid"))
				)
				.returning()
			if (!row) return null

			const [wallet] = await tx
				.select({ availableTokens: clientTokenWallets.availableTokens })
				.from(clientTokenWallets)
				.where(
					and(
						eq(clientTokenWallets.userId, row.userId),
						eq(clientTokenWallets.workspaceSubOrgId, row.workspaceSubOrgId)
					)
				)
				.limit(1)

			await tx
				.insert(clientTokenLedger)
				.values({
					userId: row.userId,
					workspaceSubOrgId: row.workspaceSubOrgId,
					amountTokens: 0,
					balanceAfterTokens: wallet?.availableTokens ?? 0,
					entryType: "postpaid_settlement" satisfies ClientTokenLedgerEntryType,
					paymentIntentId: row.paymentIntentId,
					metadata: {
						postpaidStatementId: row.id,
						usageTokens: row.usageTokens,
						amountPhp: row.amountPhp,
						periodStart: row.periodStart.toISOString(),
						periodEnd: row.periodEnd.toISOString(),
						...metadata,
					},
					createdAt: now,
				})
				.onConflictDoNothing()
			return row
		})
		if (!settled) return false

		await this.liftSuspensionIfClear(settled.userId, settled.workspaceSubOrgId)
		await this.notify(settled, "postpaid_statement_settled", "postpaid:statement-settled")
		await this.emitBalanceSafe(settled.userId, settled.workspaceSubOrgId)
		return true
	}

	/** Clear the wallet suspension once no overdue statements remain. */
	async liftSuspensionIfClear(userId: string, workspaceSubOrgId: string): Promise<boolean> {
		const [stillOverdue] = await db
			.select({ id: postpaidStatements.id })
			.from(postpaidStatements)
			.where(
				and(
					eq(postpaidStatements.userId, userId),
					eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId),
					eq(postpaidStatements.status, "overdue")
				)
			)
			.limit(1)
		if (stillOverdue) return false
		const lifted = await db
			.update(clientTokenWallets)
			.set({ postpaidSuspendedAt: null, updatedAt: new Date() })
			.where(
				and(
					eq(clientTokenWallets.userId, userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId),
					isNotNull(clientTokenWallets.postpaidSuspendedAt)
				)
			)
			.returning({ userId: clientTokenWallets.userId })
		if (lifted.length > 0) await this.emitBalanceSafe(userId, workspaceSubOrgId)
		return lifted.length > 0
	}

	// ---------------------------------------------------------------------------
	// Super-admin
	// ---------------------------------------------------------------------------

	async adminListStatements(input: {
		status?: PostpaidStatementStatus
		userId?: string
		search?: string
		limit: number
		offset: number
	}): Promise<{
		items: (PostpaidStatementView & { enpName: string; enpEmail: string })[]
		total: number
	}> {
		const conditions = [
			input.status ? eq(postpaidStatements.status, input.status) : undefined,
			input.userId ? eq(postpaidStatements.userId, input.userId) : undefined,
			input.search?.trim()
				? sql`(${users.name} ilike ${`%${input.search.trim()}%`} or ${users.email} ilike ${`%${input.search.trim()}%`})`
				: undefined,
		].filter(Boolean)
		const where = conditions.length ? and(...conditions) : undefined

		const [rows, [totalRow]] = await Promise.all([
			db
				.select({ statement: postpaidStatements, enpName: users.name, enpEmail: users.email })
				.from(postpaidStatements)
				.innerJoin(users, eq(users.id, postpaidStatements.userId))
				.where(where)
				.orderBy(desc(postpaidStatements.periodStart), desc(postpaidStatements.createdAt))
				.limit(input.limit)
				.offset(input.offset),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(postpaidStatements)
				.innerJoin(users, eq(users.id, postpaidStatements.userId))
				.where(where),
		])
		return {
			items: rows.map(r => ({
				...toStatementView(r.statement),
				enpName: r.enpName,
				enpEmail: r.enpEmail,
			})),
			total: totalRow?.n ?? 0,
		}
	}

	/** Write off a statement. Its usage stays attached (not re-billed). */
	async adminVoidStatement(statementId: string, actorUserId: string, reason?: string) {
		const statement = await this.requireStatement(statementId)
		if (statement.status === "settled" || statement.status === "void") {
			throw new ORPCError("BAD_REQUEST", { message: `Statement is already ${statement.status}.` })
		}
		const now = new Date()
		const [row] = await db
			.update(postpaidStatements)
			.set({
				status: "void",
				metadata: {
					...(statement.metadata ?? {}),
					voidedBy: actorUserId,
					voidedAt: now.toISOString(),
					voidReason: reason?.trim() || null,
				},
				updatedAt: now,
			})
			.where(and(eq(postpaidStatements.id, statementId), ne(postpaidStatements.status, "settled")))
			.returning()
		if (!row) throw new ORPCError("CONFLICT", { message: "Statement changed; refresh and retry." })
		if (row.paymentIntentId) {
			await db
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: now })
				.where(
					and(
						eq(paymentIntents.id, row.paymentIntentId),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)
		}
		await this.liftSuspensionIfClear(row.userId, row.workspaceSubOrgId)
		return toStatementView(row)
	}

	/** Offline payment: settle without redeeming Billeroo vouchers. */
	async adminMarkStatementPaid(statementId: string, actorUserId: string, note?: string) {
		const statement = await this.requireStatement(statementId)
		if (!["pending_issue", "issued", "overdue", "paid"].includes(statement.status)) {
			throw new ORPCError("BAD_REQUEST", { message: `Statement is already ${statement.status}.` })
		}
		const now = new Date()
		const [paid] = await db
			.update(postpaidStatements)
			.set({
				status: "paid",
				paidAt: statement.paidAt ?? now,
				issuedAt: statement.issuedAt ?? now,
				updatedAt: now,
			})
			.where(
				and(
					eq(postpaidStatements.id, statementId),
					inArray(postpaidStatements.status, ["pending_issue", "issued", "overdue", "paid"])
				)
			)
			.returning()
		if (!paid) throw new ORPCError("CONFLICT", { message: "Statement changed; refresh and retry." })
		if (paid.paymentIntentId) {
			await db
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: now })
				.where(
					and(
						eq(paymentIntents.id, paid.paymentIntentId),
						inArray(paymentIntents.status, ["pending", "processing"])
					)
				)
		}
		await this.liftSuspensionIfClear(paid.userId, paid.workspaceSubOrgId)
		await this.finalizeSettlement(paid, {
			settlement: "manual",
			markedPaidBy: actorUserId,
			note: note?.trim() || null,
		})
		return toStatementView(await this.requireStatement(statementId))
	}

	async adminLiftSuspension(userId: string, workspaceSubOrgId: string): Promise<{ lifted: boolean }> {
		const lifted = await db
			.update(clientTokenWallets)
			.set({ postpaidSuspendedAt: null, updatedAt: new Date() })
			.where(
				and(
					eq(clientTokenWallets.userId, userId),
					eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId),
					isNotNull(clientTokenWallets.postpaidSuspendedAt)
				)
			)
			.returning({ userId: clientTokenWallets.userId })
		if (lifted.length > 0) await this.emitBalanceSafe(userId, workspaceSubOrgId)
		return { lifted: lifted.length > 0 }
	}

	private async requireStatement(statementId: string): Promise<StatementRow> {
		const [row] = await db
			.select()
			.from(postpaidStatements)
			.where(eq(postpaidStatements.id, statementId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Statement not found." })
		return row
	}

	// ---------------------------------------------------------------------------
	// ENP views
	// ---------------------------------------------------------------------------

	private async workspaceFromCtx(ctx: QlegalSessionContext): Promise<string> {
		if (ctx.activeSubOrgId?.trim()) return ctx.activeSubOrgId.trim()
		const { ensureClientPersonalSubOrgId } = await import("@/common/session/resolve-user-workspace")
		return ensureClientPersonalSubOrgId(ctx.userId)
	}

	async getSummary(ctx: QlegalSessionContext) {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const now = new Date()
		const { periodStart, periodEnd } = postpaidPeriodContaining(now)
		const [status, [openStatement]] = await Promise.all([
			loadPostpaidWalletStatus(ctx.userId, workspaceSubOrgId),
			db
				.select()
				.from(postpaidStatements)
				.where(
					and(
						eq(postpaidStatements.userId, ctx.userId),
						eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId),
						inArray(postpaidStatements.status, OPEN_STATUSES)
					)
				)
				.orderBy(desc(postpaidStatements.periodStart))
				.limit(1),
		])
		return {
			enabled: status.moduleEnabled && status.isEnp,
			active: status.active,
			suspended: status.suspended,
			suspendedAt: iso(status.suspendedAt),
			unbilledTokens: status.unbilledTokens,
			unbilledPhp: status.unbilledTokens * TOKEN_PHP_PER_TOKEN,
			currentPeriodStart: periodStart.toISOString(),
			currentPeriodEnd: periodEnd.toISOString(),
			currentPeriodLabel: postpaidPeriodLabel(periodStart),
			graceDays: env.POSTPAID_GRACE_DAYS,
			openStatement: openStatement ? toStatementView(openStatement) : null,
		}
	}

	async listStatements(ctx: QlegalSessionContext, input: { limit: number; offset: number }) {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const where = and(
			eq(postpaidStatements.userId, ctx.userId),
			eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId)
		)
		const [rows, [totalRow]] = await Promise.all([
			db
				.select()
				.from(postpaidStatements)
				.where(where)
				.orderBy(desc(postpaidStatements.periodStart))
				.limit(input.limit)
				.offset(input.offset),
			db.select({ n: sql<number>`count(*)::int` }).from(postpaidStatements).where(where),
		])
		return { items: rows.map(toStatementView), total: totalRow?.n ?? 0 }
	}

	private async loadOwnStatement(ctx: QlegalSessionContext, statementId: string) {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const [statement] = await db
			.select()
			.from(postpaidStatements)
			.where(
				and(
					eq(postpaidStatements.id, statementId),
					eq(postpaidStatements.userId, ctx.userId),
					eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		if (!statement) throw new ORPCError("NOT_FOUND", { message: "Statement not found." })
		return { statement, workspaceSubOrgId }
	}

	/** Rows billed (or about to be billed) as postpaid usage for one statement or the open period. */
	private usageWhere(userId: string, workspaceSubOrgId: string, statementId: string | null) {
		return and(
			eq(clientTokenLedger.userId, userId),
			eq(clientTokenLedger.workspaceSubOrgId, workspaceSubOrgId),
			gt(clientTokenLedger.postpaidTokens, 0),
			statementId
				? eq(clientTokenLedger.postpaidStatementId, statementId)
				: isNull(clientTokenLedger.postpaidStatementId)
		)
	}

	private async loadUsageRows(
		where: ReturnType<typeof and>,
		page?: { cursor?: string | null; limit: number }
	) {
		const cursorDate = page?.cursor ? new Date(page.cursor) : null
		const query = db
			.select({
				id: clientTokenLedger.id,
				createdAt: clientTokenLedger.createdAt,
				entryType: clientTokenLedger.entryType,
				amountTokens: clientTokenLedger.amountTokens,
				postpaidTokens: clientTokenLedger.postpaidTokens,
				appointmentId: clientTokenLedger.appointmentId,
				appointmentTitle: appointments.title,
				appointmentScheduledAt: appointments.scheduledAt,
				clientName: users.name,
			})
			.from(clientTokenLedger)
			.leftJoin(appointments, eq(appointments.id, clientTokenLedger.appointmentId))
			.leftJoin(users, eq(users.id, appointments.clientUserId))
			.where(
				cursorDate && !Number.isNaN(cursorDate.getTime())
					? and(where, lt(clientTokenLedger.createdAt, cursorDate))
					: where
			)
			.orderBy(desc(clientTokenLedger.createdAt), desc(clientTokenLedger.id))
		const rows = page ? await query.limit(page.limit + 1) : await query
		const items: PostpaidUsageItem[] = rows.map(r => {
			const total = Math.abs(r.amountTokens)
			return {
				id: r.id,
				createdAt: r.createdAt.toISOString(),
				entryType: r.entryType,
				chargeLabel: postpaidChargeLabel(r.entryType),
				totalTokens: total,
				postpaidTokens: r.postpaidTokens,
				coveredByBalanceTokens: Math.max(0, total - r.postpaidTokens),
				postpaidPhp: r.postpaidTokens * TOKEN_PHP_PER_TOKEN,
				appointmentId: r.appointmentId,
				appointmentTitle: r.appointmentTitle ?? null,
				appointmentScheduledAt: iso(r.appointmentScheduledAt),
				clientName: r.clientName ?? null,
			}
		})
		return items
	}

	private async loadUsageSubtotals(where: ReturnType<typeof and>): Promise<PostpaidUsageSubtotal[]> {
		const rows = await db
			.select({
				entryType: clientTokenLedger.entryType,
				count: sql<number>`count(*)::int`,
				postpaidTokens: sql<number>`coalesce(sum(${clientTokenLedger.postpaidTokens}), 0)::int`,
			})
			.from(clientTokenLedger)
			.where(where)
			.groupBy(clientTokenLedger.entryType)
		return summarizePostpaidUsage(rows)
	}

	async listUsage(
		ctx: QlegalSessionContext,
		input: { statementId?: string | null; cursor?: string | null; limit: number }
	) {
		let statement: StatementRow | null = null
		let workspaceSubOrgId: string
		if (input.statementId) {
			const own = await this.loadOwnStatement(ctx, input.statementId)
			statement = own.statement
			workspaceSubOrgId = own.workspaceSubOrgId
		} else {
			workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		}

		const where = this.usageWhere(ctx.userId, workspaceSubOrgId, statement?.id ?? null)
		const [rows, subtotals] = await Promise.all([
			this.loadUsageRows(where, { cursor: input.cursor, limit: input.limit }),
			this.loadUsageSubtotals(where),
		])
		const hasMore = rows.length > input.limit
		const items = hasMore ? rows.slice(0, input.limit) : rows
		const totalTokens = subtotals.reduce((sum, s) => sum + s.postpaidTokens, 0)
		const current = postpaidPeriodContaining(new Date())
		return {
			statement: statement ? toStatementView(statement) : null,
			periodStart: (statement?.periodStart ?? current.periodStart).toISOString(),
			periodEnd: (statement?.periodEnd ?? current.periodEnd).toISOString(),
			periodLabel: postpaidPeriodLabel(statement?.periodStart ?? current.periodStart),
			totalTokens,
			totalPhp: totalTokens * TOKEN_PHP_PER_TOKEN,
			subtotals,
			items,
			nextCursor: hasMore ? (items[items.length - 1]?.createdAt ?? null) : null,
		}
	}

	async exportStatementCsv(
		ctx: QlegalSessionContext,
		statementId: string
	): Promise<{ filename: string; csv: string }> {
		const { statement, workspaceSubOrgId } = await this.loadOwnStatement(ctx, statementId)
		const items = await this.loadUsageRows(this.usageWhere(ctx.userId, workspaceSubOrgId, statement.id))
		const header = [
			"Date",
			"Charge",
			"Appointment",
			"Client",
			"Total Qredits",
			"Covered by balance",
			"Postpaid Qredits",
			"Postpaid PHP",
		]
		const lines = [
			header.join(","),
			...items.map(item =>
				[
					item.createdAt,
					item.chargeLabel,
					item.appointmentTitle,
					item.clientName,
					item.totalTokens,
					item.coveredByBalanceTokens,
					item.postpaidTokens,
					item.postpaidPhp,
				]
					.map(csvCell)
					.join(",")
			),
			["", "Total", "", "", "", "", statement.usageTokens, statement.amountPhp]
				.map(csvCell)
				.join(","),
		]
		const month = statement.periodStart.toISOString().slice(0, 7)
		return { filename: `qlegal-postpaid-statement-${month}.csv`, csv: `${lines.join("\n")}\n` }
	}

	// ---------------------------------------------------------------------------
	// Notifications
	// ---------------------------------------------------------------------------

	private async notifyIssued(statement: StatementRow): Promise<void> {
		const subtotals = await this.loadUsageSubtotals(
			this.usageWhere(statement.userId, statement.workspaceSubOrgId, statement.id)
		)
		const breakdown = subtotals
			.map(s => `- ${s.chargeLabel}: ${s.postpaidTokens} Qredits (PHP ${s.postpaidPhp})`)
			.join("\n")
		await this.notify(statement, "postpaid_statement_issued", "postpaid:statement-issued", {
			breakdown,
		})
	}

	private async notify(
		statement: StatementRow,
		template:
			| "postpaid_statement_issued"
			| "postpaid_statement_reminder"
			| "postpaid_statement_overdue"
			| "postpaid_statement_settled",
		event: string,
		extraVars: Record<string, string> = {}
	): Promise<void> {
		const view = toStatementView(statement)
		try {
			this.events.emitToUser(statement.userId, event, { statement: view })
		} catch (e) {
			this.log.warn(`postpaid socket notify failed: ${errorMessage(e)}`)
		}
		try {
			const [user] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, statement.userId))
				.limit(1)
			if (!user?.email) return
			await this.email.sendTransactional(user.email, template, {
				name: user.name,
				period: view.periodLabel,
				tokens: String(statement.usageTokens),
				amountPhp: statement.amountPhp.toLocaleString("en-PH"),
				dueDate: formatDueDate(statement.dueAt),
				invoiceReference: statement.billerooInvoiceReference ?? "",
				usageUrl: `${publicAppUrl()}/tokens/usage?statementId=${encodeURIComponent(statement.id)}`,
				...extraVars,
			})
		} catch (e) {
			this.log.warn(`postpaid email ${template} failed statement=${statement.id}: ${errorMessage(e)}`)
		}
	}

	private async emitBalanceSafe(userId: string, workspaceSubOrgId: string): Promise<void> {
		try {
			await this.tokens.emitWalletBalance(userId, workspaceSubOrgId)
		} catch (e) {
			this.log.warn(`postpaid balance emit failed user=${userId}: ${errorMessage(e)}`)
		}
	}
}
