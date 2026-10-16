import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm"

import {
	CLIENT_BILLING_INELIGIBLE_REASON_LABELS,
	type AddClientBillingAdjustmentInput,
	type ClientBillingAccount,
	type ClientBillingAccountDetail,
	type ClientBillingCharge,
	type ClientBillingEligibility,
	type ClientBillingEligibleClient,
	type ClientBillingPayment,
	type ClientBillingPaymentProofUrl,
	type ClientBillingStatement,
	type ClientBillingStatementDetail,
	type ExternalPaymentDetails,
	type GrantClientBillingAccountInput,
	type ListClientBillingAccountsInput,
	type ListClientBillingEligibleClientsInput,
	type ListMyClientBillingStatementsInput,
	type ListMyClientBillingStatementsResult,
	type QuoteBillingArrangementSummary,
	type RecordClientBillingPaymentInput,
	type RejectClientBillingPaymentInput,
	type SubmitClientBillingPaymentInput,
	type UpdateClientBillingAccountInput,
} from "@repo/contracts"
import {
	appointments,
	clientBillingAccounts,
	clientBillingCharges,
	clientBillingPayments,
	clientBillingStatements,
	documentReviewRequests,
	enpProfiles,
	fileObjects,
	users,
	type ClientBillingStatementStatus,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { EventsService } from "@/modules/v1/events/events.service"
import { FilesService } from "@/modules/v1/files/files.service"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import {
	EMAIL_ADAPTER,
	type EmailAdapter,
	type TransactionalEmailTemplate,
} from "@/services/email/email-adapter"

import {
	billingPeriodLabel,
	isDueWithin,
	previousBillingPeriod,
	statementDueAt,
} from "./lib/billing-period"
import {
	billingIneligibleReason,
	deriveStatementStatus,
	outstandingPhp,
	shouldIssueStatement,
	statementBalancePhp,
	sumChargesPhp,
	type BillingIneligibleReason,
} from "./lib/statement-math"

type AccountRow = typeof clientBillingAccounts.$inferSelect
type ChargeRow = typeof clientBillingCharges.$inferSelect
type StatementRow = typeof clientBillingStatements.$inferSelect
type PaymentRow = typeof clientBillingPayments.$inferSelect

const REMINDER_DAYS_BEFORE_DUE = 3
const OPEN_STATEMENT_STATUSES: ClientBillingStatementStatus[] = [
	"issued",
	"partially_paid",
	"overdue",
]

function iso(d: Date): string {
	return d.toISOString()
}

function isoOrNull(d: Date | null): string | null {
	return d ? d.toISOString() : null
}

function formatDate(d: Date): string {
	return d.toLocaleDateString("en-PH", {
		month: "long",
		day: "numeric",
		year: "numeric",
		timeZone: "Asia/Manila",
	})
}

function formatPhp(amount: number): string {
	return amount.toLocaleString("en-PH")
}

function errorMessage(e: unknown): string {
	return e instanceof Error ? e.message : String(e)
}

function isUniqueViolation(e: unknown): boolean {
	const err = e as { code?: string; cause?: { code?: string } } | null
	return err?.code === "23505" || err?.cause?.code === "23505"
}

function toChargeView(row: ChargeRow): ClientBillingCharge {
	return {
		id: row.id,
		accountId: row.accountId,
		appointmentId: row.appointmentId,
		documentReviewRequestId: row.documentReviewRequestId,
		kind: row.kind,
		amountPhp: row.amountPhp,
		description: row.description,
		chargedAt: iso(row.chargedAt),
		statementId: row.statementId,
		voidedAt: isoOrNull(row.voidedAt),
	}
}

function toStatementView(row: StatementRow): ClientBillingStatement {
	return {
		id: row.id,
		accountId: row.accountId,
		periodStart: iso(row.periodStart),
		periodEnd: iso(row.periodEnd),
		periodLabel: billingPeriodLabel(row.periodStart),
		previousBalancePhp: row.previousBalancePhp,
		newChargesPhp: row.newChargesPhp,
		paymentsPhp: row.paymentsPhp,
		totalDuePhp: row.totalDuePhp,
		balancePhp: row.status === "void" ? 0 : statementBalancePhp(row),
		status: row.status,
		issuedAt: iso(row.issuedAt),
		dueAt: iso(row.dueAt),
		paidAt: isoOrNull(row.paidAt),
	}
}

function toPaymentView(row: PaymentRow): ClientBillingPayment {
	return {
		id: row.id,
		accountId: row.accountId,
		statementId: row.statementId,
		amountPhp: row.amountPhp,
		method: row.method,
		referenceNo: row.referenceNo,
		hasProof: Boolean(row.proofFileObjectId),
		status: row.status,
		rejectReason: row.rejectReason,
		confirmedAt: isoOrNull(row.confirmedAt),
		createdAt: iso(row.createdAt),
	}
}

function requireUserId(ctx: QlegalSessionContext | null): string {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return ctx.userId
}

@Injectable()
export class ClientBillingService {
	private readonly log = new Logger(ClientBillingService.name)

	constructor(
		private readonly events: EventsService,
		private readonly files: FilesService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	// ---------------------------------------------------------------------------
	// Authorization
	// ---------------------------------------------------------------------------

	private async canActForEnp(userId: string, enpUserId: string): Promise<boolean> {
		if (userId === enpUserId) return true
		return secretaryCanActForEnp(userId, enpUserId)
	}

	/** ENP the caller acts for: themselves, or `enpUserId` when they are that ENP's secretary. */
	private async resolveEnpActor(
		ctx: QlegalSessionContext | null,
		enpUserId?: string
	): Promise<string> {
		const userId = requireUserId(ctx)
		const target = enpUserId?.trim() || userId
		if (!(await this.canActForEnp(userId, target))) {
			throw new ORPCError("FORBIDDEN", { message: "You can't manage billing for this notary" })
		}
		return target
	}

	private async loadAccountForEnp(
		ctx: QlegalSessionContext | null,
		accountId: string
	): Promise<AccountRow> {
		const userId = requireUserId(ctx)
		const [account] = await db
			.select()
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.id, accountId))
			.limit(1)
		if (!account || !(await this.canActForEnp(userId, account.enpUserId))) {
			throw new ORPCError("NOT_FOUND", { message: "Billing account not found" })
		}
		return account
	}

	private async loadStatementForViewer(
		ctx: QlegalSessionContext | null,
		statementId: string,
		actor: "client" | "enp" | "either"
	): Promise<{ statement: StatementRow; account: AccountRow; viewer: "client" | "enp" }> {
		const userId = requireUserId(ctx)
		const [row] = await db
			.select({ statement: clientBillingStatements, account: clientBillingAccounts })
			.from(clientBillingStatements)
			.innerJoin(clientBillingAccounts, eq(clientBillingAccounts.id, clientBillingStatements.accountId))
			.where(eq(clientBillingStatements.id, statementId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Statement not found" })
		const isClient = row.account.clientUserId === userId
		const isEnp = !isClient && (await this.canActForEnp(userId, row.account.enpUserId))
		const allowed = actor === "client" ? isClient : actor === "enp" ? isEnp : isClient || isEnp
		if (!allowed) throw new ORPCError("NOT_FOUND", { message: "Statement not found" })
		return { statement: row.statement, account: row.account, viewer: isClient ? "client" : "enp" }
	}

	private async loadPaymentForEnp(
		ctx: QlegalSessionContext | null,
		paymentId: string
	): Promise<{ payment: PaymentRow; account: AccountRow }> {
		const userId = requireUserId(ctx)
		const [row] = await db
			.select({ payment: clientBillingPayments, account: clientBillingAccounts })
			.from(clientBillingPayments)
			.innerJoin(clientBillingAccounts, eq(clientBillingAccounts.id, clientBillingPayments.accountId))
			.where(eq(clientBillingPayments.id, paymentId))
			.limit(1)
		if (!row || !(await this.canActForEnp(userId, row.account.enpUserId))) {
			throw new ORPCError("NOT_FOUND", { message: "Payment not found" })
		}
		return row
	}

	// ---------------------------------------------------------------------------
	// Account views
	// ---------------------------------------------------------------------------

	private async buildAccountViews(rows: AccountRow[]): Promise<ClientBillingAccount[]> {
		if (rows.length === 0) return []
		const accountIds = rows.map(r => r.id)
		const userIds = [...new Set(rows.flatMap(r => [r.enpUserId, r.clientUserId]))]

		const [people, unbilled, statements, pending] = await Promise.all([
			db
				.select({ id: users.id, name: users.name, email: users.email })
				.from(users)
				.where(inArray(users.id, userIds)),
			db
				.select({
					accountId: clientBillingCharges.accountId,
					totalPhp: sql<number>`coalesce(sum(${clientBillingCharges.amountPhp}), 0)::int`,
				})
				.from(clientBillingCharges)
				.where(
					and(
						inArray(clientBillingCharges.accountId, accountIds),
						isNull(clientBillingCharges.statementId),
						isNull(clientBillingCharges.voidedAt)
					)
				)
				.groupBy(clientBillingCharges.accountId),
			db
				.select({
					accountId: clientBillingStatements.accountId,
					status: clientBillingStatements.status,
					totalDuePhp: clientBillingStatements.totalDuePhp,
					paymentsPhp: clientBillingStatements.paymentsPhp,
				})
				.from(clientBillingStatements)
				.where(
					and(
						inArray(clientBillingStatements.accountId, accountIds),
						inArray(clientBillingStatements.status, OPEN_STATEMENT_STATUSES)
					)
				),
			db
				.select({
					accountId: clientBillingPayments.accountId,
					count: sql<number>`count(*)::int`,
				})
				.from(clientBillingPayments)
				.where(
					and(
						inArray(clientBillingPayments.accountId, accountIds),
						eq(clientBillingPayments.status, "submitted")
					)
				)
				.groupBy(clientBillingPayments.accountId),
		])

		const personById = new Map(people.map(p => [p.id, p]))
		const unbilledById = new Map(unbilled.map(u => [u.accountId, Number(u.totalPhp)]))
		const pendingById = new Map(pending.map(p => [p.accountId, Number(p.count)]))
		const statementsById = new Map<string, typeof statements>()
		for (const s of statements) {
			const list = statementsById.get(s.accountId) ?? []
			list.push(s)
			statementsById.set(s.accountId, list)
		}

		return rows.map(row => {
			const unbilledPhp = unbilledById.get(row.id) ?? 0
			const open = statementsById.get(row.id) ?? []
			return {
				id: row.id,
				enpUserId: row.enpUserId,
				enpName: personById.get(row.enpUserId)?.name ?? "Notary",
				clientUserId: row.clientUserId,
				clientName: personById.get(row.clientUserId)?.name ?? "Client",
				clientEmail: personById.get(row.clientUserId)?.email ?? null,
				status: row.status,
				termsDays: row.termsDays,
				creditLimitPhp: row.creditLimitPhp,
				notes: row.notes,
				unbilledPhp,
				outstandingPhp: outstandingPhp(unbilledPhp, open),
				hasOverdueStatement: open.some(s => s.status === "overdue"),
				pendingPaymentCount: pendingById.get(row.id) ?? 0,
				createdAt: iso(row.createdAt),
			}
		})
	}

	private async accountView(row: AccountRow): Promise<ClientBillingAccount> {
		const [view] = await this.buildAccountViews([row])
		return view!
	}

	private async accountDetail(row: AccountRow): Promise<ClientBillingAccountDetail> {
		const [account, unbilledCharges, statements, payments] = await Promise.all([
			this.accountView(row),
			db
				.select()
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.accountId, row.id),
						isNull(clientBillingCharges.statementId),
						isNull(clientBillingCharges.voidedAt)
					)
				)
				.orderBy(desc(clientBillingCharges.chargedAt)),
			db
				.select()
				.from(clientBillingStatements)
				.where(eq(clientBillingStatements.accountId, row.id))
				.orderBy(desc(clientBillingStatements.periodStart)),
			db
				.select()
				.from(clientBillingPayments)
				.where(eq(clientBillingPayments.accountId, row.id))
				.orderBy(desc(clientBillingPayments.createdAt))
				.limit(100),
		])
		return {
			account,
			unbilledCharges: unbilledCharges.map(toChargeView),
			statements: statements.map(toStatementView),
			payments: payments.map(toPaymentView),
		}
	}

	// ---------------------------------------------------------------------------
	// ENP: accounts
	// ---------------------------------------------------------------------------

	async listAccounts(
		ctx: QlegalSessionContext | null,
		input: ListClientBillingAccountsInput
	): Promise<{ items: ClientBillingAccount[] }> {
		const enpUserId = await this.resolveEnpActor(ctx)
		const rows = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.enpUserId, enpUserId),
					input.status ? eq(clientBillingAccounts.status, input.status) : undefined
				)
			)
			.orderBy(desc(clientBillingAccounts.updatedAt))
		return { items: await this.buildAccountViews(rows) }
	}

	async getAccount(
		ctx: QlegalSessionContext | null,
		accountId: string
	): Promise<ClientBillingAccountDetail> {
		return this.accountDetail(await this.loadAccountForEnp(ctx, accountId))
	}

	async grantAccount(
		ctx: QlegalSessionContext | null,
		input: GrantClientBillingAccountInput
	): Promise<ClientBillingAccount> {
		const actorUserId = requireUserId(ctx)
		const enpUserId = await this.resolveEnpActor(ctx)
		if (input.clientUserId === enpUserId) {
			throw new ORPCError("BAD_REQUEST", { message: "You can't open a billing account for yourself" })
		}
		const [client] = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.id, input.clientUserId))
			.limit(1)
		if (!client) throw new ORPCError("NOT_FOUND", { message: "Client not found" })

		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!enp) throw new ORPCError("FORBIDDEN", { message: "Only notaries can open billing accounts" })

		const now = new Date()
		const values = {
			status: "active" as const,
			termsDays: input.termsDays,
			creditLimitPhp: input.creditLimitPhp ?? null,
			notes: input.notes?.trim() || null,
			updatedAt: now,
		}
		const [row] = await db
			.insert(clientBillingAccounts)
			.values({
				enpUserId,
				clientUserId: input.clientUserId,
				workspaceSubOrgId: enp.subOrgId ?? null,
				createdByUserId: actorUserId,
				...values,
			})
			.onConflictDoUpdate({
				target: [clientBillingAccounts.enpUserId, clientBillingAccounts.clientUserId],
				set: values,
			})
			.returning()
		const view = await this.accountView(row!)

		await this.notifyUser(
			row!.clientUserId,
			"client_billing_account_granted",
			{
				enpName: view.enpName,
				termsDays: String(row!.termsDays),
				url: `${publicAppUrl()}/billing-statements`,
			},
			"client-billing:account-updated",
			{ accountId: row!.id }
		)
		return view
	}

	async updateAccount(
		ctx: QlegalSessionContext | null,
		input: UpdateClientBillingAccountInput
	): Promise<ClientBillingAccount> {
		const account = await this.loadAccountForEnp(ctx, input.accountId)
		const [row] = await db
			.update(clientBillingAccounts)
			.set({
				...(input.status !== undefined ? { status: input.status } : {}),
				...(input.termsDays !== undefined ? { termsDays: input.termsDays } : {}),
				...(input.creditLimitPhp !== undefined ? { creditLimitPhp: input.creditLimitPhp } : {}),
				...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
				updatedAt: new Date(),
			})
			.where(eq(clientBillingAccounts.id, account.id))
			.returning()
		this.emit([row!.clientUserId, row!.enpUserId], "client-billing:account-updated", {
			accountId: row!.id,
		})
		return this.accountView(row!)
	}

	async listEligibleClients(
		ctx: QlegalSessionContext | null,
		input: ListClientBillingEligibleClientsInput
	): Promise<{ items: ClientBillingEligibleClient[] }> {
		const enpUserId = await this.resolveEnpActor(ctx)
		const [fromAppointments, fromReviews, accounts] = await Promise.all([
			db
				.selectDistinct({ clientUserId: appointments.clientUserId })
				.from(appointments)
				.where(eq(appointments.enpUserId, enpUserId)),
			db
				.selectDistinct({ clientUserId: documentReviewRequests.clientUserId })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.enpUserId, enpUserId)),
			db
				.select({ clientUserId: clientBillingAccounts.clientUserId })
				.from(clientBillingAccounts)
				.where(eq(clientBillingAccounts.enpUserId, enpUserId)),
		])
		const ids = new Set<string>()
		for (const r of [...fromAppointments, ...fromReviews]) {
			if (r.clientUserId && r.clientUserId !== enpUserId) ids.add(r.clientUserId)
		}
		if (ids.size === 0) return { items: [] }

		const search = input.search?.trim()
		const people = await db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(users)
			.where(
				and(
					inArray(users.id, [...ids]),
					search
						? or(ilike(users.name, `%${search}%`), ilike(users.email, `%${search}%`))
						: undefined
				)
			)
			.orderBy(users.name)
			.limit(50)
		const withAccount = new Set(accounts.map(a => a.clientUserId))
		return {
			items: people.map(p => ({
				clientUserId: p.id,
				name: p.name,
				email: p.email,
				hasAccount: withAccount.has(p.id),
			})),
		}
	}

	// ---------------------------------------------------------------------------
	// Eligibility
	// ---------------------------------------------------------------------------

	private async eligibilityFor(
		enpUserId: string,
		clientUserId: string,
		additionalPhp: number
	): Promise<{ reason: BillingIneligibleReason | null; account: ClientBillingAccount | null }> {
		const [row] = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.enpUserId, enpUserId),
					eq(clientBillingAccounts.clientUserId, clientUserId)
				)
			)
			.limit(1)
		if (!row) return { reason: "no_account", account: null }
		const account = await this.accountView(row)
		return {
			account,
			reason: billingIneligibleReason({
				account: row,
				hasOverdueStatement: account.hasOverdueStatement,
				outstandingPhp: account.outstandingPhp,
				additionalPhp,
			}),
		}
	}

	async getClientEligibility(
		ctx: QlegalSessionContext | null,
		input: { clientUserId: string; enpUserId?: string }
	): Promise<ClientBillingEligibility> {
		const enpUserId = await this.resolveEnpActor(ctx, input.enpUserId)
		const { reason, account } = await this.eligibilityFor(enpUserId, input.clientUserId, 0)
		return { eligible: reason === null, reason, account }
	}

	/** Throws when a quote of `amountPhp` cannot be billed to this client's account. */
	async assertCanBillClient(
		enpUserId: string,
		clientUserId: string,
		amountPhp: number
	): Promise<void> {
		const { reason } = await this.eligibilityFor(enpUserId, clientUserId, amountPhp)
		if (reason) {
			throw new ORPCError("BAD_REQUEST", {
				message: `This quote can't be billed to the client's account: ${CLIENT_BILLING_INELIGIBLE_REASON_LABELS[reason].toLowerCase()}.`,
			})
		}
	}

	/** Billing terms shown to the client on a `billing_arrangement` quote; null without an account. */
	async quoteSummary(
		enpUserId: string,
		clientUserId: string,
		appointmentId: string
	): Promise<QuoteBillingArrangementSummary | null> {
		const [row] = await db
			.select({
				id: clientBillingAccounts.id,
				status: clientBillingAccounts.status,
				termsDays: clientBillingAccounts.termsDays,
			})
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.enpUserId, enpUserId),
					eq(clientBillingAccounts.clientUserId, clientUserId)
				)
			)
			.limit(1)
		if (!row) return null
		const [charge] = await db
			.select({ id: clientBillingCharges.id })
			.from(clientBillingCharges)
			.where(
				and(
					eq(clientBillingCharges.appointmentId, appointmentId),
					eq(clientBillingCharges.kind, "charge"),
					isNull(clientBillingCharges.voidedAt)
				)
			)
			.limit(1)
		return {
			accountId: row.id,
			accountStatus: row.status,
			termsDays: row.termsDays,
			charged: Boolean(charge),
		}
	}

	// ---------------------------------------------------------------------------
	// Charges
	// ---------------------------------------------------------------------------

	/**
	 * Adds an accepted billed quote to the client's account. Idempotent per appointment: a second
	 * call returns the existing charge.
	 */
	async recordQuoteCharge(args: {
		enpUserId: string
		clientUserId: string
		appointmentId: string
		documentReviewRequestId?: string | null
		amountPhp: number
		description: string
		actorUserId?: string | null
	}): Promise<ChargeRow | null> {
		const [existing] = await db
			.select()
			.from(clientBillingCharges)
			.where(
				and(
					eq(clientBillingCharges.appointmentId, args.appointmentId),
					eq(clientBillingCharges.kind, "charge")
				)
			)
			.limit(1)
		if (existing) return existing
		if (args.amountPhp <= 0) return null

		const [account] = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.enpUserId, args.enpUserId),
					eq(clientBillingAccounts.clientUserId, args.clientUserId)
				)
			)
			.limit(1)
		if (!account) {
			throw new ORPCError("BAD_REQUEST", { message: "The client has no billing account with this notary" })
		}

		try {
			const [row] = await db
				.insert(clientBillingCharges)
				.values({
					accountId: account.id,
					appointmentId: args.appointmentId,
					documentReviewRequestId: args.documentReviewRequestId ?? null,
					kind: "charge",
					amountPhp: args.amountPhp,
					description: args.description,
					createdByUserId: args.actorUserId ?? null,
				})
				.returning()
			this.emit([account.clientUserId, account.enpUserId], "client-billing:account-updated", {
				accountId: account.id,
			})
			return row ?? null
		} catch (e) {
			if (!isUniqueViolation(e)) throw e
			const [row] = await db
				.select()
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.appointmentId, args.appointmentId),
						eq(clientBillingCharges.kind, "charge")
					)
				)
				.limit(1)
			return row ?? null
		}
	}

	/**
	 * Reverses the billed charge of a cancelled appointment. Unbilled charges are voided; charges
	 * already on a statement get an offsetting credit on the next statement.
	 */
	async voidChargeForAppointment(appointmentId: string, actorUserId?: string | null): Promise<void> {
		const [charge] = await db
			.select()
			.from(clientBillingCharges)
			.where(
				and(
					eq(clientBillingCharges.appointmentId, appointmentId),
					eq(clientBillingCharges.kind, "charge"),
					isNull(clientBillingCharges.voidedAt)
				)
			)
			.limit(1)
		if (!charge) return

		const now = new Date()
		if (!charge.statementId) {
			await db
				.update(clientBillingCharges)
				.set({ voidedAt: now })
				.where(eq(clientBillingCharges.id, charge.id))
		} else {
			await db.transaction(async tx => {
				await tx
					.update(clientBillingCharges)
					.set({ voidedAt: now })
					.where(eq(clientBillingCharges.id, charge.id))
				await tx.insert(clientBillingCharges).values({
					accountId: charge.accountId,
					appointmentId,
					documentReviewRequestId: charge.documentReviewRequestId,
					kind: "adjustment",
					amountPhp: -charge.amountPhp,
					description: `Credit: cancelled — ${charge.description}`,
					createdByUserId: actorUserId ?? null,
				})
			})
		}

		const [account] = await db
			.select({ clientUserId: clientBillingAccounts.clientUserId, enpUserId: clientBillingAccounts.enpUserId })
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.id, charge.accountId))
			.limit(1)
		if (account) {
			this.emit([account.clientUserId, account.enpUserId], "client-billing:account-updated", {
				accountId: charge.accountId,
			})
		}
	}

	async addAdjustment(
		ctx: QlegalSessionContext | null,
		input: AddClientBillingAdjustmentInput
	): Promise<ClientBillingAccountDetail> {
		const account = await this.loadAccountForEnp(ctx, input.accountId)
		await db.insert(clientBillingCharges).values({
			accountId: account.id,
			kind: "adjustment",
			amountPhp: input.amountPhp,
			description: input.description.trim(),
			createdByUserId: ctx!.userId,
		})
		this.emit([account.clientUserId, account.enpUserId], "client-billing:account-updated", {
			accountId: account.id,
		})
		return this.accountDetail(account)
	}

	// ---------------------------------------------------------------------------
	// Statements
	// ---------------------------------------------------------------------------

	async getStatement(
		ctx: QlegalSessionContext | null,
		statementId: string
	): Promise<ClientBillingStatementDetail> {
		const { statement, account } = await this.loadStatementForViewer(ctx, statementId, "either")
		const [accountView, charges, payments, enp] = await Promise.all([
			this.accountView(account),
			db
				.select()
				.from(clientBillingCharges)
				.where(eq(clientBillingCharges.statementId, statement.id))
				.orderBy(clientBillingCharges.chargedAt),
			db
				.select()
				.from(clientBillingPayments)
				.where(eq(clientBillingPayments.statementId, statement.id))
				.orderBy(desc(clientBillingPayments.createdAt)),
			db
				.select({ details: enpProfiles.externalPaymentDetails })
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, account.enpUserId))
				.limit(1),
		])
		return {
			account: accountView,
			statement: toStatementView(statement),
			charges: charges.map(toChargeView),
			payments: payments.map(toPaymentView),
			enpPaymentDetails: (enp[0]?.details as ExternalPaymentDetails | null | undefined) ?? null,
		}
	}

	async voidStatement(
		ctx: QlegalSessionContext | null,
		statementId: string
	): Promise<ClientBillingStatement> {
		const { statement, account } = await this.loadStatementForViewer(ctx, statementId, "enp")
		if (statement.status === "void") return toStatementView(statement)
		if (statement.paymentsPhp > 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This statement has confirmed payments and can't be voided",
			})
		}
		const now = new Date()
		const updated = await db.transaction(async tx => {
			await tx
				.update(clientBillingCharges)
				.set({ statementId: null })
				.where(eq(clientBillingCharges.statementId, statement.id))
			await tx
				.update(clientBillingPayments)
				.set({ status: "rejected", rejectReason: "Statement was voided", updatedAt: now })
				.where(
					and(
						eq(clientBillingPayments.statementId, statement.id),
						eq(clientBillingPayments.status, "submitted")
					)
				)
			const [row] = await tx
				.update(clientBillingStatements)
				.set({ status: "void", updatedAt: now })
				.where(eq(clientBillingStatements.id, statement.id))
				.returning()
			return row!
		})
		this.emit([account.clientUserId, account.enpUserId], "client-billing:statement-updated", {
			statementId: statement.id,
			accountId: account.id,
		})
		return toStatementView(updated)
	}

	async listMyAccounts(ctx: QlegalSessionContext | null): Promise<{ items: ClientBillingAccount[] }> {
		const userId = requireUserId(ctx)
		const rows = await db
			.select()
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.clientUserId, userId))
			.orderBy(desc(clientBillingAccounts.updatedAt))
		return { items: await this.buildAccountViews(rows) }
	}

	async listMyStatements(
		ctx: QlegalSessionContext | null,
		input: ListMyClientBillingStatementsInput
	): Promise<ListMyClientBillingStatementsResult> {
		const userId = requireUserId(ctx)
		const rows = await db
			.select({ statement: clientBillingStatements, enpName: users.name })
			.from(clientBillingStatements)
			.innerJoin(clientBillingAccounts, eq(clientBillingAccounts.id, clientBillingStatements.accountId))
			.innerJoin(users, eq(users.id, clientBillingAccounts.enpUserId))
			.where(
				and(
					eq(clientBillingAccounts.clientUserId, userId),
					input.accountId ? eq(clientBillingAccounts.id, input.accountId) : undefined
				)
			)
			.orderBy(desc(clientBillingStatements.periodStart))
			.limit(100)
		return {
			items: rows.map(r => ({ ...toStatementView(r.statement), enpName: r.enpName })),
		}
	}

	// ---------------------------------------------------------------------------
	// Payments
	// ---------------------------------------------------------------------------

	async submitStatementPayment(
		ctx: QlegalSessionContext | null,
		input: SubmitClientBillingPaymentInput
	): Promise<ClientBillingPayment> {
		const userId = requireUserId(ctx)
		const { statement, account } = await this.loadStatementForViewer(ctx, input.statementId, "client")
		if (!OPEN_STATEMENT_STATUSES.includes(statement.status)) {
			throw new ORPCError("BAD_REQUEST", { message: "This statement is not awaiting payment" })
		}
		const [proof] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.proofFileObjectId),
					eq(fileObjects.ownerUserId, userId),
					eq(fileObjects.purpose, "billing_payment_proof"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!proof) throw new ORPCError("BAD_REQUEST", { message: "Upload your proof of payment first" })

		const [row] = await db
			.insert(clientBillingPayments)
			.values({
				accountId: account.id,
				statementId: statement.id,
				amountPhp: input.amountPhp,
				method: input.method,
				referenceNo: input.referenceNo.trim(),
				proofFileObjectId: input.proofFileObjectId,
				status: "submitted",
				submittedByUserId: userId,
			})
			.returning()

		const people = await this.namesFor([account.clientUserId, account.enpUserId])
		await this.notifyUser(
			account.enpUserId,
			"client_billing_payment_submitted",
			{
				clientName: people.get(account.clientUserId)?.name ?? "A client",
				period: billingPeriodLabel(statement.periodStart),
				amountPhp: formatPhp(input.amountPhp),
				url: `${publicAppUrl()}/billing-accounts/${account.id}`,
			},
			"client-billing:payment-updated",
			{ accountId: account.id, statementId: statement.id }
		)
		this.emit([account.clientUserId], "client-billing:payment-updated", {
			accountId: account.id,
			statementId: statement.id,
		})
		return toPaymentView(row!)
	}

	async confirmPayment(
		ctx: QlegalSessionContext | null,
		paymentId: string
	): Promise<ClientBillingPayment> {
		const { payment, account } = await this.loadPaymentForEnp(ctx, paymentId)
		if (payment.status === "confirmed") return toPaymentView(payment)
		if (payment.status !== "submitted") {
			throw new ORPCError("BAD_REQUEST", { message: "Only submitted payments can be confirmed" })
		}
		const now = new Date()
		const [row] = await db
			.update(clientBillingPayments)
			.set({ status: "confirmed", confirmedByUserId: ctx!.userId, confirmedAt: now, updatedAt: now })
			.where(and(eq(clientBillingPayments.id, payment.id), eq(clientBillingPayments.status, "submitted")))
			.returning()
		if (!row) throw new ORPCError("CONFLICT", { message: "This payment was already reviewed" })
		const statement = await this.recomputeStatementPayments(row.statementId)
		await this.notifyPaymentDecision(account, statement, row, "client_billing_payment_confirmed")
		return toPaymentView(row)
	}

	async rejectPayment(
		ctx: QlegalSessionContext | null,
		input: RejectClientBillingPaymentInput
	): Promise<ClientBillingPayment> {
		const { payment, account } = await this.loadPaymentForEnp(ctx, input.paymentId)
		if (payment.status !== "submitted") {
			throw new ORPCError("BAD_REQUEST", { message: "Only submitted payments can be rejected" })
		}
		const [row] = await db
			.update(clientBillingPayments)
			.set({ status: "rejected", rejectReason: input.reason.trim(), updatedAt: new Date() })
			.where(and(eq(clientBillingPayments.id, payment.id), eq(clientBillingPayments.status, "submitted")))
			.returning()
		if (!row) throw new ORPCError("CONFLICT", { message: "This payment was already reviewed" })
		const [statement] = await db
			.select()
			.from(clientBillingStatements)
			.where(eq(clientBillingStatements.id, row.statementId))
			.limit(1)
		await this.notifyPaymentDecision(account, statement!, row, "client_billing_payment_rejected", {
			reason: row.rejectReason ?? "",
		})
		return toPaymentView(row)
	}

	async recordManualPayment(
		ctx: QlegalSessionContext | null,
		input: RecordClientBillingPaymentInput
	): Promise<ClientBillingPayment> {
		const { statement, account } = await this.loadStatementForViewer(ctx, input.statementId, "enp")
		if (!OPEN_STATEMENT_STATUSES.includes(statement.status)) {
			throw new ORPCError("BAD_REQUEST", { message: "This statement is not awaiting payment" })
		}
		const now = new Date()
		const [row] = await db
			.insert(clientBillingPayments)
			.values({
				accountId: account.id,
				statementId: statement.id,
				amountPhp: input.amountPhp,
				method: input.method,
				referenceNo: input.referenceNo?.trim() || null,
				status: "confirmed",
				submittedByUserId: ctx!.userId,
				confirmedByUserId: ctx!.userId,
				confirmedAt: now,
			})
			.returning()
		const updated = await this.recomputeStatementPayments(statement.id)
		await this.notifyPaymentDecision(account, updated, row!, "client_billing_payment_confirmed")
		return toPaymentView(row!)
	}

	async getPaymentProofUrl(
		ctx: QlegalSessionContext | null,
		paymentId: string
	): Promise<ClientBillingPaymentProofUrl> {
		const userId = requireUserId(ctx)
		const [row] = await db
			.select({ payment: clientBillingPayments, account: clientBillingAccounts })
			.from(clientBillingPayments)
			.innerJoin(clientBillingAccounts, eq(clientBillingAccounts.id, clientBillingPayments.accountId))
			.where(eq(clientBillingPayments.id, paymentId))
			.limit(1)
		const allowed =
			row &&
			(row.account.clientUserId === userId || (await this.canActForEnp(userId, row.account.enpUserId)))
		if (!allowed || !row.payment.proofFileObjectId) {
			throw new ORPCError("NOT_FOUND", { message: "No proof of payment was submitted" })
		}
		const [file] = await db
			.select({ mime: fileObjects.mime })
			.from(fileObjects)
			.where(eq(fileObjects.id, row.payment.proofFileObjectId))
			.limit(1)
		const { url } = await this.files.getSignedDownloadUrlById(row.payment.proofFileObjectId, 300)
		return { url, mimeType: file?.mime ?? null }
	}

	/** Re-sums confirmed payments onto the statement and re-derives its status. */
	private async recomputeStatementPayments(statementId: string): Promise<StatementRow> {
		const [sum] = await db
			.select({ totalPhp: sql<number>`coalesce(sum(${clientBillingPayments.amountPhp}), 0)::int` })
			.from(clientBillingPayments)
			.where(
				and(
					eq(clientBillingPayments.statementId, statementId),
					eq(clientBillingPayments.status, "confirmed")
				)
			)
		const [current] = await db
			.select()
			.from(clientBillingStatements)
			.where(eq(clientBillingStatements.id, statementId))
			.limit(1)
		if (!current) throw new ORPCError("NOT_FOUND", { message: "Statement not found" })
		const now = new Date()
		const paymentsPhp = Number(sum?.totalPhp ?? 0)
		const status = deriveStatementStatus({
			current: current.status,
			totalDuePhp: current.totalDuePhp,
			paymentsPhp,
			dueAt: current.dueAt,
			now,
		})
		const [row] = await db
			.update(clientBillingStatements)
			.set({
				paymentsPhp,
				status,
				paidAt: status === "paid" ? (current.paidAt ?? now) : null,
				updatedAt: now,
			})
			.where(eq(clientBillingStatements.id, statementId))
			.returning()
		return row!
	}

	// ---------------------------------------------------------------------------
	// Cron cycles
	// ---------------------------------------------------------------------------

	/**
	 * Bills each account's unbilled charges from before the end of last month (Asia/Manila).
	 * Idempotent per account and period.
	 */
	async runStatementIssueCycle(now = new Date()): Promise<{ created: number; skipped: number }> {
		const period = previousBillingPeriod(now)
		const candidates = await db
			.selectDistinct({ accountId: clientBillingCharges.accountId })
			.from(clientBillingCharges)
			.where(
				and(
					isNull(clientBillingCharges.statementId),
					isNull(clientBillingCharges.voidedAt),
					lt(clientBillingCharges.chargedAt, period.periodEnd)
				)
			)

		let created = 0
		let skipped = 0
		for (const { accountId } of candidates) {
			try {
				const statement = await this.issueStatementForAccount(accountId, period, now)
				if (statement) {
					created += 1
					await this.notifyStatement(statement, "client_billing_statement_issued")
				} else {
					skipped += 1
				}
			} catch (e) {
				skipped += 1
				this.log.warn(`client billing statement failed account=${accountId}: ${errorMessage(e)}`)
			}
		}
		return { created, skipped }
	}

	private async issueStatementForAccount(
		accountId: string,
		period: { periodStart: Date; periodEnd: Date },
		now: Date
	): Promise<StatementRow | null> {
		return db.transaction(async tx => {
			const [account] = await tx
				.select()
				.from(clientBillingAccounts)
				.where(eq(clientBillingAccounts.id, accountId))
				.limit(1)
			if (!account) return null

			const [existing] = await tx
				.select({ id: clientBillingStatements.id })
				.from(clientBillingStatements)
				.where(
					and(
						eq(clientBillingStatements.accountId, accountId),
						eq(clientBillingStatements.periodStart, period.periodStart)
					)
				)
				.limit(1)
			if (existing) return null

			const charges = await tx
				.select()
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.accountId, accountId),
						isNull(clientBillingCharges.statementId),
						isNull(clientBillingCharges.voidedAt),
						lt(clientBillingCharges.chargedAt, period.periodEnd)
					)
				)
			const totalPhp = sumChargesPhp(charges)
			if (!shouldIssueStatement(totalPhp, charges.length)) return null

			const open = await tx
				.select({
					status: clientBillingStatements.status,
					totalDuePhp: clientBillingStatements.totalDuePhp,
					paymentsPhp: clientBillingStatements.paymentsPhp,
				})
				.from(clientBillingStatements)
				.where(
					and(
						eq(clientBillingStatements.accountId, accountId),
						inArray(clientBillingStatements.status, OPEN_STATEMENT_STATUSES)
					)
				)

			const [statement] = await tx
				.insert(clientBillingStatements)
				.values({
					accountId,
					periodStart: period.periodStart,
					periodEnd: period.periodEnd,
					previousBalancePhp: outstandingPhp(0, open),
					newChargesPhp: totalPhp,
					paymentsPhp: 0,
					totalDuePhp: totalPhp,
					status: "issued",
					issuedAt: now,
					dueAt: statementDueAt(now, account.termsDays),
				})
				.returning()
			await tx
				.update(clientBillingCharges)
				.set({ statementId: statement!.id })
				.where(
					inArray(
						clientBillingCharges.id,
						charges.map(c => c.id)
					)
				)
			return statement!
		})
	}

	/** Due-soon reminders and overdue marking for open statements. */
	async runOverdueCycle(now = new Date()): Promise<{ reminded: number; overdue: number }> {
		const open = await db
			.select()
			.from(clientBillingStatements)
			.where(inArray(clientBillingStatements.status, ["issued", "partially_paid"]))

		let reminded = 0
		let overdue = 0
		for (const statement of open) {
			try {
				if (statement.dueAt.getTime() < now.getTime()) {
					const [row] = await db
						.update(clientBillingStatements)
						.set({ status: "overdue", overdueNotifiedAt: now, updatedAt: now })
						.where(
							and(
								eq(clientBillingStatements.id, statement.id),
								inArray(clientBillingStatements.status, ["issued", "partially_paid"])
							)
						)
						.returning()
					if (row) {
						overdue += 1
						await this.notifyStatement(row, "client_billing_statement_overdue")
					}
				} else if (
					!statement.reminderSentAt &&
					isDueWithin(statement.dueAt, now, REMINDER_DAYS_BEFORE_DUE)
				) {
					const [row] = await db
						.update(clientBillingStatements)
						.set({ reminderSentAt: now, updatedAt: now })
						.where(
							and(
								eq(clientBillingStatements.id, statement.id),
								isNull(clientBillingStatements.reminderSentAt)
							)
						)
						.returning()
					if (row) {
						reminded += 1
						await this.notifyStatement(row, "client_billing_statement_reminder")
					}
				}
			} catch (e) {
				this.log.warn(`client billing overdue cycle failed statement=${statement.id}: ${errorMessage(e)}`)
			}
		}
		return { reminded, overdue }
	}

	// ---------------------------------------------------------------------------
	// Notifications
	// ---------------------------------------------------------------------------

	private emit(userIds: string[], event: string, payload: Record<string, unknown>): void {
		for (const userId of new Set(userIds)) {
			try {
				this.events.emitToUser(userId, event, payload)
			} catch (e) {
				this.log.warn(`client billing socket notify failed: ${errorMessage(e)}`)
			}
		}
	}

	private async namesFor(
		userIds: string[]
	): Promise<Map<string, { name: string; email: string }>> {
		const rows = await db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(users)
			.where(inArray(users.id, [...new Set(userIds)]))
		return new Map(rows.map(r => [r.id, { name: r.name, email: r.email }]))
	}

	private async notifyUser(
		userId: string,
		template: TransactionalEmailTemplate,
		vars: Record<string, string>,
		event: string,
		payload: Record<string, unknown>
	): Promise<void> {
		this.emit([userId], event, payload)
		try {
			const [user] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, userId))
				.limit(1)
			if (!user?.email) return
			await this.email.sendTransactional(user.email, template, { name: user.name, ...vars })
		} catch (e) {
			this.log.warn(`client billing email ${template} failed user=${userId}: ${errorMessage(e)}`)
		}
	}

	private async notifyStatement(
		statement: StatementRow,
		template:
			| "client_billing_statement_issued"
			| "client_billing_statement_reminder"
			| "client_billing_statement_overdue"
	): Promise<void> {
		const [account] = await db
			.select()
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.id, statement.accountId))
			.limit(1)
		if (!account) return
		const people = await this.namesFor([account.enpUserId])
		const amount = template === "client_billing_statement_issued" ? statement.totalDuePhp : statementBalancePhp(statement)
		await this.notifyUser(
			account.clientUserId,
			template,
			{
				enpName: people.get(account.enpUserId)?.name ?? "your notary",
				period: billingPeriodLabel(statement.periodStart),
				amountPhp: formatPhp(amount),
				dueDate: formatDate(statement.dueAt),
				url: `${publicAppUrl()}/billing-statements/${statement.id}`,
			},
			"client-billing:statement-updated",
			{ statementId: statement.id, accountId: account.id }
		)
		this.emit([account.enpUserId], "client-billing:statement-updated", {
			statementId: statement.id,
			accountId: account.id,
		})
	}

	private async notifyPaymentDecision(
		account: AccountRow,
		statement: StatementRow,
		payment: PaymentRow,
		template: "client_billing_payment_confirmed" | "client_billing_payment_rejected",
		extraVars: Record<string, string> = {}
	): Promise<void> {
		const people = await this.namesFor([account.enpUserId])
		await this.notifyUser(
			account.clientUserId,
			template,
			{
				enpName: people.get(account.enpUserId)?.name ?? "your notary",
				period: billingPeriodLabel(statement.periodStart),
				amountPhp: formatPhp(payment.amountPhp),
				url: `${publicAppUrl()}/billing-statements/${statement.id}`,
				...extraVars,
			},
			"client-billing:payment-updated",
			{ accountId: account.id, statementId: statement.id }
		)
		this.emit([account.enpUserId], "client-billing:payment-updated", {
			accountId: account.id,
			statementId: statement.id,
		})
	}
}
