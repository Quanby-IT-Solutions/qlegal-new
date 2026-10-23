import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, ne } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import type { AdminLawyerVerification } from "@repo/contracts"
import { enpProfiles, fileObjects, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type ListStatus = "pending" | "approved" | "rejected" | "all"

const reviewer = alias(users, "lawyer_verification_reviewer")
const ibpFile = alias(fileObjects, "ibp_card_file")
const mcleFile = alias(fileObjects, "mcle_card_file")
const ptrFile = alias(fileObjects, "ptr_receipt_file")

function iso(d: Date | null | undefined): string | null {
	return d ? d.toISOString() : null
}

function selectVerificationRows() {
	return db
		.select({
			userId: enpProfiles.userId,
			email: users.email,
			prefix: enpProfiles.prefix,
			firstName: enpProfiles.firstName,
			middleName: enpProfiles.middleName,
			lastName: enpProfiles.lastName,
			phone: enpProfiles.phoneE164,
			rollNo: enpProfiles.rollNo,
			ibpNo: enpProfiles.ibpNo,
			mcleNo: enpProfiles.mcleNo,
			ptrNo: enpProfiles.ptrNo,
			status: enpProfiles.lawyerVerificationStatus,
			ibpCardFileObjectId: enpProfiles.ibpCardFileObjectId,
			ibpCardFileMime: ibpFile.mime,
			mcleCardFileObjectId: enpProfiles.mcleCardFileObjectId,
			mcleCardFileMime: mcleFile.mime,
			ptrReceiptFileObjectId: enpProfiles.ptrReceiptFileObjectId,
			ptrReceiptFileMime: ptrFile.mime,
			submittedAt: enpProfiles.lawyerVerificationSubmittedAt,
			reviewedAt: enpProfiles.lawyerVerificationReviewedAt,
			reviewedByEmail: reviewer.email,
			rejectionReason: enpProfiles.lawyerVerificationRejectionReason,
		})
		.from(enpProfiles)
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.leftJoin(ibpFile, eq(ibpFile.id, enpProfiles.ibpCardFileObjectId))
		.leftJoin(mcleFile, eq(mcleFile.id, enpProfiles.mcleCardFileObjectId))
		.leftJoin(ptrFile, eq(ptrFile.id, enpProfiles.ptrReceiptFileObjectId))
		.leftJoin(reviewer, eq(reviewer.id, enpProfiles.lawyerVerificationReviewedByUserId))
}

type VerificationRow = Awaited<ReturnType<typeof selectVerificationRows>>[number]

function toAdminVerification(row: VerificationRow): AdminLawyerVerification {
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
		rollNo: row.rollNo ?? null,
		ibpNo: row.ibpNo ?? null,
		mcleNo: row.mcleNo ?? null,
		ptrNo: row.ptrNo ?? null,
		ibpCardFileObjectId: row.ibpCardFileObjectId ?? null,
		ibpCardFileMime: row.ibpCardFileMime ?? null,
		mcleCardFileObjectId: row.mcleCardFileObjectId ?? null,
		mcleCardFileMime: row.mcleCardFileMime ?? null,
		ptrReceiptFileObjectId: row.ptrReceiptFileObjectId ?? null,
		ptrReceiptFileMime: row.ptrReceiptFileMime ?? null,
		submittedAt: iso(row.submittedAt),
		reviewedAt: iso(row.reviewedAt),
		reviewedByEmail: row.reviewedByEmail ?? null,
		rejectionReason: row.rejectionReason ?? null,
	}
}

export async function listLawyerVerifications(
	status: ListStatus
): Promise<AdminLawyerVerification[]> {
	const where =
		status === "all"
			? ne(enpProfiles.lawyerVerificationStatus, "none")
			: eq(enpProfiles.lawyerVerificationStatus, status)
	const rows = await selectVerificationRows()
		.where(where)
		.orderBy(desc(enpProfiles.lawyerVerificationSubmittedAt))
	return rows.map(toAdminVerification)
}

async function getLawyerVerification(userId: string): Promise<AdminLawyerVerification> {
	const [row] = await selectVerificationRows().where(eq(enpProfiles.userId, userId)).limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: "Lawyer verification not found" })
	return toAdminVerification(row)
}

export async function approveLawyerVerification(
	userId: string,
	actorUserId: string
): Promise<AdminLawyerVerification> {
	const now = new Date()
	const [updated] = await db
		.update(enpProfiles)
		.set({
			lawyerVerificationStatus: "approved",
			lawyerVerificationReviewedAt: now,
			lawyerVerificationReviewedByUserId: actorUserId,
			lawyerVerificationRejectionReason: null,
			updatedAt: now,
		})
		.where(
			and(
				eq(enpProfiles.userId, userId),
				inArray(enpProfiles.lawyerVerificationStatus, ["pending", "rejected"])
			)
		)
		.returning({ userId: enpProfiles.userId })
	if (!updated) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Only pending or rejected verifications can be approved.",
		})
	}
	return getLawyerVerification(userId)
}

export async function rejectLawyerVerification(
	userId: string,
	reason: string,
	actorUserId: string
): Promise<AdminLawyerVerification> {
	const now = new Date()
	const [updated] = await db
		.update(enpProfiles)
		.set({
			lawyerVerificationStatus: "rejected",
			lawyerVerificationReviewedAt: now,
			lawyerVerificationReviewedByUserId: actorUserId,
			lawyerVerificationRejectionReason: reason.trim(),
			updatedAt: now,
		})
		.where(
			and(
				eq(enpProfiles.userId, userId),
				eq(enpProfiles.lawyerVerificationStatus, "pending")
			)
		)
		.returning({ userId: enpProfiles.userId })
	if (!updated) {
		throw new ORPCError("BAD_REQUEST", { message: "Only pending verifications can be rejected." })
	}
	return getLawyerVerification(userId)
}
