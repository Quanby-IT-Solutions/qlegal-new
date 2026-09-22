import { Injectable, NotFoundException } from "@nestjs/common"
import { and, count, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm"

import type {
	GetIntegrationEnpInput,
	IntegrationEnpProfile,
	ListIntegrationEnpsInput,
	ListIntegrationEnpsResult,
} from "@repo/contracts"
import { enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { mapEnpRow, type EnpJoinRow } from "./lib/map-enp-row"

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
}
