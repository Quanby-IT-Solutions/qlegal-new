import { Injectable, NotFoundException } from "@nestjs/common"
import {
	and,
	asc,
	count,
	countDistinct,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lt,
	ne,
	notExists,
	or,
	sql,
	type SQL,
} from "drizzle-orm"
import { alias, type PgSelect } from "drizzle-orm/pg-core"

import {
	TOKEN_PHP_PER_TOKEN,
	type GetIntegrationEnpInput,
	type GetIntegrationEnterpriseClientInput,
	type GetIntegrationQreditUsageSummaryInput,
	type IntegrationEnpProfile,
	type IntegrationEnterpriseClient,
	type IntegrationQreditService,
	type IntegrationQreditUsagePayment,
	type IntegrationQreditUsageSummaryResult,
	type ListIntegrationEnpsInput,
	type ListIntegrationEnpsResult,
	type ListIntegrationEnpTaxStatusInput,
	type ListIntegrationEnpTaxStatusResult,
	type ListIntegrationEnterpriseClientsInput,
	type ListIntegrationEnterpriseClientsResult,
	type ListIntegrationQreditUsageInput,
	type ListIntegrationQreditUsageResult,
} from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	clientTokenLedger,
	enpProfiles,
	paymentIntents,
	paymentRefundAttempts,
	paymentRefundRequests,
	subOrgs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	qreditUsageBillableAt,
	qreditUsageEndedSessionFilter,
} from "@/modules/v1/tokens/lib/qredit-usage-billable"

import { mapEnpRow, type EnpJoinRow } from "./lib/map-enp-row"
import { mapEnpTaxStatus, type EnpTaxStatusRow } from "./lib/map-enp-tax-status"
import { mapEnterpriseClient, type EnterpriseClientRow } from "./lib/map-enterprise-client"
import {
	includesUnfinishedSessions,
	mapQreditUsageItem,
	QREDIT_USAGE_ENTRY_TYPES,
	summarizeQreditUsage,
	summarizeSessionPayment,
	toQreditUsageEnp,
	type QreditChargeGroupRow,
	type QreditSessionGroupRow,
	type QreditUsageItemRow,
	type SessionPaymentIntentRow,
	type SessionRefundRequestRow,
} from "./lib/qredit-usage"

/** Workspace the Qredits were spent in. */
const usageWorkspace = alias(subOrgs, "usage_workspace")
/** Firm linked by `enp_profiles.firm_sub_org_id` (separate from the primary `sub_org_id` join). */
const firmSubOrgTable = alias(subOrgs, "enp_firm_sub_org")
/** Firm a non-ENP client belongs to (`client_profiles.firm_sub_org_id`). */
const clientFirm = alias(subOrgs, "enterprise_client_firm")
/** Client who booked the charged appointment. */
const usageClient = alias(users, "usage_client")

const usageBillableAt = qreditUsageBillableAt

const usageEnpSelect = {
	enpId: enpProfiles.userId,
	enpEmail: users.email,
	enpPrefix: enpProfiles.prefix,
	enpFirstName: enpProfiles.firstName,
	enpMiddleName: enpProfiles.middleName,
	enpLastName: enpProfiles.lastName,
	enpSuffix: enpProfiles.suffix,
	enpRollNo: enpProfiles.rollNo,
}

const usageServiceSelect = {
	appointmentKind: appointments.kind,
	appointmentPurpose: appointments.appointmentPurpose,
	sessionMode: appointments.sessionMode,
}

const usageItemSelect = {
	id: clientTokenLedger.id,
	createdAt: clientTokenLedger.createdAt,
	entryType: clientTokenLedger.entryType,
	amountTokens: clientTokenLedger.amountTokens,
	postpaidTokens: clientTokenLedger.postpaidTokens,
	...usageEnpSelect,
	...usageServiceSelect,
	workspaceId: usageWorkspace.id,
	workspaceName: usageWorkspace.name,
	workspaceKind: usageWorkspace.kind,
	appointmentId: appointments.id,
	appointmentScheduledAt: appointments.scheduledAt,
	notarizationType: appointments.notarizationType,
	appointmentTitle: appointments.title,
	appointmentStatus: appointments.status,
	appointmentCancelledBy: appointments.cancelledBy,
	appointmentCancelReasonCode: appointments.cancelReasonCode,
	appointmentDeclineReason: appointments.declineReason,
	appointmentDurationMinutes: appointments.durationMinutes,
	appointmentCompletedAt: appointments.enbSigningCompletedAt,
	appointmentSignerCount: appointments.expectedSessionSignerCount,
	clientId: usageClient.id,
	clientName: usageClient.name,
	clientEmail: usageClient.email,
}

const notCommissionHearing = sql`(${clientTokenLedger.entryType} <> 'hearing_apply' and coalesce(${appointments.kind}, '') <> 'commission_hearing')`
const notConsultation = sql`coalesce(${appointments.appointmentPurpose}, '') <> 'consultation'`

/** SQL mirror of `classifyQreditService`, so `service` can be filtered and paged in the database. */
function qreditServiceFilter(service: IntegrationQreditService): SQL {
	switch (service) {
		case "COMMISSION_HEARING":
			return sql`not ${notCommissionHearing}`
		case "CONSULTATION":
			return and(notCommissionHearing, eq(appointments.appointmentPurpose, "consultation"))!
		case "IEN":
			return and(notCommissionHearing, notConsultation, eq(appointments.sessionMode, "in_person"))!
		case "REN":
			return and(notCommissionHearing, notConsultation, eq(appointments.sessionMode, "remote"))!
		case "HYBRID":
			return and(notCommissionHearing, notConsultation, eq(appointments.sessionMode, "hybrid"))!
		case "KYC":
			return eq(clientTokenLedger.entryType, "kyc")
		case "OTHER":
			return and(
				notCommissionHearing,
				notConsultation,
				ne(clientTokenLedger.entryType, "kyc"),
				sql`coalesce(${appointments.sessionMode}, '') not in ('in_person', 'remote', 'hybrid')`
			)!
	}
}

/** ENP ledger rows joined to the appointment and workspace they were charged for. */
function withQreditUsageJoins<T extends PgSelect>(query: T) {
	return query
		.innerJoin(enpProfiles, eq(enpProfiles.userId, clientTokenLedger.userId))
		.innerJoin(users, eq(users.id, clientTokenLedger.userId))
		.leftJoin(appointments, eq(appointments.id, clientTokenLedger.appointmentId))
		.leftJoin(usageWorkspace, eq(usageWorkspace.id, clientTokenLedger.workspaceSubOrgId))
		.leftJoin(usageClient, eq(usageClient.id, appointments.clientUserId))
}

function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, match => `\\${match}`)
}

const enpSelect = {
	userId: enpProfiles.userId,
	email: users.email,
	deletedAt: users.deletedAt,
	userCreatedAt: users.createdAt,
	userUpdatedAt: users.updatedAt,
	prefix: enpProfiles.prefix,
	firstName: enpProfiles.firstName,
	middleName: enpProfiles.middleName,
	lastName: enpProfiles.lastName,
	suffix: enpProfiles.suffix,
	phoneE164: enpProfiles.phoneE164,
	rollNo: enpProfiles.rollNo,
	rollDate: enpProfiles.rollDate,
	npnCommissionNo: enpProfiles.npnCommissionNo,
	commissionValidUntil: enpProfiles.commissionValidUntil,
	scCommissionStatus: enpProfiles.scCommissionStatus,
	scCommissionStatusSyncedAt: enpProfiles.scCommissionStatusSyncedAt,
	scCommissionStatusAdminOverride: enpProfiles.scCommissionStatusAdminOverride,
	ptrNo: enpProfiles.ptrNo,
	ptrLocation: enpProfiles.ptrLocation,
	ptrDate: enpProfiles.ptrDate,
	ibpNo: enpProfiles.ibpNo,
	ibpDate: enpProfiles.ibpDate,
	mcleNo: enpProfiles.mcleNo,
	mclePeriod: enpProfiles.mclePeriod,
	mcleDate: enpProfiles.mcleDate,
	notaryAddress: enpProfiles.notaryAddress,
	homeStreet: enpProfiles.homeStreet,
	barangay: enpProfiles.barangay,
	cityProvince: enpProfiles.cityProvince,
	identityStatus: enpProfiles.identityStatus,
	identityVerifiedAt: enpProfiles.identityVerifiedAt,
	identityLastExpiredAt: enpProfiles.identityLastExpiredAt,
	governmentIdValidUntil: enpProfiles.governmentIdValidUntil,
	governmentIdType: enpProfiles.governmentIdType,
	governmentIdExpiryKind: enpProfiles.governmentIdExpiryKind,
	certificateStatus: enpProfiles.certificateStatus,
	certificateId: enpProfiles.certificateId,
	certificateFileObjectId: enpProfiles.certificateFileObjectId,
	retakeCount: enpProfiles.retakeCount,
	courseCompletedAt: enpProfiles.courseCompletedAt,
	kycSkippedAt: enpProfiles.kycSkippedAt,
	directoryBaseFeePhp: enpProfiles.directoryBaseFeePhp,
	directorySpecializations: enpProfiles.directorySpecializations,
	directoryOfferedModes: enpProfiles.directoryOfferedModes,
	subOrgId: enpProfiles.subOrgId,
	subOrgJoinedAt: enpProfiles.subOrgJoinedAt,
	onboardingPartnerId: enpProfiles.onboardingPartnerId,
	onboardingPartnerLocked: enpProfiles.onboardingPartnerLocked,
	tokenPurchaseSupplementAcknowledgedAt: enpProfiles.tokenPurchaseSupplementAcknowledgedAt,
	profileCreatedAt: enpProfiles.createdAt,
	profileUpdatedAt: enpProfiles.updatedAt,
	subOrgName: subOrgs.name,
	subOrgKind: subOrgs.kind,
	subOrgEnterpriseTag: subOrgs.enterpriseTag,
	subOrgParentId: subOrgs.parentId,
	subOrgStatus: subOrgs.status,
	accountTier: users.accountTier,
	commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
	lawyerVerificationStatus: enpProfiles.lawyerVerificationStatus,
	firmSubOrgId: enpProfiles.firmSubOrgId,
	linkedFirmId: firmSubOrgTable.id,
	linkedFirmKind: firmSubOrgTable.kind,
	linkedFirmEnterpriseTag: firmSubOrgTable.enterpriseTag,
	linkedFirmParentId: firmSubOrgTable.parentId,
	linkedFirmStatus: firmSubOrgTable.status,
}

/** Columns for the billing tax-status list. `userId` is also the `/external/enps` item id. */
const enpTaxStatusSelect = {
	userId: enpProfiles.userId,
	prefix: enpProfiles.prefix,
	firstName: enpProfiles.firstName,
	middleName: enpProfiles.middleName,
	lastName: enpProfiles.lastName,
	suffix: enpProfiles.suffix,
	vatRegistrationType: enpProfiles.vatRegistrationType,
	tin: enpProfiles.tin,
	updatedAt: enpProfiles.updatedAt,
}

/** Shallowest non-deleted firm this user owns. Same order as `firmSubOrgIdForOwner`. */
const ownedFirm = db
	.select({
		id: subOrgs.id,
		name: subOrgs.name,
		kind: subOrgs.kind,
		enterpriseTag: subOrgs.enterpriseTag,
		parentId: subOrgs.parentId,
		status: subOrgs.status,
	})
	.from(subOrgs)
	.where(and(eq(subOrgs.ownerId, users.id), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
	.orderBy(sql`char_length(coalesce(${subOrgs.path}, '/' || ${subOrgs.id}))`)
	.limit(1)
	.as("owned_enterprise_firm")

const enterpriseClientSelect = {
	userId: users.id,
	name: users.name,
	email: users.email,
	accountTier: users.accountTier,
	platformRole: users.platformRole,
	clientFirmId: clientFirm.id,
	clientFirmName: clientFirm.name,
	clientFirmKind: clientFirm.kind,
	clientFirmEnterpriseTag: clientFirm.enterpriseTag,
	clientFirmParentId: clientFirm.parentId,
	clientFirmStatus: clientFirm.status,
	ownedFirmId: ownedFirm.id,
	ownedFirmName: ownedFirm.name,
	ownedFirmKind: ownedFirm.kind,
	ownedFirmEnterpriseTag: ownedFirm.enterpriseTag,
	ownedFirmParentId: ownedFirm.parentId,
	ownedFirmStatus: ownedFirm.status,
}

function withEnterpriseClientJoins<T extends PgSelect>(query: T) {
	return query
		.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
		.leftJoin(
			clientFirm,
			and(
				eq(clientFirm.id, clientProfiles.firmSubOrgId),
				eq(clientFirm.kind, "firm"),
				isNull(clientFirm.deletedAt)
			)
		)
		.leftJoinLateral(ownedFirm, sql`true`)
}

@Injectable()
export class ExternalApiService {
	async listEnps(input: ListIntegrationEnpsInput): Promise<ListIntegrationEnpsResult> {
		const page = input.page ?? 0
		const limit = input.limit ?? 20
		const filters = this.buildFilters(input)

		const where = filters.length > 0 ? and(...filters) : undefined

		const [totalRow] = await db
			.select({ total: count() })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.where(where)

		const rows = await db
			.select(enpSelect)
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.leftJoin(firmSubOrgTable, eq(firmSubOrgTable.id, enpProfiles.firmSubOrgId))
			.where(where)
			.orderBy(desc(enpProfiles.createdAt))
			.limit(limit)
			.offset(page * limit)

		return {
			items: rows.map(row => mapEnpRow(row as EnpJoinRow)),
			total: Number(totalRow?.total ?? 0),
			page,
			limit,
		}
	}

	async getEnp(input: GetIntegrationEnpInput): Promise<IntegrationEnpProfile> {
		const [row] = await db
			.select(enpSelect)
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.leftJoin(firmSubOrgTable, eq(firmSubOrgTable.id, enpProfiles.firmSubOrgId))
			.where(and(eq(enpProfiles.userId, input.id), isNull(users.deletedAt)))
			.limit(1)

		if (!row) {
			throw new NotFoundException(`ENP ${input.id} not found`)
		}

		return mapEnpRow(row as EnpJoinRow)
	}

	/**
	 * VAT registration and TIN for the same ENPs `listEnps` returns by default
	 * (soft-deleted users omitted; profile must have its user and practice org).
	 */
	async listEnpTaxStatus(
		input: ListIntegrationEnpTaxStatusInput
	): Promise<ListIntegrationEnpTaxStatusResult> {
		const page = input.page ?? 0
		const limit = input.limit ?? 20
		const where = and(...this.buildEnpTaxStatusFilters(input))

		const [totalRow] = await db
			.select({ total: count() })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.where(where)

		const rows = await db
			.select(enpTaxStatusSelect)
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.where(where)
			.orderBy(desc(enpProfiles.createdAt))
			.limit(limit)
			.offset(page * limit)

		return {
			items: rows.map(row => mapEnpTaxStatus(row as EnpTaxStatusRow)),
			total: Number(totalRow?.total ?? 0),
			page,
			limit,
		}
	}

	async listEnterpriseClients(
		input: ListIntegrationEnterpriseClientsInput
	): Promise<ListIntegrationEnterpriseClientsResult> {
		const page = input.page ?? 0
		const limit = input.limit ?? 20
		const where = this.enterpriseClientWhere(input)

		const [totalRow] = await withEnterpriseClientJoins(
			db.select({ total: count() }).from(users).$dynamic()
		).where(where)

		const rows = await withEnterpriseClientJoins(
			db.select(enterpriseClientSelect).from(users).$dynamic()
		)
			.where(where)
			.orderBy(desc(users.createdAt), asc(users.id))
			.limit(limit)
			.offset(page * limit)

		return {
			items: rows.map(row => mapEnterpriseClient(row as EnterpriseClientRow)),
			total: Number(totalRow?.total ?? 0),
			page,
			limit,
		}
	}

	async getEnterpriseClient(
		input: GetIntegrationEnterpriseClientInput
	): Promise<IntegrationEnterpriseClient> {
		const [row] = await withEnterpriseClientJoins(
			db.select(enterpriseClientSelect).from(users).$dynamic()
		)
			.where(this.enterpriseClientWhere(undefined, eq(users.id, input.id)))
			.limit(1)

		if (!row) {
			throw new NotFoundException(`Enterprise client ${input.id} not found`)
		}

		return mapEnterpriseClient(row as EnterpriseClientRow)
	}

	private enterpriseClientWhere(input?: ListIntegrationEnterpriseClientsInput, extra?: SQL): SQL {
		const filters: SQL[] = [
			isNull(users.deletedAt),
			notExists(
				db
					.select({ userId: enpProfiles.userId })
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, users.id))
			),
			or(
				isNotNull(clientFirm.id),
				and(eq(users.platformRole, "sub_org_admin"), isNotNull(ownedFirm.id)),
				eq(users.accountTier, "enterprise")
			)!,
		]
		if (extra) filters.push(extra)
		const search = input?.search?.trim()
		if (search) {
			const q = `%${search}%`
			filters.push(or(ilike(users.email, q), ilike(users.name, q), eq(users.id, search))!)
		}
		return and(...filters)!
	}

	private buildFilters(input: ListIntegrationEnpsInput): SQL[] {
		const filters: SQL[] = []

		if (!input.includeDeleted) {
			filters.push(isNull(users.deletedAt))
		}
		if (input.certificateStatus) {
			filters.push(eq(enpProfiles.certificateStatus, input.certificateStatus))
		}
		if (input.scCommissionStatus) {
			filters.push(eq(enpProfiles.scCommissionStatus, input.scCommissionStatus))
		}
		if (input.subOrgId) {
			filters.push(eq(enpProfiles.subOrgId, input.subOrgId))
		}
		if (input.city?.trim()) {
			filters.push(ilike(enpProfiles.cityProvince, `%${input.city.trim()}%`))
		}
		if (input.search?.trim()) {
			const q = `%${input.search.trim()}%`
			filters.push(
				or(
					ilike(users.email, q),
					ilike(enpProfiles.firstName, q),
					ilike(enpProfiles.lastName, q),
					ilike(enpProfiles.rollNo, q),
					ilike(enpProfiles.npnCommissionNo, q),
					eq(enpProfiles.userId, input.search.trim())
				)!
			)
		}

		return filters
	}

	/** Default `listEnps` visibility, plus optional tax-status filters. */
	private buildEnpTaxStatusFilters(input: ListIntegrationEnpTaxStatusInput): SQL[] {
		const filters: SQL[] = [isNull(users.deletedAt)]
		if (input.enpId) {
			filters.push(eq(enpProfiles.userId, input.enpId))
		}
		if (input.vatRegistrationType) {
			filters.push(eq(enpProfiles.vatRegistrationType, input.vatRegistrationType))
		}
		if (input.updatedSince) {
			filters.push(gte(enpProfiles.updatedAt, new Date(input.updatedSince)))
		}
		return filters
	}

	async listQreditUsage(
		input: ListIntegrationQreditUsageInput & { q?: string }
	): Promise<ListIntegrationQreditUsageResult> {
		const page = input.page ?? 0
		const limit = input.limit ?? 100
		const filters = this.buildQreditUsageFilters({
			...input,
			includeUnfinished: includesUnfinishedSessions(input),
		})
		if (input.service) filters.push(qreditServiceFilter(input.service))
		if (input.appointmentStatus) filters.push(eq(appointments.status, input.appointmentStatus))
		const where = and(...filters)

		const [totalRow] = await withQreditUsageJoins(
			db.select({ total: count() }).from(clientTokenLedger).$dynamic()
		).where(where)

		const rows = await withQreditUsageJoins(
			db.select(usageItemSelect).from(clientTokenLedger).$dynamic()
		)
			.where(where)
			.orderBy(asc(usageBillableAt), asc(clientTokenLedger.id))
			.limit(limit)
			.offset(page * limit)

		const appointmentIds = rows.flatMap(row => (row.appointmentId ? [row.appointmentId] : []))
		const payments = await this.loadSessionPayments(appointmentIds)

		return {
			phpPerQredit: TOKEN_PHP_PER_TOKEN,
			items: rows.map(row =>
				mapQreditUsageItem(
					row as QreditUsageItemRow,
					row.appointmentId ? (payments.get(row.appointmentId) ?? null) : null
				)
			),
			total: Number(totalRow?.total ?? 0),
			page,
			limit,
		}
	}

	/** Client session payments and their refunds, keyed by appointment. */
	private async loadSessionPayments(
		appointmentIds: string[]
	): Promise<Map<string, IntegrationQreditUsagePayment>> {
		const payments = new Map<string, IntegrationQreditUsagePayment>()
		if (appointmentIds.length === 0) return payments

		const intents = await db
			.select({
				id: paymentIntents.id,
				appointmentId: paymentIntents.appointmentId,
				amount: paymentIntents.amount,
				status: paymentIntents.status,
				refundedAt: paymentIntents.refundedAt,
				refundReason: paymentIntents.refundReason,
			})
			.from(paymentIntents)
			.where(
				and(
					inArray(paymentIntents.appointmentId, [...new Set(appointmentIds)]),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, ["succeeded", "refunded"])
				)
			)
		if (intents.length === 0) return payments

		const intentIds = intents.map(intent => intent.id)
		const [attempts, requests] = await Promise.all([
			db
				.select({
					paymentIntentId: paymentRefundAttempts.paymentIntentId,
					amountPhp: paymentRefundAttempts.amountPhp,
					reason: paymentRefundAttempts.reason,
					createdAt: paymentRefundAttempts.createdAt,
				})
				.from(paymentRefundAttempts)
				.where(
					and(
						inArray(paymentRefundAttempts.paymentIntentId, intentIds),
						eq(paymentRefundAttempts.status, "succeeded")
					)
				),
			db
				.select({
					paymentIntentId: paymentRefundRequests.paymentIntentId,
					status: paymentRefundRequests.status,
				})
				.from(paymentRefundRequests)
				.where(
					and(
						inArray(paymentRefundRequests.paymentIntentId, intentIds),
						inArray(paymentRefundRequests.status, ["pending_approval", "processing"])
					)
				),
		])

		for (const appointmentId of new Set(intents.map(intent => intent.appointmentId))) {
			if (!appointmentId) continue
			const own = intents.filter(intent => intent.appointmentId === appointmentId)
			const ownIds = new Set(own.map(intent => intent.id))
			const summary = summarizeSessionPayment(
				own as SessionPaymentIntentRow[],
				attempts.filter(attempt => ownIds.has(attempt.paymentIntentId)),
				requests.filter(request => ownIds.has(request.paymentIntentId)) as SessionRefundRequestRow[]
			)
			if (summary) payments.set(appointmentId, summary)
		}
		return payments
	}

	async getQreditUsageSummary(
		input: GetIntegrationQreditUsageSummaryInput & {
			q?: string
			service?: IntegrationQreditService
		}
	): Promise<IntegrationQreditUsageSummaryResult> {
		const filters = this.buildQreditUsageFilters(input)
		if (input.service) filters.push(qreditServiceFilter(input.service))
		const where = and(...filters)
		const serviceGroupBy = [
			clientTokenLedger.userId,
			appointments.kind,
			appointments.appointmentPurpose,
			appointments.sessionMode,
		]

		const [chargeRows, sessionRows] = await Promise.all([
			withQreditUsageJoins(
				db
					.select({
						enpId: clientTokenLedger.userId,
						entryType: clientTokenLedger.entryType,
						...usageServiceSelect,
						count: count(),
						amountTokens: sql<number>`sum(${clientTokenLedger.amountTokens})`.mapWith(Number),
						postpaidTokens: sql<number>`sum(${clientTokenLedger.postpaidTokens})`.mapWith(Number),
					})
					.from(clientTokenLedger)
					.$dynamic()
			)
				.where(where)
				.groupBy(...serviceGroupBy, clientTokenLedger.entryType),
			withQreditUsageJoins(
				db
					.select({
						enpId: clientTokenLedger.userId,
						...usageServiceSelect,
						sessions: countDistinct(clientTokenLedger.appointmentId),
					})
					.from(clientTokenLedger)
					.$dynamic()
			)
				.where(and(where, isNotNull(clientTokenLedger.appointmentId)))
				.groupBy(...serviceGroupBy),
		])

		const enpIds = [...new Set(chargeRows.map(row => row.enpId))]
		const enpRows =
			enpIds.length === 0
				? []
				: await db
						.select(usageEnpSelect)
						.from(enpProfiles)
						.innerJoin(users, eq(users.id, enpProfiles.userId))
						.where(inArray(enpProfiles.userId, enpIds))

		return {
			period: { from: input.from, to: input.to },
			phpPerQredit: TOKEN_PHP_PER_TOKEN,
			items: summarizeQreditUsage(
				enpRows.map(toQreditUsageEnp),
				chargeRows as QreditChargeGroupRow[],
				sessionRows as QreditSessionGroupRow[]
			),
		}
	}

	private buildQreditUsageFilters(
		input: GetIntegrationQreditUsageSummaryInput & { q?: string }
	): SQL[] {
		const filters: SQL[] = [
			inArray(clientTokenLedger.entryType, [...QREDIT_USAGE_ENTRY_TYPES]),
			ne(clientTokenLedger.amountTokens, 0),
			// UTC ISO strings, as Drizzle writes these `timestamp` columns (raw SQL skips its mapping).
			gte(usageBillableAt, new Date(input.from).toISOString()),
			lt(usageBillableAt, new Date(input.to).toISOString()),
		]
		if (input.enpId) {
			filters.push(eq(clientTokenLedger.userId, input.enpId))
		}
		if (!input.includeUnfinished) {
			filters.push(qreditUsageEndedSessionFilter())
		}
		if (input.subOrgId) {
			// Materialized path `/rootId/childId`: the workspace itself or any descendant.
			filters.push(
				or(
					eq(usageWorkspace.id, input.subOrgId),
					ilike(usageWorkspace.path, `%/${escapeLike(input.subOrgId)}/%`)
				)!
			)
		}
		if (input.q?.trim()) {
			const q = `%${escapeLike(input.q.trim())}%`
			filters.push(
				or(
					ilike(users.email, q),
					ilike(enpProfiles.firstName, q),
					ilike(enpProfiles.middleName, q),
					ilike(enpProfiles.lastName, q),
					ilike(enpProfiles.rollNo, q),
					eq(enpProfiles.userId, input.q.trim())
				)!
			)
		}
		return filters
	}
}
