import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, gte, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm"

import {
	BILLING_ARRANGEMENT_PLATFORM_FEE_MESSAGE,
	type ClientBillingAccount,
	type ClientBillingAccountDetail,
	type ClientBillingAvailableCompany,
	type ClientBillingCharge,
	type ClientBillingEligibility,
	type ClientBillingEligibleClient,
	type ClientBillingIneligibleReason,
	type ClientBillingRetainer,
	type ClientBillingStatement,
	type ClientBillingStatementDetail,
	type EndClientBillingRetainerInput,
	type GetClientBillingEligibilityInput,
	type GrantClientBillingAccountInput,
	type ListAvailableBillingCompaniesInput,
	type ListAvailableBillingCompaniesResult,
	type ListClientBillingAccountsInput,
	type ListClientBillingEligibleClientsInput,
	type ListMyClientBillingStatementsInput,
	type ListMyClientBillingStatementsResult,
	type SetClientBillingRetainerInput,
	type UpdateClientBillingAccountInput,
	type UpdateClientBillingRetainerCoverageInput,
} from "@repo/contracts"
import {
	appointments,
	clientBillingAccounts,
	clientBillingCharges,
	clientBillingRetainers,
	clientBillingStatements,
	documentReviewRequests,
	enpProfiles,
	subOrgs,
	users,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { EventsService } from "@/modules/v1/events/events.service"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import {
	isFirmEnpManagedBySubOrgAdmin,
	managedFirmSubOrgIdForEnp,
} from "@/modules/v1/sub-org-tokens/lib/firm-enp-token-scope"

import {
	billingPeriodContaining,
	billingPeriodLabel,
	manilaDateStart,
	previousBillingPeriod,
} from "./lib/billing-period"
import { enpCanUseBillingAccount } from "./lib/firm-billing-access"
import { retainerChargeToInsert } from "./lib/retainer-agreement"
import { retainerPoolCoversAmount, retainerPoolRemainingPhp } from "./lib/retainer-pool"
import { arrangementTotalPhp, PLATFORM_DUE_PHP } from "./lib/statement-math"

type AccountRow = typeof clientBillingAccounts.$inferSelect
type ChargeRow = typeof clientBillingCharges.$inferSelect
type StatementRow = typeof clientBillingStatements.$inferSelect
type RetainerRow = typeof clientBillingRetainers.$inferSelect

function iso(d: Date): string {
	return d.toISOString()
}

function isUniqueViolation(e: unknown): boolean {
	const err = e as { code?: string; cause?: { code?: string } } | null
	return err?.code === "23505" || err?.cause?.code === "23505"
}

function requireUserId(ctx: QlegalSessionContext | null): string {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return ctx.userId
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
		usedByClientUserId: row.usedByClientUserId ?? null,
		usedByClientName: row.usedByClientName ?? null,
	}
}

function normalizeCompanyName(name: string): string {
	return name.trim().replace(/\s+/g, " ")
}

function toRetainerView(row: RetainerRow, usedPhp = 0): ClientBillingRetainer {
	const used = Math.max(0, Math.floor(usedPhp))
	return {
		id: row.id,
		accountId: row.accountId,
		monthlyAmountPhp: row.monthlyAmountPhp,
		coverage: row.coverage,
		startsAt: iso(row.startsAt),
		endsAt: row.endsAt ? iso(row.endsAt) : null,
		status: row.status,
		usedPhp: used,
		remainingPhp: retainerPoolRemainingPhp(row.monthlyAmountPhp, used),
	}
}

function toStatementView(row: StatementRow): ClientBillingStatement {
	return {
		id: row.id,
		accountId: row.accountId,
		periodStart: iso(row.periodStart),
		periodEnd: iso(row.periodEnd),
		periodLabel: billingPeriodLabel(row.periodStart),
		arrangementPhp: row.arrangementPhp,
		platformDuePhp: PLATFORM_DUE_PHP,
		status: row.status,
		issuedAt: iso(row.issuedAt),
	}
}

@Injectable()
export class ClientBillingService {
	private readonly log = new Logger(ClientBillingService.name)

	constructor(
		private readonly events: EventsService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	private async canActForEnp(userId: string, enpUserId: string | null | undefined): Promise<boolean> {
		if (!enpUserId) return false
		if (userId === enpUserId) return true
		return secretaryCanActForEnp(userId, enpUserId)
	}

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

	private static readonly FIRM_ENP_MANAGE_MESSAGE =
		"Your firm admin manages billing arrangements. Firm ENPs can only use them when quoting."

	/** Firm ENPs (and secretaries acting for them) cannot grant or edit retainers. */
	private async assertFirmEnpCannotManageBilling(enpUserId: string): Promise<void> {
		if (await isFirmEnpManagedBySubOrgAdmin(enpUserId)) {
			throw new ORPCError("FORBIDDEN", { message: ClientBillingService.FIRM_ENP_MANAGE_MESSAGE })
		}
	}

	private requireFirmAdminScope(ctx: QlegalSessionContext | null): string {
		requireUserId(ctx)
		const ids = tenantSubOrgIds(ctx)
		if (!ids || ids.length === 0) {
			throw new ORPCError("FORBIDDEN", { message: "No sub-organization is assigned to this admin" })
		}
		const firmId = ids[0]
		if (!firmId || ids.length !== 1) {
			throw new ORPCError("FORBIDDEN", {
				message: "Billing arrangement management requires exactly one firm",
			})
		}
		return firmId
	}

	private async canAccessAccountAsEnp(userId: string, account: AccountRow): Promise<boolean> {
		if (account.enpUserId && (await this.canActForEnp(userId, account.enpUserId))) return true
		if (!account.enpUserId && account.workspaceSubOrgId) {
			const firmId = await managedFirmSubOrgIdForEnp(userId)
			if (firmId && firmId === account.workspaceSubOrgId) return true
		}
		return false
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
		if (!account || !(await this.canAccessAccountAsEnp(userId, account))) {
			throw new ORPCError("NOT_FOUND", { message: "Billing account not found" })
		}
		return account
	}

	private async loadFirmAccount(
		ctx: QlegalSessionContext | null,
		accountId: string
	): Promise<AccountRow> {
		const firmId = this.requireFirmAdminScope(ctx)
		const [account] = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.id, accountId),
					eq(clientBillingAccounts.workspaceSubOrgId, firmId),
					isNull(clientBillingAccounts.enpUserId)
				)
			)
			.limit(1)
		if (!account) {
			throw new ORPCError("NOT_FOUND", { message: "Billing account not found" })
		}
		return account
	}

	private async namesFor(userIds: Array<string | null | undefined>): Promise<
		Map<string, { name: string; email: string }>
	> {
		const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))]
		if (ids.length === 0) return new Map()
		const rows = await db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(users)
			.where(inArray(users.id, ids))
		return new Map(rows.map(row => [row.id, { name: row.name, email: row.email }]))
	}

	private async firmNamesFor(
		firmIds: Array<string | null | undefined>
	): Promise<Map<string, string>> {
		const ids = [...new Set(firmIds.filter((id): id is string => Boolean(id)))]
		if (ids.length === 0) return new Map()
		const rows = await db
			.select({ id: subOrgs.id, name: subOrgs.name })
			.from(subOrgs)
			.where(inArray(subOrgs.id, ids))
		return new Map(rows.map(row => [row.id, row.name]))
	}

	private async unbilledByAccount(accountIds: string[]): Promise<Map<string, number>> {
		const totals = new Map<string, number>()
		if (accountIds.length === 0) return totals
		const rows = await db
			.select({
				accountId: clientBillingCharges.accountId,
				total: sql<number>`coalesce(sum(${clientBillingCharges.amountPhp}), 0)`,
			})
			.from(clientBillingCharges)
			.where(
				and(
					inArray(clientBillingCharges.accountId, accountIds),
					isNull(clientBillingCharges.statementId),
					eq(clientBillingCharges.kind, "charge")
				)
			)
			.groupBy(clientBillingCharges.accountId)
		for (const row of rows) totals.set(row.accountId, Math.max(0, Number(row.total) || 0))
		return totals
	}

	private async activeRetainersByAccount(accountIds: string[]): Promise<Map<string, RetainerRow>> {
		const byAccount = new Map<string, RetainerRow>()
		if (accountIds.length === 0) return byAccount
		const rows = await db
			.select()
			.from(clientBillingRetainers)
			.where(
				and(
					inArray(clientBillingRetainers.accountId, accountIds),
					eq(clientBillingRetainers.status, "active")
				)
			)
		for (const row of rows) byAccount.set(row.accountId, row)
		return byAccount
	}

	private async retainerUsageByRetainerIds(
		retainerIds: string[],
		periodStart: Date,
		periodEnd: Date
	): Promise<Map<string, number>> {
		const used = new Map<string, number>()
		if (retainerIds.length === 0) return used
		const rows = await db
			.select({
				retainerId: clientBillingCharges.retainerId,
				total: sql<number>`coalesce(sum(${clientBillingCharges.amountPhp}), 0)`,
			})
			.from(clientBillingCharges)
			.where(
				and(
					inArray(clientBillingCharges.retainerId, retainerIds),
					eq(clientBillingCharges.kind, "retainer_usage"),
					gte(clientBillingCharges.chargedAt, periodStart),
					lt(clientBillingCharges.chargedAt, periodEnd)
				)
			)
			.groupBy(clientBillingCharges.retainerId)
		for (const row of rows) {
			if (row.retainerId) used.set(row.retainerId, Math.max(0, Number(row.total) || 0))
		}
		return used
	}

	private async accountView(
		row: AccountRow,
		names?: Map<string, { name: string; email: string }>,
		unbilled?: Map<string, number>,
		activeByAccount?: Map<string, RetainerRow>,
		usageByRetainer?: Map<string, number>,
		firmNames?: Map<string, string>
	): Promise<ClientBillingAccount> {
		const nameIds = [row.enpUserId, ...(row.clientUserId ? [row.clientUserId] : [])]
		const people = names ?? (await this.namesFor(nameIds))
		const orgs =
			firmNames ??
			(row.enpUserId ? new Map() : await this.firmNamesFor([row.workspaceSubOrgId]))
		const unbilledPhp = unbilled ?? (await this.unbilledByAccount([row.id]))
		const retainers = activeByAccount ?? (await this.activeRetainersByAccount([row.id]))
		const client = row.clientUserId ? people.get(row.clientUserId) : undefined
		const active = retainers.get(row.id) ?? null
		let usedMap = usageByRetainer
		if (!usedMap && active) {
			const { periodStart, periodEnd } = billingPeriodContaining(new Date())
			usedMap = await this.retainerUsageByRetainerIds([active.id], periodStart, periodEnd)
		}
		const firmLabel =
			row.workspaceSubOrgId && orgs.get(row.workspaceSubOrgId)
				? orgs.get(row.workspaceSubOrgId)!
				: "Firm"
		return {
			id: row.id,
			enpUserId: row.enpUserId ?? null,
			enpName: row.enpUserId ? (people.get(row.enpUserId)?.name ?? "ENP") : firmLabel,
			workspaceSubOrgId: row.workspaceSubOrgId ?? null,
			clientUserId: row.clientUserId ?? null,
			clientName: client?.name ?? null,
			clientEmail: client?.email ?? null,
			status: row.status,
			termsDays: row.termsDays,
			companyName: row.companyName ?? null,
			notes: row.notes,
			arrangementUnbilledPhp: unbilledPhp.get(row.id) ?? 0,
			platformDuePhp: PLATFORM_DUE_PHP,
			activeRetainer: active ? toRetainerView(active, usedMap?.get(active.id) ?? 0) : null,
			createdAt: iso(row.createdAt),
		}
	}

	async listAccounts(
		ctx: QlegalSessionContext | null,
		input: ListClientBillingAccountsInput
	): Promise<{ items: ClientBillingAccount[] }> {
		const enpUserId = await this.resolveEnpActor(ctx)
		const firmId = await managedFirmSubOrgIdForEnp(enpUserId)
		const ownershipFilter = firmId
			? or(
					eq(clientBillingAccounts.enpUserId, enpUserId),
					and(
						isNull(clientBillingAccounts.enpUserId),
						eq(clientBillingAccounts.workspaceSubOrgId, firmId)
					)
				)
			: eq(clientBillingAccounts.enpUserId, enpUserId)
		const rows = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(ownershipFilter, input.status ? eq(clientBillingAccounts.status, input.status) : undefined)
			)
			.orderBy(desc(clientBillingAccounts.updatedAt))
		const names = await this.namesFor(
			rows.flatMap(row => [row.enpUserId, ...(row.clientUserId ? [row.clientUserId] : [])])
		)
		const firmNames = await this.firmNamesFor(rows.map(row => row.workspaceSubOrgId))
		const accountIds = rows.map(row => row.id)
		const [unbilled, activeRetainers] = await Promise.all([
			this.unbilledByAccount(accountIds),
			this.activeRetainersByAccount(accountIds),
		])
		const { periodStart, periodEnd } = billingPeriodContaining(new Date())
		const usageByRetainer = await this.retainerUsageByRetainerIds(
			[...activeRetainers.values()].map(retainer => retainer.id),
			periodStart,
			periodEnd
		)
		return {
			items: await Promise.all(
				rows.map(row =>
					this.accountView(row, names, unbilled, activeRetainers, usageByRetainer, firmNames)
				)
			),
		}
	}

	async getAccount(
		ctx: QlegalSessionContext | null,
		accountId: string
	): Promise<ClientBillingAccountDetail> {
		const account = await this.loadAccountForEnp(ctx, accountId)
		const [charges, usageCharges, statements, retainers] = await Promise.all([
			db
				.select()
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.accountId, account.id),
						isNull(clientBillingCharges.statementId),
						eq(clientBillingCharges.kind, "charge")
					)
				)
				.orderBy(desc(clientBillingCharges.chargedAt)),
			db
				.select()
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.accountId, account.id),
						eq(clientBillingCharges.kind, "retainer_usage")
					)
				)
				.orderBy(desc(clientBillingCharges.chargedAt))
				.limit(100),
			db
				.select()
				.from(clientBillingStatements)
				.where(eq(clientBillingStatements.accountId, account.id))
				.orderBy(desc(clientBillingStatements.periodStart)),
			db
				.select()
				.from(clientBillingRetainers)
				.where(eq(clientBillingRetainers.accountId, account.id))
				.orderBy(desc(clientBillingRetainers.startsAt)),
		])
		const active = new Map<string, RetainerRow>()
		const current = retainers.find(row => row.status === "active")
		if (current) active.set(account.id, current)
		const { periodStart, periodEnd } = billingPeriodContaining(new Date())
		const usageByRetainer = await this.retainerUsageByRetainerIds(
			retainers.map(retainer => retainer.id),
			periodStart,
			periodEnd
		)
		return {
			account: await this.accountView(account, undefined, undefined, active, usageByRetainer),
			retainers: retainers.map(retainer =>
				toRetainerView(retainer, usageByRetainer.get(retainer.id) ?? 0)
			),
			unbilledCharges: charges.map(toChargeView),
			retainerUsage: usageCharges.map(toChargeView),
			statements: statements.map(toStatementView),
		}
	}

	private async setRetainerOnAccount(
		account: AccountRow,
		input: SetClientBillingRetainerInput,
		actorUserId: string
	): Promise<ClientBillingRetainer> {
		if (account.status !== "active") {
			throw new ORPCError("BAD_REQUEST", {
				message: "A retainer can only be set on an active billing account.",
			})
		}
		const startsAt = manilaDateStart(input.startsOn)
		if (!startsAt) {
			throw new ORPCError("BAD_REQUEST", { message: "Enter a valid start date." })
		}
		const coverage = input.coverage.trim()
		const companyName =
			input.companyName !== undefined ? input.companyName.trim() || null : undefined
		const created = await db.transaction(async tx => {
			if (companyName !== undefined) {
				await tx
					.update(clientBillingAccounts)
					.set({ companyName, updatedAt: new Date() })
					.where(eq(clientBillingAccounts.id, account.id))
			}
			const [active] = await tx
				.select()
				.from(clientBillingRetainers)
				.where(
					and(
						eq(clientBillingRetainers.accountId, account.id),
						eq(clientBillingRetainers.status, "active")
					)
				)
				.limit(1)
			if (active && startsAt.getTime() <= active.startsAt.getTime()) {
				throw new ORPCError("BAD_REQUEST", {
					message: "The new retainer must start after the current one.",
				})
			}
			if (active) {
				await tx
					.update(clientBillingRetainers)
					.set({ status: "ended", endsAt: startsAt, updatedAt: new Date() })
					.where(eq(clientBillingRetainers.id, active.id))
			}
			const [row] = await tx
				.insert(clientBillingRetainers)
				.values({
					accountId: account.id,
					monthlyAmountPhp: input.monthlyAmountPhp,
					coverage,
					startsAt,
					status: "active",
					createdByUserId: actorUserId,
				})
				.returning()
			if (!row) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not save the retainer." })
			}
			return row
		})
		return toRetainerView(created, 0)
	}

	private async endRetainerOnAccount(account: AccountRow): Promise<ClientBillingRetainer> {
		const [active] = await db
			.select()
			.from(clientBillingRetainers)
			.where(
				and(
					eq(clientBillingRetainers.accountId, account.id),
					eq(clientBillingRetainers.status, "active")
				)
			)
			.limit(1)
		if (!active) {
			throw new ORPCError("NOT_FOUND", { message: "This account has no active retainer." })
		}
		const now = new Date()
		const endsAt = now.getTime() < active.startsAt.getTime() ? active.startsAt : now
		const [ended] = await db
			.update(clientBillingRetainers)
			.set({ status: "ended", endsAt, updatedAt: now })
			.where(eq(clientBillingRetainers.id, active.id))
			.returning()
		if (!ended) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not end the retainer." })
		}
		return toRetainerView(ended)
	}

	private async updateRetainerCoverageOnAccount(
		account: AccountRow,
		coverageRaw: string
	): Promise<ClientBillingRetainer> {
		const coverage = coverageRaw.trim()
		const [active] = await db
			.select()
			.from(clientBillingRetainers)
			.where(
				and(
					eq(clientBillingRetainers.accountId, account.id),
					eq(clientBillingRetainers.status, "active")
				)
			)
			.limit(1)
		if (!active) {
			throw new ORPCError("NOT_FOUND", { message: "This account has no active retainer." })
		}
		const [updated] = await db
			.update(clientBillingRetainers)
			.set({ coverage, updatedAt: new Date() })
			.where(eq(clientBillingRetainers.id, active.id))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not update retainer coverage.",
			})
		}
		const { periodStart, periodEnd } = billingPeriodContaining(new Date())
		const usedMap = await this.retainerUsageByRetainerIds([updated.id], periodStart, periodEnd)
		return toRetainerView(updated, usedMap.get(updated.id) ?? 0)
	}

	async setRetainer(
		ctx: QlegalSessionContext | null,
		input: SetClientBillingRetainerInput
	): Promise<ClientBillingRetainer> {
		const actorUserId = requireUserId(ctx)
		const enpUserId = await this.resolveEnpActor(ctx)
		await this.assertFirmEnpCannotManageBilling(enpUserId)
		const account = await this.loadAccountForEnp(ctx, input.accountId)
		if (!account.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: ClientBillingService.FIRM_ENP_MANAGE_MESSAGE })
		}
		return this.setRetainerOnAccount(account, input, actorUserId)
	}

	async endRetainer(
		ctx: QlegalSessionContext | null,
		input: EndClientBillingRetainerInput
	): Promise<ClientBillingRetainer> {
		const enpUserId = await this.resolveEnpActor(ctx)
		await this.assertFirmEnpCannotManageBilling(enpUserId)
		const account = await this.loadAccountForEnp(ctx, input.accountId)
		if (!account.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: ClientBillingService.FIRM_ENP_MANAGE_MESSAGE })
		}
		return this.endRetainerOnAccount(account)
	}

	async updateRetainerCoverage(
		ctx: QlegalSessionContext | null,
		input: UpdateClientBillingRetainerCoverageInput
	): Promise<ClientBillingRetainer> {
		const enpUserId = await this.resolveEnpActor(ctx)
		await this.assertFirmEnpCannotManageBilling(enpUserId)
		const account = await this.loadAccountForEnp(ctx, input.accountId)
		if (!account.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: ClientBillingService.FIRM_ENP_MANAGE_MESSAGE })
		}
		return this.updateRetainerCoverageOnAccount(account, input.coverage)
	}

	async grantAccount(
		ctx: QlegalSessionContext | null,
		input: GrantClientBillingAccountInput
	): Promise<ClientBillingAccount> {
		const actorUserId = requireUserId(ctx)
		const enpUserId = await this.resolveEnpActor(ctx)
		await this.assertFirmEnpCannotManageBilling(enpUserId)
		const companyName = normalizeCompanyName(input.companyName)
		if (!companyName) {
			throw new ORPCError("BAD_REQUEST", { message: "Enter the company name." })
		}

		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!enp)
			throw new ORPCError("FORBIDDEN", { message: "Only notaries can open billing accounts" })

		const now = new Date()
		const [existing] = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.enpUserId, enpUserId),
					sql`lower(trim(${clientBillingAccounts.companyName})) = ${companyName.toLowerCase()}`
				)
			)
			.limit(1)

		if (existing) {
			const [row] = await db
				.update(clientBillingAccounts)
				.set({
					status: "active",
					termsDays: input.termsDays,
					notes: input.notes?.trim() || null,
					companyName,
					clientUserId: null,
					updatedAt: now,
				})
				.where(eq(clientBillingAccounts.id, existing.id))
				.returning()
			this.events.emitToUser(enpUserId, "client-billing:account-updated", { accountId: row!.id })
			return this.accountView(row!)
		}

		try {
			const [row] = await db
				.insert(clientBillingAccounts)
				.values({
					enpUserId,
					clientUserId: null,
					workspaceSubOrgId: enp.subOrgId ?? null,
					createdByUserId: actorUserId,
					companyName,
					status: "active",
					termsDays: input.termsDays,
					notes: input.notes?.trim() || null,
				})
				.returning()
			this.events.emitToUser(enpUserId, "client-billing:account-updated", { accountId: row!.id })
			return this.accountView(row!)
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new ORPCError("CONFLICT", {
					message: "A billing company with this name already exists.",
				})
			}
			throw error
		}
	}

	async updateAccount(
		ctx: QlegalSessionContext | null,
		input: UpdateClientBillingAccountInput
	): Promise<ClientBillingAccount> {
		const enpUserId = await this.resolveEnpActor(ctx)
		await this.assertFirmEnpCannotManageBilling(enpUserId)
		const account = await this.loadAccountForEnp(ctx, input.accountId)
		if (!account.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: ClientBillingService.FIRM_ENP_MANAGE_MESSAGE })
		}
		const companyName =
			input.companyName === undefined
				? undefined
				: input.companyName === null
					? null
					: normalizeCompanyName(input.companyName) || null
		if (companyName !== undefined && companyName === null && !account.clientUserId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Company billing accounts need a company name.",
			})
		}
		try {
			const [row] = await db
				.update(clientBillingAccounts)
				.set({
					...(input.status !== undefined ? { status: input.status } : {}),
					...(input.termsDays !== undefined ? { termsDays: input.termsDays } : {}),
					...(companyName !== undefined ? { companyName } : {}),
					...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
					updatedAt: new Date(),
				})
				.where(eq(clientBillingAccounts.id, account.id))
				.returning()
			if (row!.clientUserId) {
				this.events.emitToUser(row!.clientUserId, "client-billing:account-updated", {
					accountId: row!.id,
				})
			}
			if (row!.enpUserId) {
				this.events.emitToUser(row!.enpUserId, "client-billing:account-updated", {
					accountId: row!.id,
				})
			}
			return this.accountView(row!)
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new ORPCError("CONFLICT", {
					message: "A billing company with this name already exists.",
				})
			}
			throw error
		}
	}

	async listFirmAccounts(
		ctx: QlegalSessionContext | null,
		input: ListClientBillingAccountsInput
	): Promise<{ items: ClientBillingAccount[] }> {
		const firmId = this.requireFirmAdminScope(ctx)
		const rows = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.workspaceSubOrgId, firmId),
					isNull(clientBillingAccounts.enpUserId),
					input.status ? eq(clientBillingAccounts.status, input.status) : undefined
				)
			)
			.orderBy(desc(clientBillingAccounts.updatedAt))
		const firmNames = await this.firmNamesFor([firmId])
		const accountIds = rows.map(row => row.id)
		const [unbilled, activeRetainers] = await Promise.all([
			this.unbilledByAccount(accountIds),
			this.activeRetainersByAccount(accountIds),
		])
		const { periodStart, periodEnd } = billingPeriodContaining(new Date())
		const usageByRetainer = await this.retainerUsageByRetainerIds(
			[...activeRetainers.values()].map(retainer => retainer.id),
			periodStart,
			periodEnd
		)
		return {
			items: await Promise.all(
				rows.map(row =>
					this.accountView(row, undefined, unbilled, activeRetainers, usageByRetainer, firmNames)
				)
			),
		}
	}

	async getFirmAccount(
		ctx: QlegalSessionContext | null,
		accountId: string
	): Promise<ClientBillingAccountDetail> {
		const account = await this.loadFirmAccount(ctx, accountId)
		const [charges, usageCharges, statements, retainers] = await Promise.all([
			db
				.select()
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.accountId, account.id),
						isNull(clientBillingCharges.statementId),
						eq(clientBillingCharges.kind, "charge")
					)
				)
				.orderBy(desc(clientBillingCharges.chargedAt)),
			db
				.select()
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.accountId, account.id),
						eq(clientBillingCharges.kind, "retainer_usage")
					)
				)
				.orderBy(desc(clientBillingCharges.chargedAt))
				.limit(50),
			db
				.select()
				.from(clientBillingStatements)
				.where(eq(clientBillingStatements.accountId, account.id))
				.orderBy(desc(clientBillingStatements.issuedAt))
				.limit(24),
			db
				.select()
				.from(clientBillingRetainers)
				.where(eq(clientBillingRetainers.accountId, account.id))
				.orderBy(desc(clientBillingRetainers.startsAt)),
		])
		const { periodStart, periodEnd } = billingPeriodContaining(new Date())
		const usageByRetainer = await this.retainerUsageByRetainerIds(
			retainers.filter(r => r.status === "active").map(r => r.id),
			periodStart,
			periodEnd
		)
		return {
			account: await this.accountView(account),
			retainers: retainers.map(r => toRetainerView(r, usageByRetainer.get(r.id) ?? 0)),
			unbilledCharges: charges.map(toChargeView),
			retainerUsage: usageCharges.map(toChargeView),
			statements: statements.map(toStatementView),
		}
	}

	async grantFirmAccount(
		ctx: QlegalSessionContext | null,
		input: GrantClientBillingAccountInput
	): Promise<ClientBillingAccount> {
		const actorUserId = requireUserId(ctx)
		const firmId = this.requireFirmAdminScope(ctx)
		const companyName = normalizeCompanyName(input.companyName)
		if (!companyName) {
			throw new ORPCError("BAD_REQUEST", { message: "Enter the company name." })
		}

		const now = new Date()
		const [existing] = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					isNull(clientBillingAccounts.enpUserId),
					eq(clientBillingAccounts.workspaceSubOrgId, firmId),
					sql`lower(trim(${clientBillingAccounts.companyName})) = ${companyName.toLowerCase()}`
				)
			)
			.limit(1)

		if (existing) {
			const [row] = await db
				.update(clientBillingAccounts)
				.set({
					status: "active",
					termsDays: input.termsDays,
					notes: input.notes?.trim() || null,
					companyName,
					clientUserId: null,
					updatedAt: now,
				})
				.where(eq(clientBillingAccounts.id, existing.id))
				.returning()
			return this.accountView(row!)
		}

		try {
			const [row] = await db
				.insert(clientBillingAccounts)
				.values({
					enpUserId: null,
					clientUserId: null,
					workspaceSubOrgId: firmId,
					createdByUserId: actorUserId,
					companyName,
					status: "active",
					termsDays: input.termsDays,
					notes: input.notes?.trim() || null,
				})
				.returning()
			return this.accountView(row!)
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new ORPCError("CONFLICT", {
					message: "A billing company with this name already exists.",
				})
			}
			throw error
		}
	}

	async updateFirmAccount(
		ctx: QlegalSessionContext | null,
		input: UpdateClientBillingAccountInput
	): Promise<ClientBillingAccount> {
		const account = await this.loadFirmAccount(ctx, input.accountId)
		const companyName =
			input.companyName === undefined
				? undefined
				: input.companyName === null
					? null
					: normalizeCompanyName(input.companyName) || null
		if (companyName !== undefined && companyName === null) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Company billing accounts need a company name.",
			})
		}
		try {
			const [row] = await db
				.update(clientBillingAccounts)
				.set({
					...(input.status !== undefined ? { status: input.status } : {}),
					...(input.termsDays !== undefined ? { termsDays: input.termsDays } : {}),
					...(companyName !== undefined ? { companyName } : {}),
					...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
					updatedAt: new Date(),
				})
				.where(eq(clientBillingAccounts.id, account.id))
				.returning()
			return this.accountView(row!)
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new ORPCError("CONFLICT", {
					message: "A billing company with this name already exists.",
				})
			}
			throw error
		}
	}

	async setFirmRetainer(
		ctx: QlegalSessionContext | null,
		input: SetClientBillingRetainerInput
	): Promise<ClientBillingRetainer> {
		const actorUserId = requireUserId(ctx)
		const account = await this.loadFirmAccount(ctx, input.accountId)
		return this.setRetainerOnAccount(account, input, actorUserId)
	}

	async endFirmRetainer(
		ctx: QlegalSessionContext | null,
		input: EndClientBillingRetainerInput
	): Promise<ClientBillingRetainer> {
		const account = await this.loadFirmAccount(ctx, input.accountId)
		return this.endRetainerOnAccount(account)
	}

	async updateFirmRetainerCoverage(
		ctx: QlegalSessionContext | null,
		input: UpdateClientBillingRetainerCoverageInput
	): Promise<ClientBillingRetainer> {
		const account = await this.loadFirmAccount(ctx, input.accountId)
		return this.updateRetainerCoverageOnAccount(account, input.coverage)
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
		for (const row of [...fromAppointments, ...fromReviews]) {
			if (row.clientUserId && row.clientUserId !== enpUserId) ids.add(row.clientUserId)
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
		const withAccount = new Set(
			accounts.map(account => account.clientUserId).filter((id): id is string => Boolean(id))
		)
		return {
			items: people.map(person => ({
				clientUserId: person.id,
				name: person.name,
				email: person.email,
				hasAccount: withAccount.has(person.id),
			})),
		}
	}

	async getClientEligibility(
		ctx: QlegalSessionContext | null,
		input: GetClientBillingEligibilityInput
	): Promise<ClientBillingEligibility> {
		const enpUserId = await this.resolveEnpActor(ctx, input.enpUserId)
		return this.eligibilityFor(enpUserId, input.clientUserId)
	}

	async listAvailableCompanies(
		ctx: QlegalSessionContext | null,
		input: ListAvailableBillingCompaniesInput
	): Promise<ListAvailableBillingCompaniesResult> {
		const enpUserId = await this.resolveEnpActor(ctx, input.enpUserId)
		const firmId = await managedFirmSubOrgIdForEnp(enpUserId)
		const ownershipFilter = firmId
			? or(
					eq(clientBillingAccounts.enpUserId, enpUserId),
					and(
						isNull(clientBillingAccounts.enpUserId),
						eq(clientBillingAccounts.workspaceSubOrgId, firmId)
					)
				)
			: eq(clientBillingAccounts.enpUserId, enpUserId)
		const rows = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					ownershipFilter,
					eq(clientBillingAccounts.status, "active"),
					sql`${clientBillingAccounts.companyName} IS NOT NULL AND length(trim(${clientBillingAccounts.companyName})) > 0`
				)
			)
			.orderBy(clientBillingAccounts.companyName)
		const accountIds = rows.map(row => row.id)
		const activeRetainers = await this.activeRetainersByAccount(accountIds)
		const { periodStart, periodEnd } = billingPeriodContaining(new Date())
		const usageByRetainer = await this.retainerUsageByRetainerIds(
			[...activeRetainers.values()].map(retainer => retainer.id),
			periodStart,
			periodEnd
		)
		const items: ClientBillingAvailableCompany[] = []
		for (const row of rows) {
			const retainer = activeRetainers.get(row.id)
			if (!retainer || !row.companyName?.trim()) continue
			items.push({
				id: row.id,
				companyName: row.companyName.trim(),
				status: row.status,
				activeRetainer: toRetainerView(retainer, usageByRetainer.get(retainer.id) ?? 0),
			})
		}
		return { items }
	}

	private async eligibilityFor(
		enpUserId: string,
		clientUserId: string
	): Promise<ClientBillingEligibility> {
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
		if (!row) return { eligible: false, reason: "no_account", account: null }
		const account = await this.accountView(row)
		const reason: ClientBillingIneligibleReason | null = row.status === "active" ? null : row.status
		return { eligible: reason === null, reason, account }
	}

	/** Active company billing account the ENP may use (personal or firm-shared). */
	async assertActiveCompany(enpUserId: string, companyId: string): Promise<AccountRow> {
		const id = companyId.trim()
		if (!id) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Select a billing company with a monthly retainer.",
			})
		}
		const [row] = await db
			.select()
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.id, id))
			.limit(1)
		if (!row || !row.companyName?.trim()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Select a billing company with a monthly retainer.",
			})
		}
		const firmId = await managedFirmSubOrgIdForEnp(enpUserId)
		if (
			!enpCanUseBillingAccount({
				enpUserId,
				account: {
					enpUserId: row.enpUserId ?? null,
					workspaceSubOrgId: row.workspaceSubOrgId ?? null,
				},
				managedFirmSubOrgId: firmId,
			})
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Select a billing company with a monthly retainer.",
			})
		}
		if (row.status !== "active") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					row.status === "suspended"
						? "This company's billing account is suspended."
						: "This company's billing account is closed.",
			})
		}
		return row
	}

	/** @deprecated Prefer assertActiveCompany for new quotes. */
	async assertActiveAccount(enpUserId: string, clientUserId: string): Promise<AccountRow> {
		const eligibility = await this.eligibilityFor(enpUserId, clientUserId)
		if (!eligibility.eligible) {
			const reason = eligibility.reason ?? "no_account"
			throw new ORPCError("BAD_REQUEST", {
				message:
					reason === "no_account"
						? "This client does not have an active billing account with you."
						: reason === "suspended"
							? "This client's billing account is suspended."
							: "This client's billing account is closed.",
			})
		}
		const [row] = await db
			.select()
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.id, eligibility.account!.id))
			.limit(1)
		if (!row) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This client does not have an active billing account with you.",
			})
		}
		return row
	}

	async findActiveRetainerForCompany(
		enpUserId: string,
		companyId: string
	): Promise<RetainerRow | null> {
		const account = await this.assertActiveCompany(enpUserId, companyId)
		const [retainer] = await db
			.select()
			.from(clientBillingRetainers)
			.where(
				and(
					eq(clientBillingRetainers.accountId, account.id),
					eq(clientBillingRetainers.status, "active")
				)
			)
			.limit(1)
		return retainer ?? null
	}

	async findActiveRetainer(enpUserId: string, clientUserId: string): Promise<RetainerRow | null> {
		const [account] = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.enpUserId, enpUserId),
					eq(clientBillingAccounts.clientUserId, clientUserId),
					eq(clientBillingAccounts.status, "active")
				)
			)
			.limit(1)
		if (!account) return null
		const [retainer] = await db
			.select()
			.from(clientBillingRetainers)
			.where(
				and(
					eq(clientBillingRetainers.accountId, account.id),
					eq(clientBillingRetainers.status, "active")
				)
			)
			.limit(1)
		return retainer ?? null
	}

	async assertActiveRetainerForCompany(
		enpUserId: string,
		companyId: string
	): Promise<{ account: AccountRow; retainer: RetainerRow }> {
		const account = await this.assertActiveCompany(enpUserId, companyId)
		const [retainer] = await db
			.select()
			.from(clientBillingRetainers)
			.where(
				and(
					eq(clientBillingRetainers.accountId, account.id),
					eq(clientBillingRetainers.status, "active")
				)
			)
			.limit(1)
		if (!retainer) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Set a monthly retainer on this company first.",
			})
		}
		return { account, retainer }
	}

	/** @deprecated Prefer assertActiveRetainerForCompany. */
	async assertActiveRetainer(enpUserId: string, clientUserId: string): Promise<RetainerRow> {
		await this.assertActiveAccount(enpUserId, clientUserId)
		const retainer = await this.findActiveRetainer(enpUserId, clientUserId)
		if (!retainer) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Set a monthly retainer on this client's billing account first.",
			})
		}
		return retainer
	}

	/** Ensures the company monthly retainer pool still covers `amountPhp` document fees. */
	async assertRetainerCoverage(
		enpUserId: string,
		companyId: string,
		amountPhp: number
	): Promise<RetainerRow> {
		const { retainer } = await this.assertActiveRetainerForCompany(enpUserId, companyId)
		if (!Number.isInteger(amountPhp) || amountPhp < 1) return retainer
		const { periodStart, periodEnd } = billingPeriodContaining(new Date())
		const usedMap = await this.retainerUsageByRetainerIds([retainer.id], periodStart, periodEnd)
		const usedPhp = usedMap.get(retainer.id) ?? 0
		if (!retainerPoolCoversAmount(retainer.monthlyAmountPhp, usedPhp, amountPhp)) {
			const remaining = retainerPoolRemainingPhp(retainer.monthlyAmountPhp, usedPhp)
			throw new ORPCError("BAD_REQUEST", {
				message: `This quote (₱${amountPhp.toLocaleString("en-PH")}) exceeds the retainer remaining this month (₱${remaining.toLocaleString("en-PH")} of ₱${retainer.monthlyAmountPhp.toLocaleString("en-PH")}).`,
			})
		}
		return retainer
	}

	/**
	 * Draw document fees from a company monthly retainer credit pool.
	 * Records which client used the pool. Idempotent per appointment or document review.
	 */
	async recordRetainerUsage(args: {
		enpUserId: string
		billingCompanyId: string
		clientUserId: string
		amountPhp: number
		description: string
		appointmentId?: string | null
		documentReviewRequestId?: string | null
		actorUserId?: string | null
	}): Promise<void> {
		if (!Number.isInteger(args.amountPhp) || args.amountPhp < 1) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enter the notarial fee to deduct from the retainer.",
			})
		}
		const { account, retainer } = await this.assertActiveRetainerForCompany(
			args.enpUserId,
			args.billingCompanyId
		)
		await this.assertRetainerCoverage(args.enpUserId, args.billingCompanyId, args.amountPhp)
		const appointmentId = args.appointmentId?.trim() || null
		const documentReviewRequestId = args.documentReviewRequestId?.trim() || null
		if (appointmentId) {
			const [existing] = await db
				.select({ id: clientBillingCharges.id })
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.appointmentId, appointmentId),
						eq(clientBillingCharges.kind, "retainer_usage")
					)
				)
				.limit(1)
			if (existing) return
		}
		if (documentReviewRequestId) {
			const [existing] = await db
				.select({ id: clientBillingCharges.id })
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.documentReviewRequestId, documentReviewRequestId),
						eq(clientBillingCharges.kind, "retainer_usage")
					)
				)
				.limit(1)
			if (existing) return
		}
		const [client] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, args.clientUserId))
			.limit(1)
		try {
			await db.insert(clientBillingCharges).values({
				accountId: account.id,
				appointmentId,
				documentReviewRequestId,
				retainerId: retainer.id,
				kind: "retainer_usage",
				amountPhp: args.amountPhp,
				description: args.description.trim() || "Retainer usage",
				usedByClientUserId: args.clientUserId,
				usedByClientName: client?.name?.trim() || "Client",
				createdByUserId: args.actorUserId ?? null,
			})
		} catch (error) {
			if (isUniqueViolation(error)) return
			throw error
		}
	}

	assertPlatformFeeIsZero(platformTotalPhp: number): void {
		if (platformTotalPhp > 0) {
			throw new ORPCError("BAD_REQUEST", { message: BILLING_ARRANGEMENT_PLATFORM_FEE_MESSAGE })
		}
	}

	/**
	 * Record the fee paid outside QLegal. Idempotent per appointment or document review.
	 * Does not create a balance the client pays on the platform.
	 */
	async recordOutsideArrangement(args: {
		enpUserId: string
		clientUserId: string
		amountPhp: number
		description: string
		appointmentId?: string | null
		documentReviewRequestId?: string | null
		actorUserId?: string | null
	}): Promise<void> {
		if (!Number.isInteger(args.amountPhp) || args.amountPhp < 1) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enter the fee the client already paid outside QLegal.",
			})
		}
		const account = await this.assertActiveAccount(args.enpUserId, args.clientUserId)
		const appointmentId = args.appointmentId?.trim() || null
		const documentReviewRequestId = args.documentReviewRequestId?.trim() || null
		if (appointmentId) {
			const [existing] = await db
				.select({ id: clientBillingCharges.id })
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.appointmentId, appointmentId),
						eq(clientBillingCharges.kind, "charge")
					)
				)
				.limit(1)
			if (existing) return
		}
		if (documentReviewRequestId) {
			const [existing] = await db
				.select({ id: clientBillingCharges.id })
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.documentReviewRequestId, documentReviewRequestId),
						eq(clientBillingCharges.kind, "charge")
					)
				)
				.limit(1)
			if (existing) return
		}
		try {
			await db.insert(clientBillingCharges).values({
				accountId: account.id,
				appointmentId,
				documentReviewRequestId,
				kind: "charge",
				amountPhp: args.amountPhp,
				description: args.description.trim() || "Billing arrangement",
				createdByUserId: args.actorUserId ?? null,
			})
		} catch (error) {
			if (isUniqueViolation(error)) return
			throw error
		}
	}

	async listMyAccounts(
		ctx: QlegalSessionContext | null
	): Promise<{ items: ClientBillingAccount[] }> {
		const userId = requireUserId(ctx)
		const rows = await db
			.select()
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.clientUserId, userId))
			.orderBy(desc(clientBillingAccounts.updatedAt))
		const names = await this.namesFor([
			...new Set(
				rows.flatMap(row => [row.enpUserId, ...(row.clientUserId ? [row.clientUserId] : [])])
			),
		])
		const accountIds = rows.map(row => row.id)
		const [unbilled, activeRetainers] = await Promise.all([
			this.unbilledByAccount(accountIds),
			this.activeRetainersByAccount(accountIds),
		])
		const { periodStart, periodEnd } = billingPeriodContaining(new Date())
		const usageByRetainer = await this.retainerUsageByRetainerIds(
			[...activeRetainers.values()].map(retainer => retainer.id),
			periodStart,
			periodEnd
		)
		return {
			items: await Promise.all(
				rows.map(row => this.accountView(row, names, unbilled, activeRetainers, usageByRetainer))
			),
		}
	}

	async listMyStatements(
		ctx: QlegalSessionContext | null,
		input: ListMyClientBillingStatementsInput
	): Promise<ListMyClientBillingStatementsResult> {
		const userId = requireUserId(ctx)
		const accounts = await db
			.select()
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.clientUserId, userId),
					input.accountId ? eq(clientBillingAccounts.id, input.accountId) : undefined
				)
			)
		if (accounts.length === 0) return { items: [] }
		const names = await this.namesFor(accounts.map(account => account.enpUserId))
		const rows = await db
			.select()
			.from(clientBillingStatements)
			.where(
				inArray(
					clientBillingStatements.accountId,
					accounts.map(account => account.id)
				)
			)
			.orderBy(desc(clientBillingStatements.issuedAt))
		const enpByAccount = new Map(accounts.map(account => [account.id, account.enpUserId]))
		return {
			items: rows.map(row => ({
				...toStatementView(row),
				enpName: names.get(enpByAccount.get(row.accountId) ?? "")?.name ?? "ENP",
			})),
		}
	}

	async getStatement(
		ctx: QlegalSessionContext | null,
		statementId: string
	): Promise<ClientBillingStatementDetail> {
		const userId = requireUserId(ctx)
		const [statement] = await db
			.select()
			.from(clientBillingStatements)
			.where(eq(clientBillingStatements.id, statementId))
			.limit(1)
		if (!statement) throw new ORPCError("NOT_FOUND", { message: "Billing statement not found" })
		const [account] = await db
			.select()
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.id, statement.accountId))
			.limit(1)
		if (!account) throw new ORPCError("NOT_FOUND", { message: "Billing statement not found" })
		const canView =
			(account.clientUserId != null && account.clientUserId === userId) ||
			(await this.canAccessAccountAsEnp(userId, account)) ||
			(ctx?.role === "sub_org_admin" &&
				account.workspaceSubOrgId != null &&
				(tenantSubOrgIds(ctx) ?? []).includes(account.workspaceSubOrgId) &&
				account.enpUserId == null)
		if (!canView) throw new ORPCError("NOT_FOUND", { message: "Billing statement not found" })
		const charges = await db
			.select()
			.from(clientBillingCharges)
			.where(eq(clientBillingCharges.statementId, statement.id))
			.orderBy(clientBillingCharges.chargedAt)
		return {
			account: await this.accountView(account),
			statement: toStatementView(statement),
			charges: charges.map(toChargeView),
		}
	}

	async runStatementIssueCycle(now = new Date()): Promise<{ created: number; skipped: number }> {
		const period = previousBillingPeriod(now)
		const accounts = await db
			.select()
			.from(clientBillingAccounts)
			.where(eq(clientBillingAccounts.status, "active"))
		let created = 0
		let skipped = 0
		for (const account of accounts) {
			const issued = await this.issueStatementForAccount(account, period)
			if (issued) created += 1
			else skipped += 1
		}
		return { created, skipped }
	}

	private async issueStatementForAccount(
		account: AccountRow,
		period: { periodStart: Date; periodEnd: Date }
	): Promise<boolean> {
		const [existing] = await db
			.select({ id: clientBillingStatements.id })
			.from(clientBillingStatements)
			.where(
				and(
					eq(clientBillingStatements.accountId, account.id),
					eq(clientBillingStatements.periodStart, period.periodStart)
				)
			)
			.limit(1)
		if (existing) return false

		await this.ensureRetainerCharge(account.id, period)

		const charges = await db
			.select()
			.from(clientBillingCharges)
			.where(
				and(
					eq(clientBillingCharges.accountId, account.id),
					isNull(clientBillingCharges.statementId),
					eq(clientBillingCharges.kind, "charge"),
					lt(clientBillingCharges.chargedAt, period.periodEnd)
				)
			)
		if (charges.length === 0) return false

		const arrangementPhp = arrangementTotalPhp(charges.map(charge => charge.amountPhp))
		const issued = await db.transaction(async tx => {
			const [statement] = await tx
				.insert(clientBillingStatements)
				.values({
					accountId: account.id,
					periodStart: period.periodStart,
					periodEnd: period.periodEnd,
					arrangementPhp,
					platformDuePhp: PLATFORM_DUE_PHP,
					status: "issued",
				})
				.returning()
			if (!statement) return null
			await tx
				.update(clientBillingCharges)
				.set({ statementId: statement.id })
				.where(
					inArray(
						clientBillingCharges.id,
						charges.map(charge => charge.id)
					)
				)
			return statement
		})
		if (!issued) return false

		const view = await this.accountView(account)
		if (account.clientUserId) {
			await this.notifyUser(account.clientUserId, "client_billing_statement_issued", {
				enpName: view.enpName,
				period: billingPeriodLabel(period.periodStart),
				arrangementPhp: arrangementPhp.toLocaleString("en-PH"),
				url: `${publicAppUrl()}/billing-statements/${issued.id}`,
			})
			this.events.emitToUser(account.clientUserId, "client-billing:statement-issued", {
				statementId: issued.id,
			})
		}
		if (account.enpUserId) {
			this.events.emitToUser(account.enpUserId, "client-billing:statement-issued", {
				statementId: issued.id,
			})
		}
		return true
	}

	private async ensureRetainerCharge(
		accountId: string,
		period: { periodStart: Date; periodEnd: Date }
	): Promise<void> {
		const [agreements, existingCharges] = await Promise.all([
			db
				.select()
				.from(clientBillingRetainers)
				.where(eq(clientBillingRetainers.accountId, accountId)),
			db
				.select({ retainerPeriodStart: clientBillingCharges.retainerPeriodStart })
				.from(clientBillingCharges)
				.where(
					and(
						eq(clientBillingCharges.accountId, accountId),
						eq(clientBillingCharges.retainerPeriodStart, period.periodStart)
					)
				),
		])
		const charge = retainerChargeToInsert({
			agreements,
			period,
			chargedPeriodStarts: existingCharges.flatMap(row =>
				row.retainerPeriodStart ? [row.retainerPeriodStart] : []
			),
		})
		if (!charge) return
		try {
			await db.insert(clientBillingCharges).values({
				accountId,
				retainerId: charge.retainerId,
				retainerPeriodStart: charge.periodStart,
				kind: "charge",
				amountPhp: charge.amountPhp,
				description: charge.description,
				chargedAt: charge.periodStart,
			})
		} catch (error) {
			if (isUniqueViolation(error)) return
			throw error
		}
	}

	private async notifyUser(
		userId: string,
		template: "client_billing_account_opened" | "client_billing_statement_issued",
		vars: Record<string, string>
	): Promise<void> {
		const [user] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		if (!user?.email) return
		try {
			await this.email.sendTransactional(user.email, template, { name: user.name, ...vars })
		} catch (error) {
			this.log.error(
				`Failed to send ${template} to ${userId}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}
}
