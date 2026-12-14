import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import {
	and,
	asc,
	desc,
	eq,
	gt,
	gte,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lt,
	lte,
	ne,
	or,
	sql,
} from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import { POSTPAID_CREDIT_LIMIT_MAX_TOKENS, type TokenPurchaseStatus } from "@repo/contracts"
import {
	appointments,
	auditEvents,
	clientTokenLedger,
	clientTokenWallets,
	fileObjects,
	livekitParticipantSessions,
	paymentIntents,
	platformModuleFlags,
	postpaidReloadRequests,
	postpaidStatements,
	postpaidWaiveRequests,
	sessionRooms,
	subOrgs,
	users,
	type ClientTokenLedgerEntryType,
	type PostpaidReloadRequestStatus,
	type PostpaidStatementStatus,
	type PostpaidWaiveRequestStatus,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { currentBrand } from "@/common/brand/brand-context"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env, publicAppUrl } from "@/config/env.config"
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- constructor-injected by Nest DI: must stay a value import so decorator metadata is emitted
import { EventsService } from "@/modules/v1/events/events.service"
import { atomicMoveUnbilledToStatement } from "@/modules/v1/payments/lib/atomic-balance"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { PLATFORM_MODULE_FLAGS_ROW_ID } from "@/modules/v1/platform-modules/lib/commission-applications-module"
import {
	assertPostpaidStatementPaymentEnabled,
	isPostpaidStatementPaymentEnabled,
	loadPostpaidDefaultCreditLimitTokens,
} from "@/modules/v1/platform-modules/lib/postpaid-billing-module"
import {
	externalTokenPurchaseMetadata,
	externalTokenPurchaseSummary,
} from "@/modules/v1/tokens/lib/external-token-purchase-state"
import {
	qreditUsageBillableAtCorrelated,
	qreditUsageEndedSessionFilterCorrelated,
} from "@/modules/v1/tokens/lib/qredit-usage-billable"
import { TOKEN_PHP_PER_TOKEN } from "@/modules/v1/tokens/lib/token-purchase"
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- constructor-injected by Nest DI: must stay a value import so decorator metadata is emitted
import {
	billerooRedeemLedgerMetadata,
	TokensService,
	type PostpaidSettler,
} from "@/modules/v1/tokens/tokens.service"

import {
	computePostpaidStatementAmounts,
	isLegacyNetOnlyPostpaidStatement,
	priorPeriodCarryoverView,
	withPriorPeriodCarryover,
	type PriorPeriodCarryoverView,
} from "./lib/postpaid-amount"
import {
	buildPostpaidInvoiceCsvExport,
	buildPostpaidInvoicePdf,
	type PostpaidInvoicePayload,
} from "./lib/postpaid-invoice"
import {
	periodFromMonthKey,
	postpaidDueAt,
	postpaidPeriodContaining,
	postpaidPeriodLabel,
	postpaidPeriodMonthKey,
	previousPostpaidPeriod,
} from "./lib/postpaid-period"
import { loadPostpaidWalletStatus, type PostpaidWalletStatus } from "./lib/postpaid-status"
import {
	POSTPAID_USAGE_CHARGE_TYPES,
	postpaidChargeLabel,
	summarizePostpaidUsage,
} from "./lib/postpaid-usage"
import { evaluatePostpaidWaiveEligibility } from "./lib/postpaid-waive-eligibility"
import { buildWaiveReviewSummary } from "./lib/waive-review-summary"

type StatementRow = typeof postpaidStatements.$inferSelect
type ReloadRequestRow = typeof postpaidReloadRequests.$inferSelect
type WaiveRequestRow = typeof postpaidWaiveRequests.$inferSelect

const clientUsers = alias(users, "client_user")

/** Statements the ENP still owes money on (or paid but not yet redeemed on Billeroo). */
const OPEN_STATUSES: PostpaidStatementStatus[] = ["pending_issue", "issued", "overdue", "paid"]

/** Statuses an admin may mark paid (T-008 R7: an already-paid statement is not re-marked). */
const MARK_PAID_FROM_STATUSES: PostpaidStatementStatus[] = ["pending_issue", "issued", "overdue"]

/** `CONFLICT { currentStatus }` for stale post-paid admin decisions (T-008 §3.3). */
function postpaidConflict(currentStatus: string, message: string): ORPCError<"CONFLICT", unknown> {
	return new ORPCError("CONFLICT", { message, data: { currentStatus } })
}

export type PostpaidStatementView = {
	id: string
	userId: string
	workspaceSubOrgId: string
	billingScope: "personal" | "firm"
	periodStart: string
	periodEnd: string
	periodLabel: string
	usageTokens: number
	subtotalPhp: number
	vatPhp: number
	amountPhp: number
	amountPaidPhp: number
	amountRemainingPhp: number
	status: PostpaidStatementStatus
	billerooInvoiceReference: string | null
	paymentIntentId?: string | null
	externalPayment?: TokenPurchaseStatus["externalPayment"]
	issuedAt: string | null
	dueAt: string | null
	paidAt: string | null
	settledAt: string | null
	createdAt: string
	priorPeriodCarryover?: PriorPeriodCarryoverView | null
	/** Firm bills: per-ENP usage tokens rolled into this statement. */
	byEnp?: Array<{ userId: string; usageTokens: number }>
}

type PostpaidBankPaymentLog = {
	paymentIntentId: string
	amountPhp: number
	referenceNo: string | null
	confirmedAt: string
	confirmedByUserId: string
}

export type AdminPostpaidBankProofView = {
	paymentIntentId: string
	referenceNo: string | null
	amountPhp: number | null
	confirmedAt: string | null
	hasProof: boolean
}

/** Confirmed bank payments logged on the statement metadata. */
function bankPaymentsFromMetadata(metadata: StatementRow["metadata"]): PostpaidBankPaymentLog[] {
	const meta = metadata && typeof metadata === "object" ? metadata : null
	const raw =
		meta && Array.isArray((meta as { bankPayments?: unknown }).bankPayments)
			? ((meta as { bankPayments: unknown[] }).bankPayments ?? [])
			: []
	const out: PostpaidBankPaymentLog[] = []
	for (const entry of raw) {
		if (!entry || typeof entry !== "object") continue
		const row = entry as Partial<PostpaidBankPaymentLog>
		const paymentIntentId =
			typeof row.paymentIntentId === "string" ? row.paymentIntentId.trim() : ""
		if (!paymentIntentId) continue
		out.push({
			paymentIntentId,
			amountPhp: Math.max(0, Math.floor(Number(row.amountPhp) || 0)),
			referenceNo: typeof row.referenceNo === "string" ? row.referenceNo : null,
			confirmedAt: typeof row.confirmedAt === "string" ? row.confirmedAt : "",
			confirmedByUserId: typeof row.confirmedByUserId === "string" ? row.confirmedByUserId : "",
		})
	}
	return out
}

/**
 * Candidate proof payment intents for an admin statement row: confirmed bankPayments first,
 * then the open paymentIntentId when it is not already in the log.
 */
function collectStatementBankProofCandidates(row: StatementRow): Array<{
	paymentIntentId: string
	referenceNo: string | null
	amountPhp: number | null
	confirmedAt: string | null
}> {
	const logged: ReturnType<typeof collectStatementBankProofCandidates> = bankPaymentsFromMetadata(
		row.metadata
	).map(p => ({
		paymentIntentId: p.paymentIntentId,
		referenceNo: p.referenceNo,
		amountPhp: p.amountPhp,
		confirmedAt: p.confirmedAt || null,
	}))
	const seen = new Set(logged.map(p => p.paymentIntentId))
	const openId = row.paymentIntentId?.trim() || null
	if (openId && !seen.has(openId)) {
		logged.push({
			paymentIntentId: openId,
			referenceNo: null,
			amountPhp: null,
			confirmedAt: null,
		})
	}
	return logged
}

function statementAmountPaidPhp(row: Pick<StatementRow, "amountPaidPhp">): number {
	return Math.max(0, Math.floor(Number(row.amountPaidPhp) || 0))
}

function statementAmountRemainingPhp(
	row: Pick<StatementRow, "amountPhp" | "amountPaidPhp">
): number {
	return Math.max(0, Math.floor(Number(row.amountPhp) || 0) - statementAmountPaidPhp(row))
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
	waiveStatus: PostpaidWaiveRequestStatus | null
	waiveRequestId: string | null
	canRequestWaive: boolean
}

export type PostpaidUsageSubtotal = {
	entryType: string
	chargeLabel: string
	count: number
	postpaidTokens: number
	postpaidPhp: number
	coveredByBalanceTokens: number
}

function iso(d: Date | null | undefined): string | null {
	return d ? d.toISOString() : null
}

function byEnpFromMetadata(
	metadata: StatementRow["metadata"]
): Array<{ userId: string; usageTokens: number }> | undefined {
	const raw =
		metadata && typeof metadata === "object" ? (metadata as { byEnp?: unknown }).byEnp : undefined
	if (!Array.isArray(raw)) return undefined
	const out: Array<{ userId: string; usageTokens: number }> = []
	for (const entry of raw) {
		if (!entry || typeof entry !== "object") continue
		const userId =
			typeof (entry as { userId?: unknown }).userId === "string"
				? (entry as { userId: string }).userId.trim()
				: ""
		const usageTokens = Math.max(
			0,
			Math.floor(Number((entry as { usageTokens?: unknown }).usageTokens) || 0)
		)
		if (!userId || usageTokens <= 0) continue
		out.push({ userId, usageTokens })
	}
	return out.length > 0 ? out : undefined
}

function toStatementView(row: StatementRow): PostpaidStatementView {
	const amountPaidPhp = statementAmountPaidPhp(row)
	const subtotalPhp = Math.max(0, Math.floor(Number(row.subtotalPhp) || 0))
	const vatPhp = Math.max(0, Math.floor(Number(row.vatPhp) || 0))
	return {
		id: row.id,
		userId: row.userId,
		workspaceSubOrgId: row.workspaceSubOrgId,
		billingScope: row.billingScope === "firm" ? "firm" : "personal",
		periodStart: row.periodStart.toISOString(),
		periodEnd: row.periodEnd.toISOString(),
		periodLabel: postpaidPeriodLabel(row.periodStart),
		usageTokens: row.usageTokens,
		subtotalPhp,
		vatPhp,
		amountPhp: row.amountPhp,
		amountPaidPhp,
		amountRemainingPhp: Math.max(0, row.amountPhp - amountPaidPhp),
		status: row.status,
		billerooInvoiceReference: row.billerooInvoiceReference,
		issuedAt: iso(row.issuedAt),
		dueAt: iso(row.dueAt),
		paidAt: iso(row.paidAt),
		settledAt: iso(row.settledAt),
		createdAt: row.createdAt.toISOString(),
		byEnp: byEnpFromMetadata(row.metadata),
		priorPeriodCarryover: priorPeriodCarryoverView(row.metadata),
	}
}

export type PostpaidReloadRequestView = {
	id: string
	userId: string
	workspaceSubOrgId: string
	requestedTokens: number
	approvedTokens: number | null
	status: PostpaidReloadRequestStatus
	limitBeforeTokens: number | null
	limitAfterTokens: number | null
	decidedAt: string | null
	rejectedReason: string | null
	createdAt: string
}

function toReloadRequestView(row: ReloadRequestRow): PostpaidReloadRequestView {
	return {
		id: row.id,
		userId: row.userId,
		workspaceSubOrgId: row.workspaceSubOrgId,
		requestedTokens: row.requestedTokens,
		approvedTokens: row.approvedTokens,
		status: row.status,
		limitBeforeTokens: row.limitBeforeTokens,
		limitAfterTokens: row.limitAfterTokens,
		decidedAt: iso(row.decidedAt),
		rejectedReason: row.rejectedReason,
		createdAt: row.createdAt.toISOString(),
	}
}

export type PostpaidWaiveRequestView = {
	id: string
	userId: string
	workspaceSubOrgId: string
	ledgerEntryId: string
	requestedTokens: number
	status: PostpaidWaiveRequestStatus
	reason: string
	enpRefundedClient: boolean
	refundProofFileObjectId: string | null
	decidedAt: string | null
	approvedReason: string | null
	rejectedReason: string | null
	createdAt: string
}

function toWaiveRequestView(row: WaiveRequestRow): PostpaidWaiveRequestView {
	return {
		id: row.id,
		userId: row.userId,
		workspaceSubOrgId: row.workspaceSubOrgId,
		ledgerEntryId: row.ledgerEntryId,
		requestedTokens: row.requestedTokens,
		status: row.status,
		reason: row.reason,
		enpRefundedClient: row.enpRefundedClient,
		refundProofFileObjectId: row.refundProofFileObjectId,
		decidedAt: iso(row.decidedAt),
		approvedReason: row.approvedReason,
		rejectedReason: row.rejectedReason,
		createdAt: row.createdAt.toISOString(),
	}
}

/** Prefer active (pending/approved) waive; otherwise the latest rejected/cancelled. */
function pickWaiveForLedger(rows: WaiveRequestRow[]): WaiveRequestRow | null {
	const active = rows.find(r => r.status === "pending" || r.status === "approved")
	if (active) return active
	return rows[0] ?? null
}

function isUniqueViolation(e: unknown): boolean {
	const err = e as { code?: string; cause?: { code?: string } }
	return err?.code === "23505" || err?.cause?.code === "23505"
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

function errorMessage(e: unknown): string {
	return e instanceof Error ? e.message : String(e)
}

@Injectable()
export class PostpaidService implements OnModuleInit, PostpaidSettler {
	private readonly log = new Logger(PostpaidService.name)

	constructor(
		private readonly tokens: TokensService,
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
	 * Personal: one statement per ENP wallet.
	 * Firm: one statement per firm workspace (payer = firm owner), rolling up all member ENPs.
	 * Idempotent via unique (userId, workspace, periodStart) + unattached ledger filter.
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
					lt(qreditUsageBillableAtCorrelated, periodEnd),
					qreditUsageEndedSessionFilterCorrelated()
				)
			)
			.groupBy(clientTokenLedger.userId, clientTokenLedger.workspaceSubOrgId)

		const { loadWorkspaceBillingInfo } = await import("./lib/firm-postpaid")
		const firmIds = new Set<string>()
		const personalWallets: Array<{ userId: string; workspaceSubOrgId: string }> = []

		for (const wallet of wallets) {
			if (!wallet.workspaceSubOrgId) continue
			const info = await loadWorkspaceBillingInfo(wallet.workspaceSubOrgId)
			if (!info) continue
			if (info.kind === "firm") {
				firmIds.add(info.firmSubOrgId)
			} else {
				personalWallets.push({
					userId: wallet.userId,
					workspaceSubOrgId: wallet.workspaceSubOrgId,
				})
			}
		}

		const { isPostpaidBillingExemptFirm } = await import("./lib/firm-postpaid")
		let created = 0
		for (const firmSubOrgId of firmIds) {
			try {
				if (isPostpaidBillingExemptFirm(firmSubOrgId)) {
					await this.forgiveExemptFirmUnbilledForPeriod({
						firmSubOrgId,
						periodStart,
						periodEnd,
						now,
					})
					continue
				}
				const made = await this.createFirmStatementForPeriod({
					firmSubOrgId,
					periodStart,
					periodEnd,
					now,
				})
				if (made) created += 1
			} catch (e) {
				this.log.error(
					`postpaid firm statement create failed firm=${firmSubOrgId}: ${errorMessage(e)}`
				)
			}
		}
		for (const wallet of personalWallets) {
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

	/**
	 * Internal / company firms on POSTPAID_BILLING_EXEMPT_FIRM_SUB_ORG_IDS: clear unbilled
	 * firm-workspace postpaid usage for the period without issuing a statement.
	 */
	private async forgiveExemptFirmUnbilledForPeriod(input: {
		firmSubOrgId: string
		periodStart: Date
		periodEnd: Date
		now: Date
	}): Promise<number> {
		const { firmSubOrgId, periodStart, periodEnd, now } = input
		return db.transaction(async tx => {
			const rows = await tx
				.select({
					id: clientTokenLedger.id,
					userId: clientTokenLedger.userId,
					postpaidTokens: clientTokenLedger.postpaidTokens,
					metadata: clientTokenLedger.metadata,
				})
				.from(clientTokenLedger)
				.where(
					and(
						eq(clientTokenLedger.workspaceSubOrgId, firmSubOrgId),
						gt(clientTokenLedger.postpaidTokens, 0),
						isNull(clientTokenLedger.postpaidStatementId),
						lt(qreditUsageBillableAtCorrelated, periodEnd),
						qreditUsageEndedSessionFilterCorrelated()
					)
				)

			if (rows.length === 0) return 0

			const byUser = new Map<string, number>()
			let forgivenTokens = 0
			for (const row of rows) {
				const tokens = Math.max(0, Number(row.postpaidTokens) || 0)
				if (tokens <= 0) continue
				forgivenTokens += tokens
				byUser.set(row.userId, (byUser.get(row.userId) ?? 0) + tokens)
				const prior =
					row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
						? (row.metadata as Record<string, unknown>)
						: {}
				await tx
					.update(clientTokenLedger)
					.set({
						postpaidTokens: 0,
						metadata: {
							...prior,
							postpaidBillingExemptForgiven: true,
							postpaidBillingExemptFirmSubOrgId: firmSubOrgId,
							postpaidBillingExemptForgivenAt: now.toISOString(),
							postpaidBillingExemptForgivenTokens: tokens,
						},
					})
					.where(eq(clientTokenLedger.id, row.id))
			}

			for (const [userId, userTokens] of byUser) {
				const [wallet] = await tx
					.select({ unbilled: clientTokenWallets.postpaidUnbilledTokens })
					.from(clientTokenWallets)
					.where(
						and(
							eq(clientTokenWallets.userId, userId),
							eq(clientTokenWallets.workspaceSubOrgId, firmSubOrgId)
						)
					)
					.limit(1)
					.for("update")
				if (!wallet) continue
				await tx
					.update(clientTokenWallets)
					.set({
						postpaidUnbilledTokens: Math.max(0, (Number(wallet.unbilled) || 0) - userTokens),
						updatedAt: now,
					})
					.where(
						and(
							eq(clientTokenWallets.userId, userId),
							eq(clientTokenWallets.workspaceSubOrgId, firmSubOrgId)
						)
					)
			}

			await tx.insert(auditEvents).values({
				actorUserId: null,
				subOrgId: firmSubOrgId,
				eventType: "postpaid_billing_exempt_forgiven",
				targetTable: "sub_orgs",
				targetId: firmSubOrgId,
				payload: {
					firmSubOrgId,
					periodStart: periodStart.toISOString(),
					periodEnd: periodEnd.toISOString(),
					forgivenTokens,
					byEnp: [...byUser.entries()].map(([userId, usageTokens]) => ({
						userId,
						usageTokens,
					})),
				},
				occurredAt: now,
			})

			this.log.log(
				`postpaid billing-exempt firm forgiven firm=${firmSubOrgId} tokens=${forgivenTokens}`
			)
			return forgivenTokens
		})
	}

	/** One firm bill for all unattached firm-workspace ENP ledger rows in the period. */
	private async createFirmStatementForPeriod(input: {
		firmSubOrgId: string
		periodStart: Date
		periodEnd: Date
		now: Date
	}): Promise<boolean> {
		const { firmSubOrgId, periodStart, periodEnd, now } = input
		const { loadWorkspaceBillingInfo } = await import("./lib/firm-postpaid")
		const info = await loadWorkspaceBillingInfo(firmSubOrgId)
		if (!info || info.kind !== "firm" || !info.ownerId) {
			this.log.warn(`postpaid firm statement skipped: no owner for firm=${firmSubOrgId}`)
			return false
		}
		const ownerId = info.ownerId

		return db.transaction(async tx => {
			const [inserted] = await tx
				.insert(postpaidStatements)
				.values({
					userId: ownerId,
					workspaceSubOrgId: firmSubOrgId,
					billingScope: "firm",
					periodStart,
					periodEnd,
					usageTokens: 0,
					subtotalPhp: 0,
					vatPhp: 0,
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
							eq(postpaidStatements.userId, ownerId),
							eq(postpaidStatements.workspaceSubOrgId, firmSubOrgId),
							eq(postpaidStatements.periodStart, periodStart)
						)
					)
					.limit(1)
				if (!existing || existing.status !== "pending_issue") return false
				statement = existing
			}

			const attached = await tx
				.update(clientTokenLedger)
				.set({ postpaidStatementId: statement.id })
				.where(
					and(
						eq(clientTokenLedger.workspaceSubOrgId, firmSubOrgId),
						gt(clientTokenLedger.postpaidTokens, 0),
						isNull(clientTokenLedger.postpaidStatementId),
						lt(qreditUsageBillableAtCorrelated, periodEnd),
						qreditUsageEndedSessionFilterCorrelated()
					)
				)
				.returning({
					userId: clientTokenLedger.userId,
					postpaidTokens: clientTokenLedger.postpaidTokens,
				})

			const tokens = attached.reduce((sum, row) => sum + row.postpaidTokens, 0)
			if (tokens <= 0) {
				if (inserted)
					await tx.delete(postpaidStatements).where(eq(postpaidStatements.id, inserted.id))
				return false
			}

			const byUser = new Map<string, number>()
			for (const row of attached) {
				byUser.set(row.userId, (byUser.get(row.userId) ?? 0) + row.postpaidTokens)
			}
			for (const [userId, userTokens] of byUser) {
				await atomicMoveUnbilledToStatement(tx, {
					userId,
					workspaceSubOrgId: firmSubOrgId,
					tokens: userTokens,
					now,
				})
			}

			const usageTokens = statement.usageTokens + tokens
			const amounts = withPriorPeriodCarryover(
				computePostpaidStatementAmounts(usageTokens),
				statement.metadata
			)
			const byEnp = [...byUser.entries()].map(([userId, usageTokens]) => ({
				userId,
				usageTokens,
			}))
			await tx
				.update(postpaidStatements)
				.set({
					billingScope: "firm",
					usageTokens,
					...amounts,
					metadata: {
						...(statement.metadata ?? {}),
						byEnp,
					},
					updatedAt: now,
				})
				.where(eq(postpaidStatements.id, statement.id))
			return Boolean(inserted)
		})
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
					billingScope: "personal",
					periodStart,
					periodEnd,
					usageTokens: 0,
					subtotalPhp: 0,
					vatPhp: 0,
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
						lt(qreditUsageBillableAtCorrelated, periodEnd),
						qreditUsageEndedSessionFilterCorrelated()
					)
				)
				.returning({ postpaidTokens: clientTokenLedger.postpaidTokens })

			const tokens = attached.reduce((sum, row) => sum + row.postpaidTokens, 0)
			if (tokens <= 0) {
				if (inserted)
					await tx.delete(postpaidStatements).where(eq(postpaidStatements.id, inserted.id))
				return false
			}

			await atomicMoveUnbilledToStatement(tx, { userId, workspaceSubOrgId, tokens, now })

			const usageTokens = statement.usageTokens + tokens
			const amounts = withPriorPeriodCarryover(
				computePostpaidStatementAmounts(usageTokens),
				statement.metadata
			)
			await tx
				.update(postpaidStatements)
				.set({
					billingScope: "personal",
					usageTokens,
					...amounts,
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
	 * Issue a monthly statement without creating a Billeroo purchase-request invoice
	 * (no Billeroo email). ENPs pay by bank transfer when statement payment is enabled;
	 * otherwise collection stays manual for admin settlement.
	 */
	async issueStatement(statement: StatementRow, now = new Date()): Promise<boolean> {
		if (statement.status !== "pending_issue" || statement.usageTokens <= 0) return false
		const amounts = withPriorPeriodCarryover(
			computePostpaidStatementAmounts(statement.usageTokens),
			statement.metadata
		)
		const dueAt = postpaidDueAt(now, env.POSTPAID_DUE_DAY_OF_MONTH)
		const statementPayOn = await isPostpaidStatementPaymentEnabled()

		const [row] = await db
			.update(postpaidStatements)
			.set({
				status: "issued",
				...amounts,
				issuedAt: now,
				dueAt,
				metadata: {
					...(statement.metadata ?? {}),
					collection: statementPayOn ? "bank_transfer" : "manual",
				},
				updatedAt: now,
			})
			.where(
				and(eq(postpaidStatements.id, statement.id), eq(postpaidStatements.status, "pending_issue"))
			)
			.returning()
		if (row) await this.notifyIssued(row)
		return Boolean(row)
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
			if (row.billingScope === "firm") {
				const { suspendFirmMemberWallets } = await import("./lib/firm-postpaid")
				const suspendedUsers = await suspendFirmMemberWallets(row.workspaceSubOrgId, now)
				for (const userId of suspendedUsers) {
					await this.emitBalanceSafe(userId, row.workspaceSubOrgId)
				}
			} else {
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
				await this.emitBalanceSafe(row.userId, row.workspaceSubOrgId)
			}
			await this.notify(row, "postpaid_statement_overdue", "postpaid:suspended")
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

	private async markStatementPaid(
		statement: StatementRow,
		now: Date
	): Promise<StatementRow | null> {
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
		if (row) {
			await this.liftSuspensionIfClear(row.userId, row.workspaceSubOrgId, row.billingScope)
		}
		return row ?? null
	}

	/**
	 * Redeem the paid statement's vouchers and write the settlement ledger row. The redeem
	 * reference is derived from the statement id, so retries never redeem twice.
	 */
	async trySettleStatement(statement: StatementRow): Promise<boolean> {
		if (statement.status !== "paid") return false
		// Firm bills are paid by the firm admin (no ENP Billeroo company) — settle externally.
		if (statement.billingScope === "firm") {
			return this.finalizeSettlement(statement, { settlement: "external", firmBill: true })
		}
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
				.where(and(eq(postpaidStatements.id, statement.id), eq(postpaidStatements.status, "paid")))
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

		await this.liftSuspensionIfClear(
			settled.userId,
			settled.workspaceSubOrgId,
			settled.billingScope
		)
		await this.notify(settled, "postpaid_statement_settled", "postpaid:statement-settled")
		await this.emitBalanceSafe(settled.userId, settled.workspaceSubOrgId)
		return true
	}

	/** Clear wallet suspension once no overdue statements remain (personal or firm-scoped). */
	async liftSuspensionIfClear(
		userId: string,
		workspaceSubOrgId: string,
		billingScope: "personal" | "firm" = "personal"
	): Promise<boolean> {
		if (billingScope === "firm") {
			const { liftFirmMemberSuspensionsIfClear } = await import("./lib/firm-postpaid")
			const liftedUsers = await liftFirmMemberSuspensionsIfClear(workspaceSubOrgId)
			for (const memberId of liftedUsers) {
				await this.emitBalanceSafe(memberId, workspaceSubOrgId)
			}
			return liftedUsers.length > 0
		}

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
		items: (PostpaidStatementView & {
			enpName: string
			enpEmail: string
			creditLimitTokens: number
			isDefaultLimit: boolean
			bankProofs: AdminPostpaidBankProofView[]
		})[]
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

		const [rows, [totalRow], defaultLimit] = await Promise.all([
			db
				.select({
					statement: postpaidStatements,
					enpName: users.name,
					enpEmail: users.email,
					walletLimit: clientTokenWallets.postpaidCreditLimitTokens,
				})
				.from(postpaidStatements)
				.innerJoin(users, eq(users.id, postpaidStatements.userId))
				.leftJoin(
					clientTokenWallets,
					and(
						eq(clientTokenWallets.userId, postpaidStatements.userId),
						eq(clientTokenWallets.workspaceSubOrgId, postpaidStatements.workspaceSubOrgId)
					)
				)
				.where(where)
				.orderBy(desc(postpaidStatements.periodStart), desc(postpaidStatements.createdAt))
				.limit(input.limit)
				.offset(input.offset),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(postpaidStatements)
				.innerJoin(users, eq(users.id, postpaidStatements.userId))
				.where(where),
			loadPostpaidDefaultCreditLimitTokens(),
		])

		const proofCandidatesByStatementId = new Map(
			rows.map(r => [r.statement.id, collectStatementBankProofCandidates(r.statement)] as const)
		)
		const allProofIntentIds = [
			...new Set(
				[...proofCandidatesByStatementId.values()].flatMap(list => list.map(p => p.paymentIntentId))
			),
		]
		const intentById = new Map<string, typeof paymentIntents.$inferSelect>()
		if (allProofIntentIds.length > 0) {
			const intents = await db
				.select()
				.from(paymentIntents)
				.where(inArray(paymentIntents.id, allProofIntentIds))
			for (const intent of intents) intentById.set(intent.id, intent)
		}

		return {
			items: rows.map(r => {
				const candidates = proofCandidatesByStatementId.get(r.statement.id) ?? []
				const bankProofs: AdminPostpaidBankProofView[] = candidates.map(candidate => {
					const intent = intentById.get(candidate.paymentIntentId) ?? null
					const summary = externalTokenPurchaseSummary(intent)
					const meta = intent ? externalTokenPurchaseMetadata(intent) : null
					return {
						paymentIntentId: candidate.paymentIntentId,
						referenceNo: candidate.referenceNo ?? meta?.referenceNo ?? null,
						amountPhp: candidate.amountPhp,
						confirmedAt: candidate.confirmedAt,
						hasProof: summary?.hasProof ?? Boolean(meta?.proofFileObjectId),
					}
				})
				return {
					...toStatementView(r.statement),
					enpName: r.enpName,
					enpEmail: r.enpEmail,
					creditLimitTokens: r.walletLimit ?? defaultLimit,
					isDefaultLimit: r.walletLimit === null || r.walletLimit === undefined,
					bankProofs,
					actions: { markPaid: MARK_PAID_FROM_STATUSES.includes(r.statement.status) },
				}
			}),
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
		await this.liftSuspensionIfClear(row.userId, row.workspaceSubOrgId, row.billingScope)
		await this.emitBalanceSafe(row.userId, row.workspaceSubOrgId)
		return toStatementView(row)
	}

	/** Offline payment: settle without redeeming Billeroo vouchers. */
	/**
	 * Settle a statement paid offline (T-008 §3.3). `expectedStatus` is the status the admin saw;
	 * a changed status, or one that is already paid, is `CONFLICT { currentStatus }`. The
	 * `postpaid_statement_marked_paid` audit row is written in the same transaction.
	 */
	async adminMarkStatementPaid(
		statementId: string,
		actorUserId: string,
		note?: string,
		options: { expectedStatus?: PostpaidStatementStatus; actorRole?: string | null } = {}
	) {
		const now = new Date()
		const trimmedNote = note?.trim() || null
		const paid = await db.transaction(async tx => {
			const [current] = await tx
				.select()
				.from(postpaidStatements)
				.where(eq(postpaidStatements.id, statementId))
				.limit(1)
				.for("update")
			if (!current) throw new ORPCError("NOT_FOUND", { message: "Statement not found." })
			if (
				(options.expectedStatus !== undefined && current.status !== options.expectedStatus) ||
				current.status === "paid"
			) {
				throw postpaidConflict(current.status, "Statement changed — refresh and retry.")
			}
			if (!MARK_PAID_FROM_STATUSES.includes(current.status)) {
				throw new ORPCError("BAD_REQUEST", { message: `Statement is already ${current.status}.` })
			}
			const [row] = await tx
				.update(postpaidStatements)
				.set({
					status: "paid",
					amountPaidPhp: current.amountPhp,
					paidAt: current.paidAt ?? now,
					issuedAt: current.issuedAt ?? now,
					updatedAt: now,
				})
				.where(
					and(eq(postpaidStatements.id, statementId), eq(postpaidStatements.status, current.status))
				)
				.returning()
			if (!row) throw postpaidConflict(current.status, "Statement changed — refresh and retry.")
			if (row.paymentIntentId) {
				await tx
					.update(paymentIntents)
					.set({ status: "cancelled", updatedAt: now })
					.where(
						and(
							eq(paymentIntents.id, row.paymentIntentId),
							inArray(paymentIntents.status, ["pending", "processing"])
						)
					)
			}
			await tx.insert(auditEvents).values({
				actorUserId,
				subOrgId: null,
				eventType: "postpaid_statement_marked_paid",
				targetTable: "postpaid_statements",
				targetId: statementId,
				payload: {
					actorRole: options.actorRole ?? null,
					before: {
						status: current.status,
						amountPaidPhp: current.amountPaidPhp,
						paidAt: current.paidAt?.toISOString() ?? null,
					},
					after: {
						status: row.status,
						amountPaidPhp: row.amountPaidPhp,
						paidAt: row.paidAt?.toISOString() ?? null,
					},
					note: trimmedNote,
				},
			})
			return row
		})
		await this.liftSuspensionIfClear(paid.userId, paid.workspaceSubOrgId, paid.billingScope)
		await this.finalizeSettlement(paid, {
			settlement: "manual",
			markedPaidBy: actorUserId,
			note: trimmedNote,
		})
		return toStatementView(await this.requireStatement(statementId))
	}

	/**
	 * ENP pays an issued statement by bank transfer. Cancels an unpaid Billeroo invoice for
	 * the same statement so the amount is collected once.
	 */
	async startBankTransfer(
		ctx: QlegalSessionContext,
		statementId: string
	): Promise<TokenPurchaseStatus> {
		if (!ctx.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const statement = await this.requirePayableStatement(ctx, statementId)
		if (statement.status !== "issued" && statement.status !== "overdue") {
			throw new ORPCError("BAD_REQUEST", { message: "This statement is not waiting for payment" })
		}
		const remainingPhp = statementAmountRemainingPhp(statement)
		if (remainingPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "This statement is already fully paid" })
		}

		if (statement.paymentIntentId) {
			const [intent] = await db
				.select()
				.from(paymentIntents)
				.where(eq(paymentIntents.id, statement.paymentIntentId))
				.limit(1)
			if (
				intent &&
				intent.provider === "external" &&
				(intent.status === "pending" || intent.status === "processing")
			) {
				// In-flight transfers stay reachable even when the platform payment toggle is off.
				return this.bankTransferStatus(intent, statement.usageTokens, remainingPhp)
			}
			if (intent && (intent.status === "pending" || intent.status === "processing")) {
				await db
					.update(paymentIntents)
					.set({ status: "cancelled", updatedAt: new Date() })
					.where(eq(paymentIntents.id, intent.id))
			}
		}

		await assertPostpaidStatementPaymentEnabled()

		const now = new Date()
		const [created] = await db
			.insert(paymentIntents)
			.values({
				userId: statement.userId,
				amount: remainingPhp,
				currency: "PHP",
				status: "pending",
				description: `Postpaid Qredit statement · ${postpaidPeriodLabel(statement.periodStart)}`,
				purpose: "postpaid_statement",
				provider: "external",
				metadata: {
					postpaidStatementId: statement.id,
					workspaceSubOrgId: statement.workspaceSubOrgId,
					tokensToCredit: statement.usageTokens,
					paymentBrandLabel: "Bank transfer to Quanby",
					statementAmountPhp: statement.amountPhp,
					amountPaidPhp: statementAmountPaidPhp(statement),
				},
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!created)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not start the bank transfer" })

		await db
			.update(postpaidStatements)
			.set({
				paymentIntentId: created.id,
				billerooInvoiceReference: null,
				metadata: {
					...(statement.metadata ?? {}),
					collection: "bank_transfer",
					replacedBillerooInvoice: statement.billerooInvoiceReference,
				},
				updatedAt: now,
			})
			.where(eq(postpaidStatements.id, statement.id))

		return this.bankTransferStatus(created, statement.usageTokens, remainingPhp)
	}

	/**
	 * Superadmin recorded pesos from a bank-transfer proof. Partial payments leave the statement
	 * open; only a full payoff marks it paid and settled (without Billeroo vouchers).
	 */
	async settleExternalBankPayment(
		paymentIntentId: string,
		actorUserId: string,
		amountReceivedPhp: number
	): Promise<void> {
		const received = Math.floor(Number(amountReceivedPhp) || 0)
		if (received < 1) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enter the amount received from the bank transfer",
			})
		}

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, paymentIntentId))
			.limit(1)
		const referenceNo =
			intent && typeof intent.metadata === "object" && intent.metadata
				? ((intent.metadata as { referenceNo?: unknown }).referenceNo ?? null)
				: null
		const now = new Date()

		const applied = await db.transaction(async tx => {
			const [statement] = await tx
				.select()
				.from(postpaidStatements)
				.where(eq(postpaidStatements.paymentIntentId, paymentIntentId))
				.for("update")
				.limit(1)
			if (!statement) {
				throw new ORPCError("NOT_FOUND", {
					message: "Postpaid statement not found for this transfer",
				})
			}
			if (statement.status !== "issued" && statement.status !== "overdue") {
				throw new ORPCError("BAD_REQUEST", {
					message: "This statement is not waiting for payment",
				})
			}

			const remainingBefore = statementAmountRemainingPhp(statement)
			if (received > remainingBefore) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Amount cannot exceed the remaining balance of ₱${remainingBefore.toLocaleString("en-PH")}`,
				})
			}

			const paidSoFar = statementAmountPaidPhp(statement) + received
			const fullyPaid = paidSoFar >= statement.amountPhp
			const priorMeta =
				statement.metadata && typeof statement.metadata === "object" ? statement.metadata : {}
			const priorPayments = Array.isArray((priorMeta as { bankPayments?: unknown }).bankPayments)
				? ((priorMeta as { bankPayments: PostpaidBankPaymentLog[] }).bankPayments ?? [])
				: []
			const paymentLog: PostpaidBankPaymentLog = {
				paymentIntentId,
				amountPhp: received,
				referenceNo: typeof referenceNo === "string" ? referenceNo : null,
				confirmedAt: now.toISOString(),
				confirmedByUserId: actorUserId,
			}

			const [updated] = await tx
				.update(postpaidStatements)
				.set({
					amountPaidPhp: paidSoFar,
					paymentIntentId: fullyPaid ? paymentIntentId : null,
					metadata: {
						...priorMeta,
						bankPayments: [...priorPayments, paymentLog],
					},
					updatedAt: now,
				})
				.where(
					and(
						eq(postpaidStatements.id, statement.id),
						inArray(postpaidStatements.status, ["issued", "overdue"])
					)
				)
				.returning()
			if (!updated) {
				throw new ORPCError("CONFLICT", { message: "Could not update this statement payment" })
			}
			return { updated, fullyPaid }
		})

		if (!applied.fullyPaid) {
			try {
				this.events.emitToUser(applied.updated.userId, "postpaid:statement-updated", {
					statement: toStatementView(applied.updated),
				})
			} catch (e) {
				this.log.warn(`postpaid socket notify failed: ${errorMessage(e)}`)
			}
			await this.emitBalanceSafe(applied.updated.userId, applied.updated.workspaceSubOrgId)
			return
		}

		const paid = await this.markStatementPaid(applied.updated, now)
		if (!paid) return
		await this.finalizeSettlement(paid, {
			settlement: "external",
			confirmedByUserId: actorUserId,
			amountReceivedPhp: received,
		})
	}

	private bankTransferStatus(
		intent: typeof paymentIntents.$inferSelect,
		usageTokens: number,
		amountPhpOverride?: number
	): TokenPurchaseStatus {
		const amountPhp = amountPhpOverride ?? Math.max(0, Math.floor(Number(intent.amount) || 0))
		return {
			paymentIntentId: intent.id,
			status: intent.status,
			paid: intent.status === "succeeded",
			amountPhp,
			tokensToCredit: usageTokens,
			checkoutUrl: null,
			selectedPaymentBrand: "Bank transfer to Quanby",
			externalPayment: externalTokenPurchaseSummary(intent),
		}
	}

	async adminLiftSuspension(
		userId: string,
		workspaceSubOrgId: string
	): Promise<{ lifted: boolean }> {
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

	/** `creditLimitTokens: null` puts the wallet back on the platform default. */
	async adminSetCreditLimit(input: {
		userId: string
		workspaceSubOrgId: string
		creditLimitTokens: number | null
	}): Promise<{ creditLimitTokens: number; isDefaultLimit: boolean }> {
		const updated = await db
			.update(clientTokenWallets)
			.set({ postpaidCreditLimitTokens: input.creditLimitTokens, updatedAt: new Date() })
			.where(
				and(
					eq(clientTokenWallets.userId, input.userId),
					eq(clientTokenWallets.workspaceSubOrgId, input.workspaceSubOrgId)
				)
			)
			.returning({ userId: clientTokenWallets.userId })
		if (updated.length === 0) throw new ORPCError("NOT_FOUND", { message: "Wallet not found." })
		await this.emitBalanceSafe(input.userId, input.workspaceSubOrgId)
		const status = await loadPostpaidWalletStatus(input.userId, input.workspaceSubOrgId)
		return { creditLimitTokens: status.creditLimitTokens, isDefaultLimit: !status.hasCustomLimit }
	}

	async getDefaultCreditLimit(): Promise<{ creditLimitTokens: number }> {
		return { creditLimitTokens: await loadPostpaidDefaultCreditLimitTokens() }
	}

	async setDefaultCreditLimit(
		creditLimitTokens: number,
		actorUserId: string
	): Promise<{ creditLimitTokens: number }> {
		const now = new Date()
		await db
			.insert(platformModuleFlags)
			.values({
				id: PLATFORM_MODULE_FLAGS_ROW_ID,
				postpaidDefaultCreditLimitTokens: creditLimitTokens,
				updatedByUserId: actorUserId,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: platformModuleFlags.id,
				set: {
					postpaidDefaultCreditLimitTokens: creditLimitTokens,
					updatedByUserId: actorUserId,
					updatedAt: now,
				},
			})
		this.log.log(`Postpaid default credit limit set to ${creditLimitTokens} by ${actorUserId}`)
		return { creditLimitTokens }
	}

	/**
	 * Claim and send the 80% warning once per crossing; clear the claim when usage drops back
	 * below 80% (statement paid, limit raised) so the next crossing warns again.
	 */
	async syncPostpaidLimitWarning(
		userId: string,
		workspaceSubOrgId: string,
		status: PostpaidWalletStatus
	): Promise<void> {
		const walletWhere = and(
			eq(clientTokenWallets.userId, userId),
			eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
		)
		if (!status.active || !status.nearLimit) {
			if (status.limitWarnedAt && !status.nearLimit) {
				await db
					.update(clientTokenWallets)
					.set({ postpaidLimitWarnedAt: null })
					.where(and(walletWhere, isNotNull(clientTokenWallets.postpaidLimitWarnedAt)))
			}
			return
		}
		if (status.limitWarnedAt) return
		const claimed = await db
			.update(clientTokenWallets)
			.set({ postpaidLimitWarnedAt: new Date() })
			.where(and(walletWhere, isNull(clientTokenWallets.postpaidLimitWarnedAt)))
			.returning({ userId: clientTokenWallets.userId })
		if (claimed.length === 0) return

		const payload = {
			creditLimitTokens: status.creditLimitTokens,
			outstandingTokens: status.outstandingTokens,
			remainingTokens: status.remainingTokens,
		}
		try {
			this.events.emitToUser(userId, "postpaid:limit-warning", payload)
		} catch (e) {
			this.log.warn(`postpaid limit socket notify failed: ${errorMessage(e)}`)
		}
		try {
			const [user] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, userId))
				.limit(1)
			if (!user?.email) return
			await this.email.sendTransactional(user.email, "postpaid_limit_warning", {
				name: user.name,
				limitTokens: String(status.creditLimitTokens),
				outstandingTokens: String(status.outstandingTokens),
				remainingTokens: String(status.remainingTokens),
				usageUrl: `${publicAppUrl()}/tokens/usage`,
			})
		} catch (e) {
			this.log.warn(
				`postpaid email postpaid_limit_warning failed user=${userId}: ${errorMessage(e)}`
			)
		}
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

	/**
	 * Statement the caller may pay.
	 * Personal: ENP owns the statement.
	 * Firm: only the firm owner (`sub_org_admin`) may pay; member ENPs cannot.
	 */
	private async requirePayableStatement(
		ctx: QlegalSessionContext,
		statementId: string
	): Promise<StatementRow> {
		const statement = await this.requireStatement(statementId)
		if (statement.billingScope === "firm") {
			const { loadWorkspaceBillingInfo } = await import("./lib/firm-postpaid")
			const info = await loadWorkspaceBillingInfo(statement.workspaceSubOrgId)
			if (!info || info.kind !== "firm" || info.ownerId !== ctx.userId) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the firm admin can pay this firm Qredit statement.",
				})
			}
			return statement
		}
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		if (statement.userId !== ctx.userId || statement.workspaceSubOrgId !== workspaceSubOrgId) {
			throw new ORPCError("NOT_FOUND", { message: "Statement not found" })
		}
		return statement
	}

	// ---------------------------------------------------------------------------
	// ENP views
	// ---------------------------------------------------------------------------

	private async statementWithExternalPayment(row: StatementRow): Promise<PostpaidStatementView> {
		const view = toStatementView(row)
		if (!row.paymentIntentId) return view
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, row.paymentIntentId))
			.limit(1)
		const intentActive =
			intent &&
			(intent.status === "pending" || intent.status === "processing") &&
			Boolean(externalTokenPurchaseSummary(intent))
		if (!intentActive) {
			// Reaper / waive / admin paths may leave a cancelled intent linked; clear so the ENP
			// sees Pay by bank transfer instead of a dead proof form.
			await db
				.update(postpaidStatements)
				.set({ paymentIntentId: null, updatedAt: new Date() })
				.where(
					and(
						eq(postpaidStatements.id, row.id),
						eq(postpaidStatements.paymentIntentId, row.paymentIntentId)
					)
				)
			return view
		}
		return {
			...view,
			paymentIntentId: row.paymentIntentId,
			externalPayment: externalTokenPurchaseSummary(intent),
		}
	}

	private async workspaceFromCtx(ctx: QlegalSessionContext): Promise<string> {
		if (ctx.activeSubOrgId?.trim()) return ctx.activeSubOrgId.trim()
		return this.personalWorkspaceForUser(ctx.userId)
	}

	/** Personal wallet used by ENP self-serve View usage (no active firm workspace). */
	private async personalWorkspaceForUser(userId: string): Promise<string> {
		const { ensureClientPersonalSubOrgId } = await import("@/common/session/resolve-user-workspace")
		return ensureClientPersonalSubOrgId(userId)
	}

	async getSummary(ctx: QlegalSessionContext) {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const now = new Date()
		const { periodStart, periodEnd } = postpaidPeriodContaining(now)
		const { loadWorkspaceBillingInfo, loadFirmPostpaidHeadroom } =
			await import("./lib/firm-postpaid")
		const wsInfo = await loadWorkspaceBillingInfo(workspaceSubOrgId)
		const isFirmWorkspace = wsInfo?.kind === "firm"
		const isFirmAdmin = Boolean(isFirmWorkspace && wsInfo?.ownerId === ctx.userId)

		if (isFirmWorkspace) {
			const [
				firmHeadroom,
				status,
				[openStatement],
				pendingReloadRequest,
				statementPaymentsEnabled,
			] = await Promise.all([
				loadFirmPostpaidHeadroom(db, workspaceSubOrgId),
				loadPostpaidWalletStatus(ctx.userId, workspaceSubOrgId),
				db
					.select()
					.from(postpaidStatements)
					.where(
						and(
							eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId),
							eq(postpaidStatements.billingScope, "firm"),
							inArray(postpaidStatements.status, OPEN_STATUSES)
						)
					)
					.orderBy(desc(postpaidStatements.periodStart))
					.limit(1),
				this.findPendingReloadRequest(
					isFirmAdmin ? ctx.userId : (wsInfo?.ownerId ?? ctx.userId),
					workspaceSubOrgId
				),
				isPostpaidStatementPaymentEnabled(),
			])
			const unbilledTokens = isFirmAdmin ? firmHeadroom.unbilledTokens : status.unbilledTokens
			const unbilledAmounts = computePostpaidStatementAmounts(unbilledTokens)
			const suspended = isFirmAdmin ? openStatement?.status === "overdue" : status.suspended
			return {
				enabled: status.moduleEnabled && (status.isEnp || isFirmAdmin),
				active: isFirmAdmin ? status.moduleEnabled && !suspended : status.active,
				statementPaymentsEnabled,
				billingScope: "firm" as const,
				canPayOpenStatement: isFirmAdmin,
				suspended,
				suspendedAt: iso(
					isFirmAdmin
						? openStatement?.status === "overdue"
							? openStatement.updatedAt
							: null
						: status.suspendedAt
				),
				unbilledTokens,
				unbilledPhp: unbilledAmounts.subtotalPhp,
				unbilledVatPhp: unbilledAmounts.vatPhp,
				unbilledTotalPhp: unbilledAmounts.amountPhp,
				currentPeriodStart: periodStart.toISOString(),
				currentPeriodEnd: periodEnd.toISOString(),
				currentPeriodLabel: postpaidPeriodLabel(periodStart),
				dueDayOfMonth: env.POSTPAID_DUE_DAY_OF_MONTH,
				openStatement: openStatement
					? await this.statementWithExternalPayment(await this.ensureStatementVat(openStatement))
					: null,
				creditLimitTokens: firmHeadroom.creditLimitTokens,
				outstandingTokens: firmHeadroom.outstandingTokens,
				remainingTokens: firmHeadroom.remainingTokens,
				nearLimit: firmHeadroom.nearLimit,
				pendingReloadRequest:
					isFirmAdmin && pendingReloadRequest
						? toReloadRequestView(pendingReloadRequest)
						: isFirmAdmin
							? null
							: null,
			}
		}

		const [status, [openStatement], pendingReloadRequest, statementPaymentsEnabled] =
			await Promise.all([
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
				this.findPendingReloadRequest(ctx.userId, workspaceSubOrgId),
				isPostpaidStatementPaymentEnabled(),
			])
		const unbilledAmounts = computePostpaidStatementAmounts(status.unbilledTokens)
		return {
			enabled: status.moduleEnabled && status.isEnp,
			active: status.active,
			statementPaymentsEnabled,
			billingScope: "personal" as const,
			canPayOpenStatement: true,
			suspended: status.suspended,
			suspendedAt: iso(status.suspendedAt),
			unbilledTokens: status.unbilledTokens,
			unbilledPhp: unbilledAmounts.subtotalPhp,
			unbilledVatPhp: unbilledAmounts.vatPhp,
			unbilledTotalPhp: unbilledAmounts.amountPhp,
			currentPeriodStart: periodStart.toISOString(),
			currentPeriodEnd: periodEnd.toISOString(),
			currentPeriodLabel: postpaidPeriodLabel(periodStart),
			dueDayOfMonth: env.POSTPAID_DUE_DAY_OF_MONTH,
			openStatement: openStatement
				? await this.statementWithExternalPayment(await this.ensureStatementVat(openStatement))
				: null,
			creditLimitTokens: status.creditLimitTokens,
			outstandingTokens: status.outstandingTokens,
			remainingTokens: status.remainingTokens,
			nearLimit: status.nearLimit,
			pendingReloadRequest: pendingReloadRequest ? toReloadRequestView(pendingReloadRequest) : null,
		}
	}

	async listStatements(ctx: QlegalSessionContext, input: { limit: number; offset: number }) {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const { loadWorkspaceBillingInfo } = await import("./lib/firm-postpaid")
		const info = await loadWorkspaceBillingInfo(workspaceSubOrgId)
		if (info?.kind === "firm" && info.ownerId) {
			// Firm workspace: statements are always owned by the firm admin.
			return this.listStatementsForWallet(info.ownerId, workspaceSubOrgId, input)
		}
		return this.listStatementsForWallet(ctx.userId, workspaceSubOrgId, input)
	}

	/**
	 * Accounting/admin: periods for an ENP — personal wallet plus firm statements where
	 * this ENP contributed usage (metadata.byEnp / ledger).
	 */
	async adminListEnpPeriods(input: { userId: string; limit: number; offset: number }) {
		const personalWorkspaceId = await this.personalWorkspaceForUser(input.userId)
		const window = { limit: input.limit + input.offset, offset: 0 }
		const personal = await this.listStatementsForWallet(
			input.userId,
			personalWorkspaceId,
			window
		)
		const { firmSubOrgIdForEnpUser } = await import("@/modules/v1/sub-orgs/lib/firm-scope")
		const firmId = await firmSubOrgIdForEnpUser(input.userId)
		if (!firmId) {
			return {
				items: personal.items.slice(input.offset, input.offset + input.limit),
				periods: personal.periods.slice(input.offset, input.offset + input.limit),
				total: personal.total,
			}
		}

		const firm = await this.listFirmStatementsForEnpMember(input.userId, firmId, window)
		const items = [...personal.items, ...firm.items]
			.toSorted((a, b) => Date.parse(b.periodStart) - Date.parse(a.periodStart))
			.slice(input.offset, input.offset + input.limit)
		const periods = [...personal.periods, ...firm.periods]
			.toSorted((a, b) => Date.parse(b.periodStart) - Date.parse(a.periodStart))
			.slice(input.offset, input.offset + input.limit)
		return {
			items,
			periods,
			total: personal.total + firm.total,
		}
	}

	/**
	 * Firm-scope statements that include this ENP's postpaid usage, with amounts set to
	 * the ENP's share (not the full firm invoice).
	 */
	private async listFirmStatementsForEnpMember(
		enpUserId: string,
		firmWorkspaceId: string,
		input: { limit: number; offset: number }
	) {
		const byEnpProbe = JSON.stringify([{ userId: enpUserId }])
		const contributed = sql`(
			exists (
				select 1 from ${clientTokenLedger} ctl
				where ctl.postpaid_statement_id = ${postpaidStatements.id}
				and ctl.user_id = ${enpUserId}
				and ctl.postpaid_tokens > 0
			)
			or coalesce(${postpaidStatements.metadata} -> 'byEnp', '[]'::jsonb)
				@> cast(${byEnpProbe} as jsonb)
		)`
		const where = and(
			eq(postpaidStatements.workspaceSubOrgId, firmWorkspaceId),
			eq(postpaidStatements.billingScope, "firm"),
			contributed
		)
		const [rows, [totalRow], freeMonths] = await Promise.all([
			db
				.select()
				.from(postpaidStatements)
				.where(where)
				.orderBy(desc(postpaidStatements.periodStart))
				.limit(input.limit)
				.offset(input.offset),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(postpaidStatements)
				.where(where),
			this.loadFreeUsageMonths(enpUserId, firmWorkspaceId, input.limit + input.offset),
		])
		const repaired = await Promise.all(rows.map(row => this.ensureStatementVat(row)))
		const { loadFirmStatementEnpBreakdown } = await import("./lib/firm-postpaid")
		const items = await Promise.all(
			repaired.map(async row => {
				const view = toStatementView(row)
				const fromMeta = view.byEnp?.find(e => e.userId === enpUserId)?.usageTokens
				const breakdown = await loadFirmStatementEnpBreakdown(row.id)
				const fromLedger = breakdown.find(e => e.userId === enpUserId)?.usageTokens ?? 0
				const enpTokens = Math.max(0, Math.floor(fromMeta ?? fromLedger))
				const amounts = computePostpaidStatementAmounts(enpTokens)
				return {
					...view,
					usageTokens: enpTokens,
					subtotalPhp: amounts.subtotalPhp,
					vatPhp: amounts.vatPhp,
					amountPhp: amounts.amountPhp,
					amountRemainingPhp: Math.max(0, amounts.amountPhp - view.amountPaidPhp),
				}
			})
		)
		const statementMonthKeys = new Set(
			items.map(s => postpaidPeriodMonthKey(new Date(s.periodStart)))
		)
		const statementPeriods = items.map(s => ({
			kind: "statement" as const,
			id: s.id,
			periodStart: s.periodStart,
			periodEnd: s.periodEnd,
			periodLabel: s.periodLabel,
			amountPhp: s.amountPhp,
			billingScope: "firm" as const,
		}))
		const usagePeriods = freeMonths
			.filter(m => !statementMonthKeys.has(m.periodKey))
			.map(m => ({
				kind: "usage" as const,
				id: m.periodKey,
				periodStart: m.periodStart.toISOString(),
				periodEnd: m.periodEnd.toISOString(),
				periodLabel: postpaidPeriodLabel(m.periodStart),
				amountPhp: null as number | null,
				freeTokens: m.freeTokens,
				billingScope: "firm" as const,
			}))
		const periods = [...statementPeriods, ...usagePeriods]
			.toSorted((a, b) => Date.parse(b.periodStart) - Date.parse(a.periodStart))
			.slice(0, input.limit)
		return { items, periods, total: totalRow?.n ?? 0 }
	}

	private async listStatementsForWallet(
		userId: string,
		workspaceSubOrgId: string,
		input: { limit: number; offset: number }
	) {
		const where = and(
			eq(postpaidStatements.userId, userId),
			eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId)
		)
		const [rows, [totalRow], freeMonths] = await Promise.all([
			db
				.select()
				.from(postpaidStatements)
				.where(where)
				.orderBy(desc(postpaidStatements.periodStart))
				.limit(input.limit)
				.offset(input.offset),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(postpaidStatements)
				.where(where),
			this.loadFreeUsageMonths(userId, workspaceSubOrgId, input.limit + input.offset),
		])
		const repaired = await Promise.all(rows.map(row => this.ensureStatementVat(row)))
		const items = repaired.map(toStatementView)
		const statementMonthKeys = new Set(
			items.map(s => postpaidPeriodMonthKey(new Date(s.periodStart)))
		)
		const statementPeriods = items.map(s => ({
			kind: "statement" as const,
			id: s.id,
			periodStart: s.periodStart,
			periodEnd: s.periodEnd,
			periodLabel: s.periodLabel,
			amountPhp: s.amountPhp,
			billingScope: (s.billingScope === "firm" ? "firm" : "personal") as "personal" | "firm",
		}))
		const usagePeriods = freeMonths
			.filter(m => !statementMonthKeys.has(m.periodKey))
			.map(m => ({
				kind: "usage" as const,
				id: m.periodKey,
				periodStart: m.periodStart.toISOString(),
				periodEnd: m.periodEnd.toISOString(),
				periodLabel: postpaidPeriodLabel(m.periodStart),
				amountPhp: null as number | null,
				freeTokens: m.freeTokens,
				billingScope: "personal" as const,
			}))
		const periods = [...statementPeriods, ...usagePeriods]
			.toSorted((a, b) => Date.parse(b.periodStart) - Date.parse(a.periodStart))
			.slice(0, input.limit)
		return { items, periods, total: totalRow?.n ?? 0 }
	}

	/** Manila months with free/bonus-covered charge activity and no statement attachment. */
	private async loadFreeUsageMonths(userId: string, workspaceSubOrgId: string, limit: number) {
		const freeCoverSql = sql`coalesce((${clientTokenLedger.metadata}->>'debitedFromBalance')::int, 0)`
		const monthKeySql = sql<string>`to_char((${qreditUsageBillableAtCorrelated}) AT TIME ZONE 'Asia/Manila', 'YYYY-MM')`
		const rows = await db
			.select({
				periodKey: monthKeySql,
				freeTokens: sql<number>`coalesce(sum(greatest(abs(${clientTokenLedger.amountTokens}) - ${clientTokenLedger.postpaidTokens}, 0)), 0)::int`,
			})
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, userId),
					eq(clientTokenLedger.workspaceSubOrgId, workspaceSubOrgId),
					isNull(clientTokenLedger.postpaidStatementId),
					lt(clientTokenLedger.amountTokens, 0),
					inArray(clientTokenLedger.entryType, [...POSTPAID_USAGE_CHARGE_TYPES]),
					sql`${freeCoverSql} > 0`
				)
			)
			.groupBy(monthKeySql)
			.orderBy(
				sql`to_char((${qreditUsageBillableAtCorrelated}) AT TIME ZONE 'Asia/Manila', 'YYYY-MM') desc`
			)
			.limit(Math.max(1, limit))

		return rows
			.map(row => {
				const periodKey = String(row.periodKey ?? "")
				const period = periodFromMonthKey(periodKey)
				const freeTokens = Number(row.freeTokens) || 0
				if (!period || freeTokens <= 0) return null
				return {
					periodKey,
					periodStart: period.periodStart,
					periodEnd: period.periodEnd,
					freeTokens,
				}
			})
			.filter((row): row is NonNullable<typeof row> => row !== null)
	}

	/**
	 * Open statements missing 12% VAT (classic net-only or incomplete subtotal/vat
	 * backfill) get amounts recomputed and persisted. Paid/settled rows are left alone.
	 */
	private async ensureStatementVat(statement: StatementRow): Promise<StatementRow> {
		if (!isLegacyNetOnlyPostpaidStatement(statement)) return statement
		const amounts = withPriorPeriodCarryover(
			computePostpaidStatementAmounts(statement.usageTokens),
			statement.metadata
		)
		const now = new Date()
		const [updated] = await db
			.update(postpaidStatements)
			.set({
				subtotalPhp: amounts.subtotalPhp,
				vatPhp: amounts.vatPhp,
				amountPhp: amounts.amountPhp,
				updatedAt: now,
			})
			.where(
				and(
					eq(postpaidStatements.id, statement.id),
					eq(postpaidStatements.vatPhp, 0),
					eq(postpaidStatements.amountPhp, statement.amountPhp),
					inArray(postpaidStatements.status, ["pending_issue", "issued", "overdue"])
				)
			)
			.returning()
		return updated ?? { ...statement, ...amounts, updatedAt: now }
	}

	private async loadOwnStatement(ctx: QlegalSessionContext, statementId: string) {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		return this.loadStatementForWallet(ctx.userId, workspaceSubOrgId, statementId)
	}

	private async loadStatementForWallet(
		userId: string,
		workspaceSubOrgId: string,
		statementId: string
	) {
		const [byOwner] = await db
			.select()
			.from(postpaidStatements)
			.where(
				and(
					eq(postpaidStatements.id, statementId),
					eq(postpaidStatements.userId, userId),
					eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId)
				)
			)
			.limit(1)
		if (byOwner) {
			return { statement: await this.ensureStatementVat(byOwner), workspaceSubOrgId }
		}

		// Firm ENP may view the firm statement for their firm workspace (read-only).
		const [firmStmt] = await db
			.select()
			.from(postpaidStatements)
			.where(
				and(
					eq(postpaidStatements.id, statementId),
					eq(postpaidStatements.workspaceSubOrgId, workspaceSubOrgId),
					eq(postpaidStatements.billingScope, "firm")
				)
			)
			.limit(1)
		if (!firmStmt) throw new ORPCError("NOT_FOUND", { message: "Statement not found." })
		const { loadWorkspaceBillingInfo, listFirmEnpUserIds } = await import("./lib/firm-postpaid")
		const info = await loadWorkspaceBillingInfo(workspaceSubOrgId)
		if (!info || info.kind !== "firm") {
			throw new ORPCError("NOT_FOUND", { message: "Statement not found." })
		}
		if (info.ownerId !== userId) {
			const members = await listFirmEnpUserIds(workspaceSubOrgId)
			if (!members.includes(userId)) {
				throw new ORPCError("NOT_FOUND", { message: "Statement not found." })
			}
		}
		return { statement: await this.ensureStatementVat(firmStmt), workspaceSubOrgId }
	}

	/**
	 * Charge rows for usage: postpaid billable and/or free/bonus-covered.
	 * `scope` selects statement lines, current open month, or a free-only month key.
	 * Pass `userId: null` for firm-admin firm bills (all member ENPs).
	 * Pass multiple workspace ids to union personal + firm unbilled for admin ENP views.
	 */
	private usageWhere(
		userId: string | null,
		workspaceSubOrgId: string | readonly string[],
		scope:
			| { kind: "statement"; statementId: string; periodStart: Date; periodEnd: Date }
			| { kind: "current"; periodStart: Date; periodEnd: Date }
			| { kind: "usage"; periodStart: Date; periodEnd: Date }
	) {
		const workspaceIds = (
			Array.isArray(workspaceSubOrgId) ? workspaceSubOrgId : [workspaceSubOrgId]
		).filter(id => Boolean(id?.trim()))
		const workspaceFilter =
			workspaceIds.length === 1
				? eq(clientTokenLedger.workspaceSubOrgId, workspaceIds[0]!)
				: inArray(clientTokenLedger.workspaceSubOrgId, workspaceIds)
		const base = and(
			userId ? eq(clientTokenLedger.userId, userId) : undefined,
			workspaceFilter,
			lt(clientTokenLedger.amountTokens, 0),
			inArray(clientTokenLedger.entryType, [...POSTPAID_USAGE_CHARGE_TYPES])
		)
		const freeCovered = sql`coalesce((${clientTokenLedger.metadata}->>'debitedFromBalance')::int, 0) > 0`
		const postpaidOrFree = or(gt(clientTokenLedger.postpaidTokens, 0), freeCovered)

		const inBillablePeriod = and(
			gte(qreditUsageBillableAtCorrelated, scope.periodStart),
			lt(qreditUsageBillableAtCorrelated, scope.periodEnd)
		)

		if (scope.kind === "statement") {
			// Keep approved waived rows attached to this statement even when postpaid_tokens is 0.
			const approvedWaive = sql`exists (
				select 1 from ${postpaidWaiveRequests} w
				where w.ledger_entry_id = ${clientTokenLedger.id}
				and w.status = 'approved'
			)`
			return and(
				base,
				or(
					and(
						eq(clientTokenLedger.postpaidStatementId, scope.statementId),
						or(postpaidOrFree, approvedWaive)
					),
					and(isNull(clientTokenLedger.postpaidStatementId), freeCovered, inBillablePeriod)
				)
			)
		}

		if (scope.kind === "usage") {
			return and(base, isNull(clientTokenLedger.postpaidStatementId), freeCovered, inBillablePeriod)
		}

		// Current: unbilled postpaid + free cover + active waive rows in the current Manila month only.
		const activeWaive = sql`exists (
			select 1 from ${postpaidWaiveRequests} w
			where w.ledger_entry_id = ${clientTokenLedger.id}
			and w.status in ('pending', 'approved')
		)`
		return and(
			base,
			isNull(clientTokenLedger.postpaidStatementId),
			inBillablePeriod,
			or(gt(clientTokenLedger.postpaidTokens, 0), freeCovered, activeWaive)
		)
	}

	private async loadUsageRows(
		where: ReturnType<typeof and>,
		page?: { cursor?: string | null; limit: number },
		opts?: {
			/** When listing a statement period, pass it for canRequestWaive. */
			statement?: StatementRow | null
			/** Free-only months never allow waive requests. */
			allowWaiveRequests?: boolean
		}
	) {
		const cursorDate = page?.cursor ? new Date(page.cursor) : null
		const query = db
			.select({
				id: clientTokenLedger.id,
				createdAt: clientTokenLedger.createdAt,
				entryType: clientTokenLedger.entryType,
				amountTokens: clientTokenLedger.amountTokens,
				postpaidTokens: clientTokenLedger.postpaidTokens,
				postpaidStatementId: clientTokenLedger.postpaidStatementId,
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
		const waiveByLedger = await this.loadWaivesByLedgerIds(rows.map(r => r.id))
		const allowWaive = opts?.allowWaiveRequests !== false
		const statement = opts?.statement ?? null
		const items: PostpaidUsageItem[] = rows.map(r => {
			const total = Math.abs(r.amountTokens)
			const waive = pickWaiveForLedger(waiveByLedger.get(r.id) ?? [])
			const waivedTokens = waive?.status === "approved" ? waive.requestedTokens : 0
			const coveredByBalanceTokens = Math.max(0, total - r.postpaidTokens - waivedTokens)
			const matchesStatement =
				statement !== null && statement !== undefined && statement.id === r.postpaidStatementId
			const eligibility = evaluatePostpaidWaiveEligibility({
				ownsLedger: true,
				postpaidTokens: r.postpaidTokens,
				postpaidStatementId: r.postpaidStatementId,
				statementStatus: matchesStatement ? statement.status : null,
				statementAmountPaidPhp: matchesStatement ? statementAmountPaidPhp(statement) : 0,
				waiveStatus: waive?.status ?? null,
				billableAt: r.appointmentScheduledAt ?? r.createdAt,
			})
			// Unbilled rows: statementStatus stays null and eligibility already allows them.
			// Statement-attached rows need the parent statement; if we only have statement when
			// listing that statement, match above. For current period, postpaidStatementId is null.
			const canRequestWaive =
				allowWaive &&
				(r.postpaidStatementId === null ||
					r.postpaidStatementId === undefined ||
					matchesStatement) &&
				eligibility.canRequestWaive
			return {
				id: r.id,
				createdAt: r.createdAt.toISOString(),
				entryType: r.entryType,
				chargeLabel: postpaidChargeLabel(r.entryType),
				totalTokens: total,
				postpaidTokens: r.postpaidTokens,
				coveredByBalanceTokens,
				postpaidPhp: r.postpaidTokens * TOKEN_PHP_PER_TOKEN,
				appointmentId: r.appointmentId,
				appointmentTitle: r.appointmentTitle ?? null,
				appointmentScheduledAt: iso(r.appointmentScheduledAt),
				clientName: r.clientName ?? null,
				waiveStatus: waive?.status ?? null,
				waiveRequestId: waive?.id ?? null,
				canRequestWaive,
			}
		})
		return items
	}

	private async loadWaivesByLedgerIds(
		ledgerIds: string[]
	): Promise<Map<string, WaiveRequestRow[]>> {
		const map = new Map<string, WaiveRequestRow[]>()
		if (ledgerIds.length === 0) return map
		const rows = await db
			.select()
			.from(postpaidWaiveRequests)
			.where(inArray(postpaidWaiveRequests.ledgerEntryId, ledgerIds))
			.orderBy(desc(postpaidWaiveRequests.createdAt))
		for (const row of rows) {
			const list = map.get(row.ledgerEntryId) ?? []
			list.push(row)
			map.set(row.ledgerEntryId, list)
		}
		return map
	}

	private async loadUsageSubtotals(
		where: ReturnType<typeof and>
	): Promise<PostpaidUsageSubtotal[]> {
		const rows = await db
			.select({
				entryType: clientTokenLedger.entryType,
				count: sql<number>`count(*)::int`,
				postpaidTokens: sql<number>`coalesce(sum(${clientTokenLedger.postpaidTokens}), 0)::int`,
				// Subtract approved waived tokens so forgiven debt is not counted as free cover.
				coveredByBalanceTokens: sql<number>`coalesce(sum(greatest(
					abs(${clientTokenLedger.amountTokens}) - ${clientTokenLedger.postpaidTokens}
					- coalesce((
						select w.requested_tokens from ${postpaidWaiveRequests} w
						where w.ledger_entry_id = ${clientTokenLedger.id} and w.status = 'approved'
						limit 1
					), 0),
					0
				)), 0)::int`,
			})
			.from(clientTokenLedger)
			.where(where)
			.groupBy(clientTokenLedger.entryType)
		return summarizePostpaidUsage(rows)
	}

	async listUsage(
		ctx: QlegalSessionContext,
		input: {
			statementId?: string | null
			periodKey?: string | null
			cursor?: string | null
			limit: number
		}
	) {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const { loadWorkspaceBillingInfo } = await import("./lib/firm-postpaid")
		const info = await loadWorkspaceBillingInfo(workspaceSubOrgId)
		const isFirmAdmin = Boolean(info?.kind === "firm" && info.ownerId === ctx.userId)
		return this.listUsageForWallet(ctx.userId, workspaceSubOrgId, input, {
			allowWaiveRequests: !isFirmAdmin,
			/** Firm admin sees all member ENP rows; firm ENP sees only their own. */
			firmAllMembers: isFirmAdmin,
		})
	}

	/** Accounting/admin: usage lines for an ENP's personal postpaid wallet (read-only). */
	async adminListEnpUsage(input: {
		userId: string
		statementId?: string | null
		periodKey?: string | null
		billingScope?: "personal" | "firm" | null
		cursor?: string | null
		limit: number
	}) {
		const personalWorkspaceId = await this.personalWorkspaceForUser(input.userId)
		const { firmSubOrgIdForEnpUser } = await import("@/modules/v1/sub-orgs/lib/firm-scope")
		const firmId = await firmSubOrgIdForEnpUser(input.userId)
		const billingScope = input.billingScope === "firm" ? "firm" : "personal"

		if (input.statementId) {
			try {
				const personal = await this.listUsageForWallet(
					input.userId,
					personalWorkspaceId,
					input,
					{ allowWaiveRequests: false }
				)
				return personal
			} catch (err) {
				if (!(err instanceof ORPCError) || err.code !== "NOT_FOUND" || !firmId) throw err
			}
			const firmUsage = await this.listUsageForWallet(input.userId, firmId, input, {
				allowWaiveRequests: false,
			})
			return this.withEnpShareStatementAmounts(firmUsage)
		}

		if (input.periodKey) {
			const workspaceSubOrgId =
				billingScope === "firm" && firmId ? firmId : personalWorkspaceId
			if (billingScope === "firm" && !firmId) {
				throw new ORPCError("NOT_FOUND", { message: "Firm workspace not found." })
			}
			return this.listUsageForWallet(input.userId, workspaceSubOrgId, input, {
				allowWaiveRequests: false,
			})
		}

		// This month (unbilled): union personal + firm ledger for this ENP.
		const workspaces = firmId ? [personalWorkspaceId, firmId] : [personalWorkspaceId]
		return this.listUsageForWallet(input.userId, workspaces, input, {
			allowWaiveRequests: false,
		})
	}

	/** Rewrite firm statement totals to this response's ENP-filtered postpaid share. */
	private withEnpShareStatementAmounts<
		T extends {
			statement: PostpaidStatementView | null
			totalPhp: number
			subtotals: Array<{ postpaidTokens: number }>
		},
	>(result: T): T {
		const statement = result.statement
		if (!statement || statement.billingScope !== "firm") return result
		const postpaidTokens = result.subtotals.reduce((sum, s) => sum + s.postpaidTokens, 0)
		const amounts = computePostpaidStatementAmounts(postpaidTokens)
		const amountPaidPhp = Math.min(statement.amountPaidPhp, amounts.amountPhp)
		return {
			...result,
			statement: {
				...statement,
				usageTokens: Math.max(0, Math.floor(postpaidTokens)),
				subtotalPhp: amounts.subtotalPhp,
				vatPhp: amounts.vatPhp,
				amountPhp: amounts.amountPhp,
				amountPaidPhp,
				amountRemainingPhp: Math.max(0, amounts.amountPhp - amountPaidPhp),
			},
		}
	}

	private async listUsageForWallet(
		userId: string,
		workspaceSubOrgId: string | readonly string[],
		input: {
			statementId?: string | null
			periodKey?: string | null
			cursor?: string | null
			limit: number
		},
		opts: { allowWaiveRequests: boolean; firmAllMembers?: boolean }
	) {
		let statement: StatementRow | null = null
		let periodStart: Date
		let periodEnd: Date
		let scope:
			| { kind: "statement"; statementId: string; periodStart: Date; periodEnd: Date }
			| { kind: "current"; periodStart: Date; periodEnd: Date }
			| { kind: "usage"; periodStart: Date; periodEnd: Date }
		const primaryWorkspaceId = Array.isArray(workspaceSubOrgId)
			? workspaceSubOrgId[0]!
			: workspaceSubOrgId
		let ledgerWorkspaces: string | readonly string[] = workspaceSubOrgId

		if (input.statementId) {
			const own = await this.loadStatementForWallet(
				userId,
				primaryWorkspaceId,
				input.statementId
			)
			statement = own.statement
			periodStart = statement.periodStart
			periodEnd = statement.periodEnd
			scope = {
				kind: "statement",
				statementId: statement.id,
				periodStart,
				periodEnd,
			}
			// Firm statements always live on the firm workspace id from the row.
			ledgerWorkspaces = statement.workspaceSubOrgId
		} else if (input.periodKey) {
			const period = periodFromMonthKey(input.periodKey)
			if (!period) {
				throw new ORPCError("BAD_REQUEST", { message: "Invalid usage period." })
			}
			periodStart = period.periodStart
			periodEnd = period.periodEnd
			scope = { kind: "usage", periodStart, periodEnd }
		} else {
			const current = postpaidPeriodContaining(new Date())
			periodStart = current.periodStart
			periodEnd = current.periodEnd
			scope = { kind: "current", periodStart, periodEnd }
		}

		const ledgerUserId =
			opts.firmAllMembers && statement?.billingScope === "firm"
				? null
				: opts.firmAllMembers && !input.statementId
					? null
					: userId
		const where = this.usageWhere(ledgerUserId, ledgerWorkspaces, scope)
		const allowWaiveRequests = opts.allowWaiveRequests && scope.kind !== "usage"
		const [rows, subtotals] = await Promise.all([
			this.loadUsageRows(
				where,
				{ cursor: input.cursor, limit: input.limit },
				{
					statement,
					allowWaiveRequests,
				}
			),
			this.loadUsageSubtotals(where),
		])
		const hasMore = rows.length > input.limit
		const items = hasMore ? rows.slice(0, input.limit) : rows
		const postpaidTokens = subtotals.reduce((sum, s) => sum + s.postpaidTokens, 0)
		const freeTokens = subtotals.reduce((sum, s) => sum + s.coveredByBalanceTokens, 0)
		return {
			statement: statement ? toStatementView(statement) : null,
			periodStart: periodStart.toISOString(),
			periodEnd: periodEnd.toISOString(),
			periodLabel: postpaidPeriodLabel(periodStart),
			totalTokens: postpaidTokens + freeTokens,
			totalPhp: postpaidTokens * TOKEN_PHP_PER_TOKEN,
			freeTokens,
			subtotals,
			items,
			nextCursor: hasMore ? (items[items.length - 1]?.createdAt ?? null) : null,
		}
	}

	private async loadBillTo(userId: string, workspaceSubOrgId: string) {
		const [[user], [workspace]] = await Promise.all([
			db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, userId))
				.limit(1),
			db
				.select({ name: subOrgs.name, kind: subOrgs.kind })
				.from(subOrgs)
				.where(eq(subOrgs.id, workspaceSubOrgId))
				.limit(1),
		])
		const billToName = user?.name?.trim() || user?.email?.trim() || "ENP"
		const billToEmail = user?.email?.trim() || null
		const billToFirm =
			workspace?.kind === "firm" && workspace.name.trim() ? workspace.name.trim() : null
		return { billToName, billToEmail, billToFirm }
	}

	private async buildStatementInvoice(
		ctx: QlegalSessionContext,
		statementId: string
	): Promise<PostpaidInvoicePayload> {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		return this.buildStatementInvoiceForWallet(ctx.userId, workspaceSubOrgId, statementId)
	}

	private async buildStatementInvoiceForWallet(
		userId: string,
		workspaceSubOrgId: string,
		statementId: string
	): Promise<PostpaidInvoicePayload> {
		const { statement } = await this.loadStatementForWallet(userId, workspaceSubOrgId, statementId)
		const ledgerUserId = statement.billingScope === "firm" ? null : userId
		const billToUserId = statement.billingScope === "firm" ? statement.userId : userId
		const [items, billTo] = await Promise.all([
			this.loadUsageRows(
				this.usageWhere(ledgerUserId, workspaceSubOrgId, {
					kind: "statement",
					statementId: statement.id,
					periodStart: statement.periodStart,
					periodEnd: statement.periodEnd,
				})
			),
			this.loadBillTo(billToUserId, workspaceSubOrgId),
		])
		const amountPaidPhp = statementAmountPaidPhp(statement)
		const subtotalPhp = Math.max(0, Math.floor(Number(statement.subtotalPhp) || 0))
		const vatPhp = Math.max(0, Math.floor(Number(statement.vatPhp) || 0))
		return {
			brand: currentBrand(),
			invoiceNumber: statement.billerooInvoiceReference?.trim() || statement.id,
			periodLabel: postpaidPeriodLabel(statement.periodStart),
			periodMonth: postpaidPeriodMonthKey(statement.periodStart),
			status: statement.status,
			issuedAt: iso(statement.issuedAt),
			dueAt: iso(statement.dueAt),
			paidAt: iso(statement.paidAt),
			usageTokens: statement.usageTokens,
			subtotalPhp,
			vatPhp,
			amountPhp: statement.amountPhp,
			amountPaidPhp,
			amountRemainingPhp: statementAmountRemainingPhp(statement),
			billToName: billTo.billToName,
			billToEmail: billTo.billToEmail,
			billToFirm: billTo.billToFirm,
			lines: items.map(item => ({
				createdAt: item.createdAt,
				chargeLabel: item.chargeLabel,
				appointmentTitle: item.appointmentTitle,
				clientName: item.clientName,
				totalTokens: item.totalTokens,
				coveredByBalanceTokens: item.coveredByBalanceTokens,
				postpaidTokens: item.postpaidTokens,
				postpaidPhp: item.postpaidPhp,
				waived: item.waiveStatus === "approved",
			})),
		}
	}

	async exportStatementCsv(
		ctx: QlegalSessionContext,
		statementId: string
	): Promise<{ filename: string; csv: string }> {
		const invoice = await this.buildStatementInvoice(ctx, statementId)
		return buildPostpaidInvoiceCsvExport(invoice)
	}

	async exportStatementPdf(
		ctx: QlegalSessionContext,
		statementId: string
	): Promise<{ filename: string; pdfBase64: string }> {
		const invoice = await this.buildStatementInvoice(ctx, statementId)
		return buildPostpaidInvoicePdf(invoice)
	}

	async adminExportEnpStatementCsv(
		userId: string,
		statementId: string
	): Promise<{ filename: string; csv: string }> {
		const invoice = await this.buildAdminEnpStatementInvoice(userId, statementId)
		return buildPostpaidInvoiceCsvExport(invoice)
	}

	async adminExportEnpStatementPdf(
		userId: string,
		statementId: string
	): Promise<{ filename: string; pdfBase64: string }> {
		const invoice = await this.buildAdminEnpStatementInvoice(userId, statementId)
		return buildPostpaidInvoicePdf(invoice)
	}

	/**
	 * Admin/accounting invoice for one ENP: personal statement as-is, or firm statement
	 * filtered to that ENP's lines with share amounts.
	 */
	private async buildAdminEnpStatementInvoice(
		userId: string,
		statementId: string
	): Promise<PostpaidInvoicePayload> {
		const personalWorkspaceId = await this.personalWorkspaceForUser(userId)
		try {
			return await this.buildStatementInvoiceForWallet(
				userId,
				personalWorkspaceId,
				statementId
			)
		} catch (err) {
			if (!(err instanceof ORPCError) || err.code !== "NOT_FOUND") throw err
		}
		const { firmSubOrgIdForEnpUser } = await import("@/modules/v1/sub-orgs/lib/firm-scope")
		const firmId = await firmSubOrgIdForEnpUser(userId)
		if (!firmId) throw new ORPCError("NOT_FOUND", { message: "Statement not found." })

		const { statement } = await this.loadStatementForWallet(userId, firmId, statementId)
		const [items, billTo] = await Promise.all([
			this.loadUsageRows(
				this.usageWhere(userId, statement.workspaceSubOrgId, {
					kind: "statement",
					statementId: statement.id,
					periodStart: statement.periodStart,
					periodEnd: statement.periodEnd,
				})
			),
			this.loadBillTo(userId, personalWorkspaceId),
		])
		const postpaidTokens = items.reduce((sum, row) => sum + row.postpaidTokens, 0)
		const amounts = computePostpaidStatementAmounts(postpaidTokens)
		const amountPaidPhp = 0
		return {
			brand: currentBrand(),
			invoiceNumber: statement.billerooInvoiceReference?.trim() || statement.id,
			periodLabel: postpaidPeriodLabel(statement.periodStart),
			periodMonth: postpaidPeriodMonthKey(statement.periodStart),
			status: statement.status,
			issuedAt: iso(statement.issuedAt),
			dueAt: iso(statement.dueAt),
			paidAt: iso(statement.paidAt),
			usageTokens: Math.max(0, Math.floor(postpaidTokens)),
			subtotalPhp: amounts.subtotalPhp,
			vatPhp: amounts.vatPhp,
			amountPhp: amounts.amountPhp,
			amountPaidPhp,
			amountRemainingPhp: amounts.amountPhp,
			billToName: billTo.billToName,
			billToEmail: billTo.billToEmail,
			billToFirm: billTo.billToFirm,
			lines: items.map(item => ({
				createdAt: item.createdAt,
				chargeLabel: item.chargeLabel,
				appointmentTitle: item.appointmentTitle,
				clientName: item.clientName,
				totalTokens: item.totalTokens,
				coveredByBalanceTokens: item.coveredByBalanceTokens,
				postpaidTokens: item.postpaidTokens,
				postpaidPhp: item.postpaidPhp,
				waived: item.waiveStatus === "approved",
			})),
		}
	}

	// ---------------------------------------------------------------------------
	// Notifications
	// ---------------------------------------------------------------------------

	private async notifyIssued(statement: StatementRow): Promise<void> {
		const ledgerUserId = statement.billingScope === "firm" ? null : statement.userId
		const subtotals = await this.loadUsageSubtotals(
			this.usageWhere(ledgerUserId, statement.workspaceSubOrgId, {
				kind: "statement",
				statementId: statement.id,
				periodStart: statement.periodStart,
				periodEnd: statement.periodEnd,
			})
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
		if (env.POSTPAID_STATEMENT_EMAILS_ENABLED !== "true") return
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
				subtotalPhp: view.subtotalPhp.toLocaleString("en-PH"),
				vatPhp: view.vatPhp.toLocaleString("en-PH"),
				amountPhp: statement.amountPhp.toLocaleString("en-PH"),
				dueDate: formatDueDate(statement.dueAt),
				invoiceReference: statement.billerooInvoiceReference ?? "",
				usageUrl:
					statement.billingScope === "firm"
						? `${publicAppUrl()}/admin/tokens?focus=postpaid&statementId=${encodeURIComponent(statement.id)}`
						: `${publicAppUrl()}/tokens/usage?statementId=${encodeURIComponent(statement.id)}`,
				...extraVars,
			})
		} catch (e) {
			this.log.warn(
				`postpaid email ${template} failed statement=${statement.id}: ${errorMessage(e)}`
			)
		}
	}

	// ---------------------------------------------------------------------------
	// Reload requests
	// ---------------------------------------------------------------------------

	private async findPendingReloadRequest(
		userId: string,
		workspaceSubOrgId: string
	): Promise<ReloadRequestRow | null> {
		const [row] = await db
			.select()
			.from(postpaidReloadRequests)
			.where(
				and(
					eq(postpaidReloadRequests.userId, userId),
					eq(postpaidReloadRequests.workspaceSubOrgId, workspaceSubOrgId),
					eq(postpaidReloadRequests.status, "pending")
				)
			)
			.limit(1)
		return row ?? null
	}

	async getOpenReloadRequest(ctx: QlegalSessionContext) {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const row = await this.findPendingReloadRequest(ctx.userId, workspaceSubOrgId)
		return { request: row ? toReloadRequestView(row) : null }
	}

	async createReloadRequest(
		ctx: QlegalSessionContext,
		requestedTokens: number
	): Promise<PostpaidReloadRequestView> {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const { loadWorkspaceBillingInfo } = await import("./lib/firm-postpaid")
		const wsInfo = await loadWorkspaceBillingInfo(workspaceSubOrgId)
		const isFirmAdmin = Boolean(wsInfo?.kind === "firm" && wsInfo.ownerId === ctx.userId)

		if (isFirmAdmin) {
			const { isPostpaidBillingModuleEnabled } =
				await import("@/modules/v1/platform-modules/lib/postpaid-billing-module")
			if (!(await isPostpaidBillingModuleEnabled())) {
				throw new ORPCError("FORBIDDEN", {
					message: "Postpaid billing is not available on this account.",
				})
			}
		} else {
			const status = await loadPostpaidWalletStatus(ctx.userId, workspaceSubOrgId)
			if (!status.moduleEnabled || !status.isEnp) {
				throw new ORPCError("FORBIDDEN", {
					message: "Postpaid billing is not available on this account.",
				})
			}
			if (wsInfo?.kind === "firm") {
				throw new ORPCError("FORBIDDEN", {
					message: "Ask your firm admin to request a higher firm postpaid limit.",
				})
			}
			if (status.suspended) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Postpaid billing is paused. Pay your overdue statement to restore it.",
				})
			}
		}
		try {
			const [row] = await db
				.insert(postpaidReloadRequests)
				.values({ userId: ctx.userId, workspaceSubOrgId, requestedTokens })
				.returning()
			if (!row)
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create request." })
			this.log.log(
				`Postpaid reload requested user=${ctx.userId} ws=${workspaceSubOrgId} tokens=${requestedTokens}`
			)
			return toReloadRequestView(row)
		} catch (e) {
			if (isUniqueViolation(e)) {
				throw new ORPCError("CONFLICT", { message: "You already have a reload request pending." })
			}
			throw e
		}
	}

	async cancelReloadRequest(
		ctx: QlegalSessionContext,
		requestId: string
	): Promise<PostpaidReloadRequestView> {
		const [row] = await db
			.update(postpaidReloadRequests)
			.set({ status: "cancelled", decidedAt: new Date(), updatedAt: new Date() })
			.where(
				and(
					eq(postpaidReloadRequests.id, requestId),
					eq(postpaidReloadRequests.userId, ctx.userId),
					eq(postpaidReloadRequests.status, "pending")
				)
			)
			.returning()
		if (!row) throw new ORPCError("NOT_FOUND", { message: "No pending reload request found." })
		return toReloadRequestView(row)
	}

	async adminListReloadRequests(input: {
		status?: PostpaidReloadRequestStatus
		limit: number
		offset: number
	}) {
		const where = input.status ? eq(postpaidReloadRequests.status, input.status) : undefined
		const [rows, [totalRow]] = await Promise.all([
			db
				.select({ request: postpaidReloadRequests, enpName: users.name, enpEmail: users.email })
				.from(postpaidReloadRequests)
				.innerJoin(users, eq(users.id, postpaidReloadRequests.userId))
				.where(where)
				.orderBy(desc(postpaidReloadRequests.createdAt))
				.limit(input.limit)
				.offset(input.offset),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(postpaidReloadRequests)
				.where(where),
		])
		const items = await Promise.all(
			rows.map(async r => {
				const status = await loadPostpaidWalletStatus(r.request.userId, r.request.workspaceSubOrgId)
				return {
					...toReloadRequestView(r.request),
					enpName: r.enpName,
					enpEmail: r.enpEmail,
					creditLimitTokens: status.creditLimitTokens,
					outstandingTokens: status.outstandingTokens,
				}
			})
		)
		return { items, total: totalRow?.n ?? 0 }
	}

	/** Adds the approved Qredits on top of the wallet's (or firm's) current effective limit. */
	async adminApproveReloadRequest(input: {
		requestId: string
		approvedTokens?: number
		actorUserId: string
	}): Promise<PostpaidReloadRequestView> {
		const defaultLimit = await loadPostpaidDefaultCreditLimitTokens()
		const { loadWorkspaceBillingInfo, ensureFirmTokenWalletRow, loadFirmCreditLimitTokens } =
			await import("./lib/firm-postpaid")
		const approved = await db.transaction(async tx => {
			const [request] = await tx
				.select()
				.from(postpaidReloadRequests)
				.where(eq(postpaidReloadRequests.id, input.requestId))
				.limit(1)
				.for("update")
			if (!request) throw new ORPCError("NOT_FOUND", { message: "Reload request not found." })
			if (request.status !== "pending") {
				throw new ORPCError("BAD_REQUEST", { message: `Request is already ${request.status}.` })
			}
			const tokens = input.approvedTokens ?? request.requestedTokens
			const wsInfo = await loadWorkspaceBillingInfo(request.workspaceSubOrgId)
			const now = new Date()
			let limitBefore: number
			let limitAfter: number

			if (wsInfo?.kind === "firm") {
				await ensureFirmTokenWalletRow(tx, request.workspaceSubOrgId, now)
				const firmLimit = await loadFirmCreditLimitTokens(tx, request.workspaceSubOrgId)
				limitBefore = firmLimit.limit
				limitAfter = Math.min(limitBefore + tokens, POSTPAID_CREDIT_LIMIT_MAX_TOKENS)
				const { subOrgTokenWallets } = await import("@repo/db/schema")
				await tx
					.update(subOrgTokenWallets)
					.set({ postpaidCreditLimitTokens: limitAfter, updatedAt: now })
					.where(eq(subOrgTokenWallets.subOrgId, request.workspaceSubOrgId))
			} else {
				const [wallet] = await tx
					.select({ limit: clientTokenWallets.postpaidCreditLimitTokens })
					.from(clientTokenWallets)
					.where(
						and(
							eq(clientTokenWallets.userId, request.userId),
							eq(clientTokenWallets.workspaceSubOrgId, request.workspaceSubOrgId)
						)
					)
					.limit(1)
					.for("update")
				if (!wallet) throw new ORPCError("NOT_FOUND", { message: "Wallet not found." })
				limitBefore = wallet.limit ?? defaultLimit
				limitAfter = Math.min(limitBefore + tokens, POSTPAID_CREDIT_LIMIT_MAX_TOKENS)
				await tx
					.update(clientTokenWallets)
					.set({ postpaidCreditLimitTokens: limitAfter, updatedAt: now })
					.where(
						and(
							eq(clientTokenWallets.userId, request.userId),
							eq(clientTokenWallets.workspaceSubOrgId, request.workspaceSubOrgId)
						)
					)
			}
			const [row] = await tx
				.update(postpaidReloadRequests)
				.set({
					status: "approved",
					approvedTokens: limitAfter - limitBefore,
					limitBeforeTokens: limitBefore,
					limitAfterTokens: limitAfter,
					decidedByUserId: input.actorUserId,
					decidedAt: now,
					updatedAt: now,
				})
				.where(
					and(
						eq(postpaidReloadRequests.id, request.id),
						eq(postpaidReloadRequests.status, "pending")
					)
				)
				.returning()
			if (!row) throw new ORPCError("CONFLICT", { message: "Request changed; refresh and retry." })
			return row
		})
		this.log.log(
			`Postpaid reload approved request=${approved.id} user=${approved.userId} limit ${approved.limitBeforeTokens} -> ${approved.limitAfterTokens} by ${input.actorUserId}`
		)
		await this.emitBalanceSafe(approved.userId, approved.workspaceSubOrgId)
		try {
			const status = await loadPostpaidWalletStatus(approved.userId, approved.workspaceSubOrgId)
			await this.syncPostpaidLimitWarning(approved.userId, approved.workspaceSubOrgId, status)
		} catch (e) {
			this.log.warn(
				`postpaid limit warning sync failed user=${approved.userId}: ${errorMessage(e)}`
			)
		}
		await this.notifyReloadDecided(approved)
		return toReloadRequestView(approved)
	}

	async adminRejectReloadRequest(input: {
		requestId: string
		reason: string
		actorUserId: string
	}): Promise<PostpaidReloadRequestView> {
		const now = new Date()
		const [row] = await db
			.update(postpaidReloadRequests)
			.set({
				status: "rejected",
				rejectedReason: input.reason.trim(),
				decidedByUserId: input.actorUserId,
				decidedAt: now,
				updatedAt: now,
			})
			.where(
				and(
					eq(postpaidReloadRequests.id, input.requestId),
					eq(postpaidReloadRequests.status, "pending")
				)
			)
			.returning()
		if (!row) throw new ORPCError("BAD_REQUEST", { message: "No pending reload request found." })
		await this.notifyReloadDecided(row)
		return toReloadRequestView(row)
	}

	private async notifyReloadDecided(row: ReloadRequestRow): Promise<void> {
		const view = toReloadRequestView(row)
		try {
			this.events.emitToUser(row.userId, "postpaid:reload-decided", { request: view })
		} catch (e) {
			this.log.warn(`postpaid reload socket notify failed: ${errorMessage(e)}`)
		}
		try {
			const [user] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, row.userId))
				.limit(1)
			if (!user?.email) return
			const approved = row.status === "approved"
			await this.email.sendTransactional(user.email, "postpaid_reload_decided", {
				name: user.name,
				approved: String(approved),
				tokens: String(
					approved ? (row.approvedTokens ?? row.requestedTokens) : row.requestedTokens
				),
				limitTokens: String(row.limitAfterTokens ?? ""),
				reason: row.rejectedReason ?? "",
				usageUrl: `${publicAppUrl()}/tokens/usage`,
			})
		} catch (e) {
			this.log.warn(
				`postpaid email postpaid_reload_decided failed request=${row.id}: ${errorMessage(e)}`
			)
		}
	}

	async createWaiveRequest(
		ctx: QlegalSessionContext,
		input: {
			ledgerEntryId: string
			reason: string
			enpRefundedClient?: boolean
			refundProofFileObjectId?: string
		}
	): Promise<PostpaidWaiveRequestView> {
		const workspaceSubOrgId = await this.workspaceFromCtx(ctx)
		const reason = input.reason.trim()
		if (!reason) {
			throw new ORPCError("BAD_REQUEST", { message: "A reason is required." })
		}
		const enpRefundedClient = Boolean(input.enpRefundedClient)
		const refundProofFileObjectId = input.refundProofFileObjectId?.trim() || null
		if (enpRefundedClient && !refundProofFileObjectId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Proof of refund payment is required when the ENP has refunded the client.",
			})
		}
		if (!enpRefundedClient && refundProofFileObjectId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Refund proof is only accepted when the ENP has refunded the client.",
			})
		}
		const [ledgerRow] = await db
			.select({
				ledger: clientTokenLedger,
				appointmentScheduledAt: appointments.scheduledAt,
			})
			.from(clientTokenLedger)
			.leftJoin(appointments, eq(appointments.id, clientTokenLedger.appointmentId))
			.where(eq(clientTokenLedger.id, input.ledgerEntryId))
			.limit(1)
		if (!ledgerRow) throw new ORPCError("NOT_FOUND", { message: "Usage row not found." })
		const ledger = ledgerRow.ledger

		let statement: StatementRow | null = null
		if (ledger.postpaidStatementId) {
			statement = await this.requireStatement(ledger.postpaidStatementId)
		}
		const existingWaives = await db
			.select()
			.from(postpaidWaiveRequests)
			.where(eq(postpaidWaiveRequests.ledgerEntryId, ledger.id))
			.orderBy(desc(postpaidWaiveRequests.createdAt))
		const existing = pickWaiveForLedger(existingWaives)
		const eligibility = evaluatePostpaidWaiveEligibility({
			ownsLedger: ledger.userId === ctx.userId && ledger.workspaceSubOrgId === workspaceSubOrgId,
			postpaidTokens: ledger.postpaidTokens,
			postpaidStatementId: ledger.postpaidStatementId,
			statementStatus: statement?.status ?? null,
			statementAmountPaidPhp: statement ? statementAmountPaidPhp(statement) : 0,
			waiveStatus: existing?.status ?? null,
			billableAt: ledgerRow.appointmentScheduledAt ?? ledger.createdAt,
		})
		if (!eligibility.canRequestWaive) {
			throw new ORPCError("BAD_REQUEST", {
				message: eligibility.blockReason ?? "This charge cannot be waived.",
			})
		}
		if (refundProofFileObjectId) {
			const [proof] = await db
				.select({
					id: fileObjects.id,
					purpose: fileObjects.purpose,
					ownerUserId: fileObjects.ownerUserId,
					deletedAt: fileObjects.deletedAt,
				})
				.from(fileObjects)
				.where(eq(fileObjects.id, refundProofFileObjectId))
				.limit(1)
			if (
				!proof ||
				proof.deletedAt ||
				proof.purpose !== "postpaid_waive_refund_proof" ||
				proof.ownerUserId !== ctx.userId
			) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Refund proof file is invalid or missing.",
				})
			}
		}
		try {
			const [row] = await db
				.insert(postpaidWaiveRequests)
				.values({
					userId: ctx.userId,
					workspaceSubOrgId,
					ledgerEntryId: ledger.id,
					requestedTokens: ledger.postpaidTokens,
					reason,
					enpRefundedClient,
					refundProofFileObjectId: enpRefundedClient ? refundProofFileObjectId : null,
				})
				.returning()
			if (!row) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not create request." })
			}
			this.log.log(
				`Postpaid waive requested user=${ctx.userId} ledger=${ledger.id} tokens=${ledger.postpaidTokens} enpRefundedClient=${enpRefundedClient}`
			)
			return toWaiveRequestView(row)
		} catch (e) {
			if (isUniqueViolation(e)) {
				throw new ORPCError("CONFLICT", {
					message: "A waive request is already pending or approved for this charge.",
				})
			}
			throw e
		}
	}

	async cancelWaiveRequest(
		ctx: QlegalSessionContext,
		requestId: string
	): Promise<PostpaidWaiveRequestView> {
		const [row] = await db
			.update(postpaidWaiveRequests)
			.set({ status: "cancelled", decidedAt: new Date(), updatedAt: new Date() })
			.where(
				and(
					eq(postpaidWaiveRequests.id, requestId),
					eq(postpaidWaiveRequests.userId, ctx.userId),
					eq(postpaidWaiveRequests.status, "pending")
				)
			)
			.returning()
		if (!row) throw new ORPCError("NOT_FOUND", { message: "No pending waive request found." })
		return toWaiveRequestView(row)
	}

	async adminListWaiveRequests(input: {
		status?: PostpaidWaiveRequestStatus
		userId?: string
		monthKey?: string
		search?: string
		limit: number
		offset: number
	}) {
		const conditions = []
		const scopedUserId = input.userId?.trim() || null
		if (scopedUserId) {
			conditions.push(eq(postpaidWaiveRequests.userId, scopedUserId))
		}
		if (input.status) {
			conditions.push(eq(postpaidWaiveRequests.status, input.status))
		}
		const search = input.search?.trim()
		if (search) {
			const pattern = `%${search.replace(/[\\%_]/g, c => `\\${c}`)}%`
			conditions.push(
				or(
					ilike(users.name, pattern),
					ilike(users.email, pattern),
					ilike(clientUsers.name, pattern),
					ilike(clientUsers.email, pattern),
					ilike(appointments.title, pattern)
				)
			)
		}
		const monthKey = input.monthKey && input.monthKey !== "all" ? input.monthKey : null
		if (monthKey) {
			const period = periodFromMonthKey(monthKey)
			if (!period) {
				throw new ORPCError("BAD_REQUEST", { message: "Invalid monthKey. Use YYYY-MM or all." })
			}
			conditions.push(
				isNotNull(postpaidWaiveRequests.decidedAt),
				gte(postpaidWaiveRequests.decidedAt, period.periodStart),
				lt(postpaidWaiveRequests.decidedAt, period.periodEnd)
			)
		}
		const where = conditions.length ? and(...conditions) : undefined
		const monthWhere = scopedUserId
			? and(isNotNull(postpaidWaiveRequests.decidedAt), eq(postpaidWaiveRequests.userId, scopedUserId))
			: isNotNull(postpaidWaiveRequests.decidedAt)
		const [rows, [totalRow], monthRows, enpRow] = await Promise.all([
			db
				.select({
					request: postpaidWaiveRequests,
					enpName: users.name,
					enpEmail: users.email,
					entryType: clientTokenLedger.entryType,
					appointmentId: clientTokenLedger.appointmentId,
					ledgerCreatedAt: clientTokenLedger.createdAt,
					appointmentTitle: appointments.title,
					clientName: clientUsers.name,
					statementStatus: postpaidStatements.status,
				})
				.from(postpaidWaiveRequests)
				.innerJoin(users, eq(users.id, postpaidWaiveRequests.userId))
				.innerJoin(clientTokenLedger, eq(clientTokenLedger.id, postpaidWaiveRequests.ledgerEntryId))
				.leftJoin(
					postpaidStatements,
					eq(postpaidStatements.id, clientTokenLedger.postpaidStatementId)
				)
				.leftJoin(appointments, eq(appointments.id, clientTokenLedger.appointmentId))
				.leftJoin(clientUsers, eq(clientUsers.id, appointments.clientUserId))
				.where(where)
				.orderBy(desc(postpaidWaiveRequests.createdAt))
				.limit(input.limit)
				.offset(input.offset),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(postpaidWaiveRequests)
				.innerJoin(users, eq(users.id, postpaidWaiveRequests.userId))
				.innerJoin(clientTokenLedger, eq(clientTokenLedger.id, postpaidWaiveRequests.ledgerEntryId))
				.leftJoin(appointments, eq(appointments.id, clientTokenLedger.appointmentId))
				.leftJoin(clientUsers, eq(clientUsers.id, appointments.clientUserId))
				.where(where),
			db
				.select({
					decidedAt: postpaidWaiveRequests.decidedAt,
				})
				.from(postpaidWaiveRequests)
				.where(monthWhere),
			scopedUserId
				? db
						.select({ id: users.id, name: users.name, email: users.email })
						.from(users)
						.where(eq(users.id, scopedUserId))
						.limit(1)
						.then(r => r[0] ?? null)
				: Promise.resolve(null),
		])
		const months = [
			...new Set(
				monthRows
					.map(r => (r.decidedAt ? postpaidPeriodMonthKey(r.decidedAt) : null))
					.filter((k): k is string => Boolean(k))
			),
		].toSorted((a, b) => b.localeCompare(a))
		return {
			items: rows.map(r => ({
				...toWaiveRequestView(r.request),
				enpName: r.enpName,
				enpEmail: r.enpEmail,
				entryType: r.entryType,
				chargeLabel: postpaidChargeLabel(r.entryType),
				appointmentId: r.appointmentId,
				appointmentTitle: r.appointmentTitle ?? null,
				clientName: r.clientName ?? null,
				postpaidPhp: r.request.requestedTokens * TOKEN_PHP_PER_TOKEN,
				ledgerCreatedAt: r.ledgerCreatedAt.toISOString(),
				statementStatus: r.statementStatus ?? null,
			})),
			total: totalRow?.n ?? 0,
			months,
			enp: enpRow ? { id: enpRow.id, name: enpRow.name, email: enpRow.email } : null,
		}
	}

	/** Waive request plus the appointment/session context a reviewer needs before deciding. */
	async adminGetWaiveRequestDetail(requestId: string) {
		const [row] = await db
			.select({
				request: postpaidWaiveRequests,
				enpName: users.name,
				enpEmail: users.email,
				ledger: clientTokenLedger,
				statementStatus: postpaidStatements.status,
				statementInvoiceRef: postpaidStatements.billerooInvoiceReference,
			})
			.from(postpaidWaiveRequests)
			.innerJoin(users, eq(users.id, postpaidWaiveRequests.userId))
			.innerJoin(clientTokenLedger, eq(clientTokenLedger.id, postpaidWaiveRequests.ledgerEntryId))
			.leftJoin(
				postpaidStatements,
				eq(postpaidStatements.id, clientTokenLedger.postpaidStatementId)
			)
			.where(eq(postpaidWaiveRequests.id, requestId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Waive request not found." })

		const ledger = row.ledger
		const appointmentId = ledger.appointmentId
		const chargeLabel = postpaidChargeLabel(ledger.entryType)

		const [apptRow] = appointmentId
			? await db
					.select({
						appointment: appointments,
						clientName: clientUsers.name,
						clientEmail: clientUsers.email,
						enpName: users.name,
					})
					.from(appointments)
					.leftJoin(clientUsers, eq(clientUsers.id, appointments.clientUserId))
					.leftJoin(users, eq(users.id, appointments.enpUserId))
					.where(eq(appointments.id, appointmentId))
					.limit(1)
			: []

		const [roomRows, participantRows, chargeRows, siblingRows] = appointmentId
			? await Promise.all([
					db
						.select()
						.from(sessionRooms)
						.where(eq(sessionRooms.appointmentId, appointmentId))
						.orderBy(desc(sessionRooms.startedAt)),
					db
						.select({
							participantUserId: livekitParticipantSessions.participantUserId,
							role: livekitParticipantSessions.participantRole,
							joinedAt: livekitParticipantSessions.joinedAt,
							leftAt: livekitParticipantSessions.leftAt,
							durationSeconds: livekitParticipantSessions.durationSeconds,
							name: users.name,
						})
						.from(livekitParticipantSessions)
						.leftJoin(users, eq(users.id, livekitParticipantSessions.participantUserId))
						.where(eq(livekitParticipantSessions.appointmentId, appointmentId))
						.orderBy(asc(livekitParticipantSessions.joinedAt)),
					db
						.select()
						.from(clientTokenLedger)
						.where(
							and(
								eq(clientTokenLedger.appointmentId, appointmentId),
								eq(clientTokenLedger.userId, ledger.userId),
								lt(clientTokenLedger.amountTokens, 0)
							)
						)
						.orderBy(asc(clientTokenLedger.createdAt)),
					db
						.select({ request: postpaidWaiveRequests, entryType: clientTokenLedger.entryType })
						.from(postpaidWaiveRequests)
						.innerJoin(
							clientTokenLedger,
							eq(clientTokenLedger.id, postpaidWaiveRequests.ledgerEntryId)
						)
						.where(
							and(
								eq(clientTokenLedger.appointmentId, appointmentId),
								ne(postpaidWaiveRequests.id, requestId)
							)
						)
						.orderBy(desc(postpaidWaiveRequests.createdAt)),
				])
			: [[], [], [ledger], []]

		const room = roomRows[0] ?? null
		const appt = apptRow?.appointment ?? null
		const charges = chargeRows.some(c => c.id === ledger.id) ? chargeRows : [...chargeRows, ledger]

		const reviewSummary = buildWaiveReviewSummary({
			entryType: ledger.entryType,
			chargeLabel,
			appointment: appt
				? {
						status: appt.status,
						cancelledBy: appt.cancelledBy ?? null,
						cancelReasonCode: appt.cancelReasonCode ?? null,
					}
				: null,
			sessionRoom: room ? { startedAt: room.startedAt, endedAt: room.endedAt } : null,
			participants: participantRows.map(p => ({
				participantUserId: p.participantUserId,
				durationSeconds: p.durationSeconds,
			})),
		})

		return {
			request: {
				...toWaiveRequestView(row.request),
				enpName: row.enpName,
				enpEmail: row.enpEmail,
				entryType: ledger.entryType,
				chargeLabel,
				appointmentId,
				appointmentTitle: appt?.title ?? null,
				clientName: apptRow?.clientName ?? null,
				postpaidPhp: row.request.requestedTokens * TOKEN_PHP_PER_TOKEN,
				ledgerCreatedAt: ledger.createdAt.toISOString(),
				statementId: ledger.postpaidStatementId ?? null,
				statementNumber: ledger.postpaidStatementId
					? row.statementInvoiceRef?.trim() || ledger.postpaidStatementId
					: null,
				statementStatus: row.statementStatus ?? null,
			},
			reviewSummary,
			appointment: appt
				? {
						id: appt.id,
						title: appt.title,
						status: appt.status,
						purpose: appt.appointmentPurpose,
						scheduledAt: appt.scheduledAt.toISOString(),
						durationMinutes: appt.durationMinutes,
						cancelledBy: appt.cancelledBy ?? null,
						cancelReasonCode: appt.cancelReasonCode ?? null,
						cancelReasonText: appt.declineReason ?? null,
						enpName: apptRow?.enpName ?? null,
						clientName: apptRow?.clientName ?? null,
						clientEmail: apptRow?.clientEmail ?? null,
						updatedAt: appt.updatedAt.toISOString(),
					}
				: null,
			sessionRoom: room
				? {
						startedAt: room.startedAt.toISOString(),
						endedAt: iso(room.endedAt),
						hasRecording: Boolean(room.recordingFileObjectId || room.recordingStartedAt),
					}
				: null,
			participants: participantRows.map(p => ({
				name: p.name ?? null,
				role: p.role,
				joinedAt: p.joinedAt.toISOString(),
				leftAt: iso(p.leftAt),
				minutes: p.durationSeconds === null ? null : Math.round(p.durationSeconds / 60),
			})),
			charges: charges.map(c => {
				const tokens = Math.abs(Math.floor(c.amountTokens))
				return {
					ledgerEntryId: c.id,
					entryType: c.entryType,
					label: postpaidChargeLabel(c.entryType),
					tokens,
					php: tokens * TOKEN_PHP_PER_TOKEN,
					createdAt: c.createdAt.toISOString(),
					isWaiveTarget: c.id === ledger.id,
				}
			}),
			otherWaiveRequests: siblingRows.map(s => ({
				id: s.request.id,
				status: s.request.status,
				requestedTokens: s.request.requestedTokens,
				chargeLabel: postpaidChargeLabel(s.entryType),
				createdAt: s.request.createdAt.toISOString(),
			})),
		}
	}

	async adminApproveWaiveRequest(input: {
		requestId: string
		reason: string
		actorUserId: string
		actorRole?: string | null
		/** CAS (T-008 §3.3); a non-pending request is `CONFLICT { currentStatus }`. */
		expectedStatus?: "pending"
	}): Promise<PostpaidWaiveRequestView> {
		const reason = input.reason.trim()
		if (!reason) {
			throw new ORPCError("BAD_REQUEST", { message: "Remarks are required to approve this request." })
		}
		const approved = await db.transaction(async tx => {
			const [request] = await tx
				.select()
				.from(postpaidWaiveRequests)
				.where(eq(postpaidWaiveRequests.id, input.requestId))
				.limit(1)
				.for("update")
			if (!request) throw new ORPCError("NOT_FOUND", { message: "Waive request not found." })
			if (request.status !== "pending") {
				if (input.expectedStatus !== undefined) {
					throw postpaidConflict(request.status, `This request was already ${request.status}.`)
				}
				throw new ORPCError("BAD_REQUEST", { message: `Request is already ${request.status}.` })
			}
			const [ledger] = await tx
				.select()
				.from(clientTokenLedger)
				.where(eq(clientTokenLedger.id, request.ledgerEntryId))
				.limit(1)
				.for("update")
			if (!ledger) throw new ORPCError("NOT_FOUND", { message: "Usage row not found." })
			if (ledger.postpaidTokens <= 0) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This charge no longer has billable postpaid Qredits.",
				})
			}
			const waiveTokens = Math.min(request.requestedTokens, ledger.postpaidTokens)
			let statement: StatementRow | null = null
			if (ledger.postpaidStatementId) {
				const [st] = await tx
					.select()
					.from(postpaidStatements)
					.where(eq(postpaidStatements.id, ledger.postpaidStatementId))
					.limit(1)
					.for("update")
				statement = st ?? null
			}
			const [appt] = ledger.appointmentId
				? await tx
						.select({ scheduledAt: appointments.scheduledAt })
						.from(appointments)
						.where(eq(appointments.id, ledger.appointmentId))
						.limit(1)
				: []
			const eligibility = evaluatePostpaidWaiveEligibility({
				ownsLedger: true,
				postpaidTokens: ledger.postpaidTokens,
				postpaidStatementId: ledger.postpaidStatementId,
				statementStatus: statement?.status ?? null,
				statementAmountPaidPhp: statement ? statementAmountPaidPhp(statement) : 0,
				waiveStatus: null,
				billableAt: appt?.scheduledAt ?? ledger.createdAt,
				// Pending requests created last month must still be decidable after month-end.
				requireCurrentMonthUnbilled: false,
			})
			if (!eligibility.canRequestWaive) {
				throw new ORPCError("BAD_REQUEST", {
					message: eligibility.blockReason ?? "This charge can no longer be waived.",
				})
			}

			const now = new Date()
			await tx
				.update(clientTokenLedger)
				.set({ postpaidTokens: 0 })
				.where(eq(clientTokenLedger.id, ledger.id))

			if (!ledger.postpaidStatementId) {
				const [wallet] = await tx
					.select({ unbilled: clientTokenWallets.postpaidUnbilledTokens })
					.from(clientTokenWallets)
					.where(
						and(
							eq(clientTokenWallets.userId, request.userId),
							eq(clientTokenWallets.workspaceSubOrgId, request.workspaceSubOrgId)
						)
					)
					.limit(1)
					.for("update")
				if (wallet) {
					await tx
						.update(clientTokenWallets)
						.set({
							postpaidUnbilledTokens: Math.max(0, wallet.unbilled - waiveTokens),
							updatedAt: now,
						})
						.where(
							and(
								eq(clientTokenWallets.userId, request.userId),
								eq(clientTokenWallets.workspaceSubOrgId, request.workspaceSubOrgId)
							)
						)
				}
			} else if (statement) {
				const usageTokens = Math.max(0, statement.usageTokens - waiveTokens)
				const amounts = computePostpaidStatementAmounts(usageTokens)
				const paidPhp = statementAmountPaidPhp(statement)
				const overpaymentPhp = Math.max(0, paidPhp - amounts.amountPhp)
				const hasConfirmedPayment = paidPhp > 0

				let nextMetadata: Record<string, unknown> = { ...(statement.metadata ?? {}) }
				if (hasConfirmedPayment && overpaymentPhp > 0) {
					nextMetadata = {
						...nextMetadata,
						postpaidWaiveOverpayment: {
							at: now.toISOString(),
							waiveRequestId: request.id,
							ledgerEntryId: ledger.id,
							waiveTokens,
							overpaymentPhp,
							note: "Waive approved on a paid statement; amount_paid unchanged. Accounting reimburses the overpayment outside the app.",
						},
					}
				}

				if (usageTokens === 0 && !hasConfirmedPayment) {
					await tx
						.update(postpaidStatements)
						.set({
							usageTokens: 0,
							subtotalPhp: 0,
							vatPhp: 0,
							amountPhp: 0,
							status: "void",
							metadata: {
								...nextMetadata,
								voidedBy: input.actorUserId,
								voidedAt: now.toISOString(),
								voidReason: "All usage waived",
							},
							updatedAt: now,
						})
						.where(eq(postpaidStatements.id, statement.id))
					if (statement.paymentIntentId) {
						await tx
							.update(paymentIntents)
							.set({ status: "cancelled", updatedAt: now })
							.where(
								and(
									eq(paymentIntents.id, statement.paymentIntentId),
									inArray(paymentIntents.status, ["pending", "processing"])
								)
							)
						await tx
							.update(postpaidStatements)
							.set({ paymentIntentId: null, updatedAt: now })
							.where(
								and(
									eq(postpaidStatements.id, statement.id),
									eq(postpaidStatements.paymentIntentId, statement.paymentIntentId)
								)
							)
					}
				} else {
					await tx
						.update(postpaidStatements)
						.set({
							usageTokens,
							subtotalPhp: amounts.subtotalPhp,
							vatPhp: amounts.vatPhp,
							amountPhp: amounts.amountPhp,
							// Keep amountPaidPhp unchanged so paid-bill overpayment stays visible.
							paymentIntentId: hasConfirmedPayment ? statement.paymentIntentId : null,
							metadata: nextMetadata,
							updatedAt: now,
						})
						.where(eq(postpaidStatements.id, statement.id))
					if (!hasConfirmedPayment && statement.paymentIntentId) {
						await tx
							.update(paymentIntents)
							.set({ status: "cancelled", updatedAt: now })
							.where(
								and(
									eq(paymentIntents.id, statement.paymentIntentId),
									inArray(paymentIntents.status, ["pending", "processing"])
								)
							)
					}
				}
			}

			const paidPhpForAudit = statement ? statementAmountPaidPhp(statement) : 0
			const amountsAfter =
				statement !== null
					? computePostpaidStatementAmounts(
							Math.max(0, statement.usageTokens - waiveTokens)
						)
					: null
			const overpaymentPhpForAudit =
				amountsAfter !== null ? Math.max(0, paidPhpForAudit - amountsAfter.amountPhp) : 0

			const [row] = await tx
				.update(postpaidWaiveRequests)
				.set({
					status: "approved",
					requestedTokens: waiveTokens,
					approvedReason: reason,
					decidedByUserId: input.actorUserId,
					decidedAt: now,
					updatedAt: now,
				})
				.where(
					and(eq(postpaidWaiveRequests.id, request.id), eq(postpaidWaiveRequests.status, "pending"))
				)
				.returning()
			if (!row) throw postpaidConflict("unknown", "Request changed; refresh and retry.")
			await tx.insert(auditEvents).values({
				actorUserId: input.actorUserId,
				subOrgId: null,
				eventType: "postpaid_waive_request_approved",
				targetTable: "postpaid_waive_requests",
				targetId: request.id,
				payload: {
					actorRole: input.actorRole ?? null,
					before: { status: request.status, requestedTokens: request.requestedTokens },
					after: { status: row.status, requestedTokens: row.requestedTokens },
					ledgerEntryId: request.ledgerEntryId,
					statementId: ledger.postpaidStatementId ?? null,
					reason,
					overpaymentPhp: overpaymentPhpForAudit > 0 ? overpaymentPhpForAudit : null,
				},
			})
			return { row, userId: request.userId, workspaceSubOrgId: request.workspaceSubOrgId }
		})

		this.log.log(
			`Postpaid waive approved request=${approved.row.id} ledger=${approved.row.ledgerEntryId} tokens=${approved.row.requestedTokens} by ${input.actorUserId}`
		)
		{
			const { loadWorkspaceBillingInfo } = await import("./lib/firm-postpaid")
			const info = await loadWorkspaceBillingInfo(approved.workspaceSubOrgId)
			await this.liftSuspensionIfClear(
				approved.userId,
				approved.workspaceSubOrgId,
				info?.kind === "firm" ? "firm" : "personal"
			)
		}
		await this.emitBalanceSafe(approved.userId, approved.workspaceSubOrgId)
		await this.notifyWaiveDecided(approved.row)
		return toWaiveRequestView(approved.row)
	}

	async adminRejectWaiveRequest(input: {
		requestId: string
		reason: string
		actorUserId: string
		actorRole?: string | null
		/** CAS (T-008 §3.3); a non-pending request is `CONFLICT { currentStatus }`. */
		expectedStatus?: "pending"
	}): Promise<PostpaidWaiveRequestView> {
		const now = new Date()
		const reason = input.reason.trim()
		const row = await db.transaction(async tx => {
			const [updated] = await tx
				.update(postpaidWaiveRequests)
				.set({
					status: "rejected",
					rejectedReason: reason,
					decidedByUserId: input.actorUserId,
					decidedAt: now,
					updatedAt: now,
				})
				.where(
					and(
						eq(postpaidWaiveRequests.id, input.requestId),
						eq(postpaidWaiveRequests.status, "pending")
					)
				)
				.returning()
			if (!updated) {
				const [current] = await tx
					.select({ status: postpaidWaiveRequests.status })
					.from(postpaidWaiveRequests)
					.where(eq(postpaidWaiveRequests.id, input.requestId))
					.limit(1)
				if (current && input.expectedStatus !== undefined) {
					throw postpaidConflict(current.status, `This request was already ${current.status}.`)
				}
				throw new ORPCError("BAD_REQUEST", { message: "No pending waive request found." })
			}
			await tx.insert(auditEvents).values({
				actorUserId: input.actorUserId,
				subOrgId: null,
				eventType: "postpaid_waive_request_rejected",
				targetTable: "postpaid_waive_requests",
				targetId: updated.id,
				payload: {
					actorRole: input.actorRole ?? null,
					before: { status: "pending" },
					after: { status: updated.status },
					reason,
				},
			})
			return updated
		})
		await this.notifyWaiveDecided(row)
		return toWaiveRequestView(row)
	}

	private async notifyWaiveDecided(row: WaiveRequestRow): Promise<void> {
		const view = toWaiveRequestView(row)
		try {
			this.events.emitToUser(row.userId, "postpaid:waive-decided", { request: view })
		} catch (e) {
			this.log.warn(`postpaid waive socket notify failed: ${errorMessage(e)}`)
		}
		try {
			const [user] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, row.userId))
				.limit(1)
			if (!user?.email) return
			const approved = row.status === "approved"
			await this.email.sendTransactional(user.email, "postpaid_waive_decided", {
				name: user.name,
				approved: String(approved),
				tokens: String(row.requestedTokens),
				reason: approved
					? (row.approvedReason ?? row.reason ?? "")
					: (row.rejectedReason ?? row.reason ?? ""),
				usageUrl: `${publicAppUrl()}/tokens/usage`,
			})
		} catch (e) {
			this.log.warn(
				`postpaid email postpaid_waive_decided failed request=${row.id}: ${errorMessage(e)}`
			)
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
