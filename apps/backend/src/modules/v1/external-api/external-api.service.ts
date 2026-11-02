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
	or,
	sql,
	type SQL,
} from "drizzle-orm"
import { alias, type PgSelect } from "drizzle-orm/pg-core"

import {
	TOKEN_PHP_PER_TOKEN,
	type GetIntegrationEnpInput,
	type GetIntegrationQreditUsageSummaryInput,
	type IntegrationEnpProfile,
	type IntegrationQreditService,
	type IntegrationQreditUsageSummaryResult,
	type ListIntegrationEnpsInput,
	type ListIntegrationEnpsResult,
	type ListIntegrationQreditUsageInput,
	type ListIntegrationQreditUsageResult,
} from "@repo/contracts"
import { appointments, clientTokenLedger, enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { mapEnpRow, type EnpJoinRow } from "./lib/map-enp-row"
import {
	BILLABLE_APPOINTMENT_STATUS,
	mapQreditUsageItem,
	QREDIT_USAGE_ENTRY_TYPES,
	summarizeQreditUsage,
	toQreditUsageEnp,
	type QreditChargeGroupRow,
	type QreditSessionGroupRow,
	type QreditUsageItemRow,
} from "./lib/qredit-usage"

/** Workspace the Qredits were spent in. */
const usageWorkspace = alias(subOrgs, "usage_workspace")
/** Client who booked the charged appointment. */
const usageClient = alias(users, "usage_client")

/**
 * Date a charge is billed on: the session date, so a fee paid ahead of a session lands in the
 * session's period; charges without a session use the time they were made.
 */
const usageBillableAt = sql`coalesce(${appointments.scheduledAt}, ${clientTokenLedger.createdAt})`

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
			.where(and(eq(enpProfiles.userId, input.id), isNull(users.deletedAt)))
			.limit(1)

		if (!row) {
			throw new NotFoundException(`ENP ${input.id} not found`)
		}

		return mapEnpRow(row as EnpJoinRow)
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

	async listQreditUsage(
		input: ListIntegrationQreditUsageInput & { q?: string }
	): Promise<ListIntegrationQreditUsageResult> {
		const page = input.page ?? 0
		const limit = input.limit ?? 100
		const filters = this.buildQreditUsageFilters(input)
		if (input.service) filters.push(qreditServiceFilter(input.service))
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

		return {
			phpPerQredit: TOKEN_PHP_PER_TOKEN,
			items: rows.map(row => mapQreditUsageItem(row as QreditUsageItemRow)),
			total: Number(totalRow?.total ?? 0),
			page,
			limit,
		}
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
			// Charges without an appointment (KYC, hearings, storage) always count.
			filters.push(
				or(isNull(appointments.id), eq(appointments.status, BILLABLE_APPOINTMENT_STATUS))!
			)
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
