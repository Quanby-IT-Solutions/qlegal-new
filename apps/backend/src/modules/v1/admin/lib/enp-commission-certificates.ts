import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import type {
	AdminEnpCommissionCertificate,
	AdminEnpCommissionCertificatesPage,
	AdminListEnpCommissionCertificatesInput,
} from "@repo/contracts"
import { enpProfiles, fileObjects, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

const reviewer = alias(users, "commission_certificate_reviewer")

function iso(d: Date | null | undefined): string | null {
	return d ? d.toISOString() : null
}

function selectCertificateRows() {
	return db
		.select({
			userId: enpProfiles.userId,
			email: users.email,
			prefix: enpProfiles.prefix,
			firstName: enpProfiles.firstName,
			middleName: enpProfiles.middleName,
			lastName: enpProfiles.lastName,
			phone: enpProfiles.phoneE164,
			status: enpProfiles.commissionCertificateStatus,
			fileObjectId: enpProfiles.commissionCertificateFileObjectId,
			fileMime: fileObjects.mime,
			rollNo: enpProfiles.rollNo,
			npnCommissionNo: enpProfiles.npnCommissionNo,
			commissionValidUntil: enpProfiles.commissionValidUntil,
			scCommissionStatus: enpProfiles.scCommissionStatus,
			servicesProvided: enpProfiles.servicesProvided,
			submittedAt: enpProfiles.commissionCertificateSubmittedAt,
			reviewedAt: enpProfiles.commissionCertificateReviewedAt,
			reviewedByEmail: reviewer.email,
			rejectionReason: enpProfiles.commissionCertificateRejectionReason,
		})
		.from(enpProfiles)
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.leftJoin(fileObjects, eq(fileObjects.id, enpProfiles.commissionCertificateFileObjectId))
		.leftJoin(reviewer, eq(reviewer.id, enpProfiles.commissionCertificateReviewedByUserId))
}

type CertificateRow = Awaited<ReturnType<typeof selectCertificateRows>>[number]

function toAdminCertificate(row: CertificateRow): AdminEnpCommissionCertificate {
	const fullName = [row.prefix, row.firstName, row.middleName, row.lastName]
		.map(part => part?.trim())
		.filter(Boolean)
		.join(" ")
	return {
		userId: row.userId,
		email: row.email,
		fullName: fullName || row.email,
		phone: row.phone ?? null,
		status: row.status,
		fileObjectId: row.fileObjectId ?? null,
		fileMime: row.fileMime ?? null,
		rollNo: row.rollNo ?? null,
		npnCommissionNo: row.npnCommissionNo ?? null,
		commissionValidUntil: iso(row.commissionValidUntil),
		scCommissionStatus: row.scCommissionStatus ?? null,
		servicesProvided: row.servicesProvided ?? [],
		submittedAt: iso(row.submittedAt),
		reviewedAt: iso(row.reviewedAt),
		reviewedByEmail: row.reviewedByEmail ?? null,
		rejectionReason: row.rejectionReason ?? null,
	}
}

export async function listEnpCommissionCertificates(
	input: AdminListEnpCommissionCertificatesInput
): Promise<AdminEnpCommissionCertificatesPage> {
	// Deactivated accounts should not appear in the commission-certificate queue or
	// contribute to its status totals. They are no longer active ENP applicants.
	const conditions: SQL[] = [isNull(users.deletedAt)]
	const missingRequirementsSql = sql`(
		NULLIF(BTRIM(${enpProfiles.rollNo}), '') IS NULL
		OR NULLIF(BTRIM(${enpProfiles.npnCommissionNo}), '') IS NULL
		OR ${enpProfiles.commissionValidUntil} IS NULL
	)`
	if (input.status === "missing_credentials") {
		conditions.push(
			eq(enpProfiles.commissionCertificateStatus, "approved"),
			missingRequirementsSql
		)
	} else if (input.status !== "all") {
		conditions.push(eq(enpProfiles.commissionCertificateStatus, input.status))
	}
	if (input.search) {
		const pattern = `%${input.search}%`
		conditions.push(
			or(
				ilike(users.email, pattern),
				ilike(users.name, pattern),
				ilike(enpProfiles.firstName, pattern),
				ilike(enpProfiles.lastName, pattern),
				ilike(enpProfiles.phoneE164, pattern)
			)!
		)
	}
	const where = conditions.length > 0 ? and(...conditions) : undefined
	const page = input.page
	const pageSize = input.pageSize
	const offset = (page - 1) * pageSize

	const [{ total = 0 } = { total: 0 }] = await db
		.select({ total: count() })
		.from(enpProfiles)
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.where(where)

	const rows = await selectCertificateRows()
		.where(where)
		.orderBy(desc(enpProfiles.commissionCertificateSubmittedAt))
		.limit(pageSize)
		.offset(offset)

	const [{ missingNotarialRequirements = 0 } = { missingNotarialRequirements: 0 }] = await db
		.select({ missingNotarialRequirements: count() })
		.from(enpProfiles)
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.where(
			and(
				eq(enpProfiles.commissionCertificateStatus, "approved"),
				isNull(users.deletedAt),
				missingRequirementsSql
			)
		)

	return {
		items: rows.map(toAdminCertificate),
		total: Number(total),
		missingNotarialRequirements: Number(missingNotarialRequirements),
		page,
		pageSize,
	}
}

async function getEnpCommissionCertificate(userId: string): Promise<AdminEnpCommissionCertificate> {
	const [row] = await selectCertificateRows().where(eq(enpProfiles.userId, userId)).limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: "ENP application not found" })
	return toAdminCertificate(row)
}

/**
 * Approval marks the certification course complete, so `isEnpOnboardingComplete` passes and the
 * applicant's effective role becomes `enp` without taking QLearn.
 */
export async function approveEnpCommissionCertificate(
	userId: string,
	actorUserId: string
): Promise<AdminEnpCommissionCertificate> {
	const now = new Date()
	const [updated] = await db
		.update(enpProfiles)
		.set({
			commissionCertificateStatus: "approved",
			commissionCertificateReviewedAt: now,
			commissionCertificateReviewedByUserId: actorUserId,
			commissionCertificateRejectionReason: null,
			// Keep the real QLearn completion date when there is one. `certificate_status` stays
			// `certified` because many notarial gates still read it.
			courseCompletedAt: sql`coalesce(${enpProfiles.courseCompletedAt}, ${now})`,
			certificateStatus: "certified",
			updatedAt: now,
		})
		.where(
			and(
				eq(enpProfiles.userId, userId),
				inArray(enpProfiles.commissionCertificateStatus, ["pending", "rejected"])
			)
		)
		.returning({ userId: enpProfiles.userId })
	if (!updated) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Only pending or rejected certificates can be approved.",
		})
	}
	return getEnpCommissionCertificate(userId)
}

export async function rejectEnpCommissionCertificate(
	userId: string,
	reason: string,
	actorUserId: string
): Promise<AdminEnpCommissionCertificate> {
	const now = new Date()
	const [updated] = await db
		.update(enpProfiles)
		.set({
			commissionCertificateStatus: "rejected",
			commissionCertificateReviewedAt: now,
			commissionCertificateReviewedByUserId: actorUserId,
			commissionCertificateRejectionReason: reason.trim(),
			updatedAt: now,
		})
		.where(
			and(eq(enpProfiles.userId, userId), eq(enpProfiles.commissionCertificateStatus, "pending"))
		)
		.returning({ userId: enpProfiles.userId })
	if (!updated) {
		throw new ORPCError("BAD_REQUEST", { message: "Only pending certificates can be rejected." })
	}
	return getEnpCommissionCertificate(userId)
}
