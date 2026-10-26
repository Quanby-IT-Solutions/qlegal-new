import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import type { AdminEnpCommissionCertificate } from "@repo/contracts"
import { enpProfiles, fileObjects, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type ListStatus = "pending" | "approved" | "rejected" | "all"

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
		submittedAt: iso(row.submittedAt),
		reviewedAt: iso(row.reviewedAt),
		reviewedByEmail: row.reviewedByEmail ?? null,
		rejectionReason: row.rejectionReason ?? null,
	}
}

export async function listEnpCommissionCertificates(
	status: ListStatus
): Promise<AdminEnpCommissionCertificate[]> {
	const rows =
		status === "all"
			? await selectCertificateRows().orderBy(desc(enpProfiles.commissionCertificateSubmittedAt))
			: await selectCertificateRows()
					.where(eq(enpProfiles.commissionCertificateStatus, status))
					.orderBy(desc(enpProfiles.commissionCertificateSubmittedAt))
	return rows.map(toAdminCertificate)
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
			courseCompletedAt: now,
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
