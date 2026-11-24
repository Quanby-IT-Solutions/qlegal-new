import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	NotFoundException,
} from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import {
	ADMIN_CERTIFICATE_UPLOAD_CHANGED,
	ADMIN_CERTIFICATE_UPLOAD_REPLACE_REQUIRED,
	ADMIN_CERTIFICATE_UPLOAD_REVOCATION_CLEAR_REQUIRED,
	can,
	type AdminEnpCommissionCertificate,
	type AdminEnpCommissionCertificatesPage,
	type AdminListEnpCommissionCertificatesInput,
	type AdminReviewEnpCommissionCertificateConflict,
	type AdminRevokeEnpCommissionCertificateConflict,
	type EnpCommissionCertificateStatus,
} from "@repo/contracts"
import {
	auditEvents,
	documentReviewOffers,
	documentReviewRequests,
	enpProfiles,
	fileObjects,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

const reviewer = alias(users, "commission_certificate_reviewer")
const revoker = alias(users, "commission_certificate_revoker")
const uploader = alias(users, "commission_certificate_uploader")

/** Only a superadmin may revoke, or re-approve a certificate whose approval was revoked. */
export const REVOKED_LINEAGE_REAPPROVAL_MESSAGE =
	"Re-approving a certificate whose approval was revoked needs a superadmin."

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
			revision: enpProfiles.commissionCertificateRevision,
			revokedAt: enpProfiles.commissionCertificateRevokedAt,
			revokedByEmail: revoker.email,
			revocationReason: enpProfiles.commissionCertificateRevocationReason,
			uploadedByEmail: uploader.email,
		})
		.from(enpProfiles)
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.leftJoin(fileObjects, eq(fileObjects.id, enpProfiles.commissionCertificateFileObjectId))
		.leftJoin(reviewer, eq(reviewer.id, enpProfiles.commissionCertificateReviewedByUserId))
		.leftJoin(revoker, eq(revoker.id, enpProfiles.commissionCertificateRevokedByUserId))
		.leftJoin(uploader, eq(uploader.id, enpProfiles.commissionCertificateUploadedByUserId))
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
		revision: String(row.revision ?? 0),
		revokedAt: iso(row.revokedAt),
		revokedByEmail: row.revokedAt ? (row.revokedByEmail ?? null) : null,
		revocationReason: row.revokedAt ? (row.revocationReason ?? null) : null,
		revokedLineage: row.revokedAt !== null && row.revokedAt !== undefined,
		uploadedByEmail: row.uploadedByEmail ?? null,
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
		conditions.push(eq(enpProfiles.commissionCertificateStatus, "approved"), missingRequirementsSql)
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

export async function getEnpCommissionCertificate(
	userId: string
): Promise<AdminEnpCommissionCertificate> {
	const [row] = await selectCertificateRows().where(eq(enpProfiles.userId, userId)).limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: "ENP application not found" })
	return toAdminCertificate(row)
}

/**
 * Approval marks the certification course complete, so `isEnpOnboardingComplete` passes and the
 * applicant's effective role becomes `enp` without taking QLearn.
 *
 * A certificate whose approval was revoked (an active revocation marker, through a pending or
 * rejected replacement) can only be re-approved by a superadmin; that re-approval clears the
 * marker. The audit trail keeps the history. `revoked` itself is never approved directly: the
 * ENP must upload a replacement first.
 *
 * `expectedRevision`, when sent, must still be current, so a delayed click can not approve a file
 * that was replaced after the admin looked at it. The update is conditional on the revision read
 * here either way, so a revoke or upload that lands in between wins.
 */
export async function approveEnpCommissionCertificate(
	userId: string,
	actorUserId: string,
	options: { actorRole?: string | null; expectedRevision?: string } = {}
): Promise<AdminEnpCommissionCertificate> {
	const now = new Date()
	// The status change and its audit row commit together (T-007 review): no unaudited approval,
	// and a failed audit leaves the certificate as it was.
	await db.transaction(async tx => {
		const [current] = await tx
			.select({
				status: enpProfiles.commissionCertificateStatus,
				revision: enpProfiles.commissionCertificateRevision,
				revokedAt: enpProfiles.commissionCertificateRevokedAt,
				fileObjectId: enpProfiles.commissionCertificateFileObjectId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
			.for("update")
		if (!current) throw new ORPCError("NOT_FOUND", { message: "ENP application not found" })
		// T-008 §3.2: re-approval after a revocation needs the capability (super admin or
		// Operations Admin); ordinary admin stays excluded.
		if (current.revokedAt && !can(options.actorRole, "certificates.reapproveRevoked")) {
			throw new ORPCError("FORBIDDEN", { message: REVOKED_LINEAGE_REAPPROVAL_MESSAGE })
		}
		assertExpectedReviewRevision(current, options.expectedRevision)

		const nextRevision = current.revision + 1
		const [updated] = await tx
			.update(enpProfiles)
			.set({
				commissionCertificateStatus: "approved",
				commissionCertificateReviewedAt: now,
				commissionCertificateReviewedByUserId: actorUserId,
				commissionCertificateRejectionReason: null,
				// Re-approval by a superadmin ends the active revocation; history stays in the audit log.
				commissionCertificateRevokedAt: null,
				commissionCertificateRevokedByUserId: null,
				commissionCertificateRevocationReason: null,
				commissionCertificateRevocationNotifiedAt: null,
				commissionCertificateRevision: nextRevision,
				// Keep the real QLearn completion date when there is one. `certificate_status` stays
				// `certified` because many notarial gates still read it.
				courseCompletedAt: sql`coalesce(${enpProfiles.courseCompletedAt}, ${now})`,
				certificateStatus: "certified",
				updatedAt: now,
			})
			.where(
				and(
					eq(enpProfiles.userId, userId),
					inArray(enpProfiles.commissionCertificateStatus, ["pending", "rejected"]),
					eq(enpProfiles.commissionCertificateRevision, current.revision)
				)
			)
			.returning({ userId: enpProfiles.userId })
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only pending or rejected certificates can be approved.",
			})
		}
		await tx.insert(auditEvents).values({
			actorUserId,
			subOrgId: null,
			eventType: "admin_enp_commission_certificate_approved",
			targetTable: "enp_profiles",
			targetId: userId,
			payload: {
				fileObjectId: current.fileObjectId ?? null,
				actorId: actorUserId,
				oldStatus: current.status,
				newStatus: "approved",
				previousRevision: current.revision,
				revision: nextRevision,
				revocationCleared: current.revokedAt !== null,
			},
		})
	})
	return getEnpCommissionCertificate(userId)
}

/**
 * `CONFLICT` when the admin's view of the certificate is stale (approve and reject). Its `data`
 * carries `code: commission_certificate_changed`, the code upload uses, so the page treats a stale
 * approve, reject and upload the same way (T-007 re-review).
 */
function assertExpectedReviewRevision(
	current: { status: EnpCommissionCertificateStatus; revision: number },
	expectedRevision: string | undefined
): void {
	if (expectedRevision !== undefined && expectedRevision !== String(current.revision)) {
		throw new ORPCError("CONFLICT", {
			message: "This certificate changed since you opened it. Refresh and review it again.",
			data: {
				code: ADMIN_CERTIFICATE_UPLOAD_CHANGED,
				currentStatus: current.status,
				currentRevision: String(current.revision),
			} satisfies AdminReviewEnpCommissionCertificateConflict,
		})
	}
}

export async function rejectEnpCommissionCertificate(
	userId: string,
	reason: string,
	actorUserId: string,
	options: { expectedRevision: string }
): Promise<AdminEnpCommissionCertificate> {
	const now = new Date()
	const trimmed = reason.trim()
	// Same as approve: the status change and its audit row commit together (T-007 review).
	await db.transaction(async tx => {
		const [current] = await tx
			.select({
				status: enpProfiles.commissionCertificateStatus,
				revision: enpProfiles.commissionCertificateRevision,
				fileObjectId: enpProfiles.commissionCertificateFileObjectId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
			.for("update")
		if (!current) throw new ORPCError("NOT_FOUND", { message: "ENP application not found" })
		assertExpectedReviewRevision(current, options.expectedRevision)

		const nextRevision = current.revision + 1
		const [updated] = await tx
			.update(enpProfiles)
			.set({
				commissionCertificateStatus: "rejected",
				commissionCertificateReviewedAt: now,
				commissionCertificateReviewedByUserId: actorUserId,
				commissionCertificateRejectionReason: trimmed,
				commissionCertificateRevision: nextRevision,
				updatedAt: now,
			})
			.where(
				and(
					eq(enpProfiles.userId, userId),
					eq(enpProfiles.commissionCertificateStatus, "pending"),
					eq(enpProfiles.commissionCertificateRevision, current.revision)
				)
			)
			.returning({ userId: enpProfiles.userId })
		if (!updated) {
			throw new ORPCError("BAD_REQUEST", { message: "Only pending certificates can be rejected." })
		}
		await tx.insert(auditEvents).values({
			actorUserId,
			subOrgId: null,
			eventType: "admin_enp_commission_certificate_rejected",
			targetTable: "enp_profiles",
			targetId: userId,
			payload: {
				fileObjectId: current.fileObjectId ?? null,
				reason: trimmed,
				actorId: actorUserId,
				oldStatus: current.status,
				newStatus: "rejected",
				previousRevision: current.revision,
				revision: nextRevision,
			},
		})
	})
	return getEnpCommissionCertificate(userId)
}

export type RevokeEnpCommissionCertificateResult = {
	certificate: AdminEnpCommissionCertificate
	/** The revision the revocation created; the notice email is deduplicated on it. */
	revision: number
	revokedAt: Date
}

/**
 * Approved → revoked, by a superadmin (T-007).
 *
 * - Compare-and-swap on `status = 'approved' AND revision = expectedRevision`, so a double click,
 *   a second tab or a second superadmin produces one transition; the loser gets `CONFLICT` with
 *   the current status and revision, and the reason is never rewritten.
 * - The status write and its `admin_enp_commission_certificate_revoked` audit row commit in one
 *   transaction: no unaudited revoke, and a failed audit leaves the certificate approved.
 * - The file, the approval reviewer/time, QLearn completion, `certificate_status`, SC status and
 *   every appointment are left alone. Notarization stops because every notarial gate requires
 *   `approved`.
 */
export async function revokeEnpCommissionCertificate(args: {
	userId: string
	reason: string
	expectedRevision: string
	actorUserId: string
}): Promise<RevokeEnpCommissionCertificateResult> {
	const reason = args.reason.trim()
	const now = new Date()

	const transition = await db.transaction(async tx => {
		const [current] = await tx
			.select({
				status: enpProfiles.commissionCertificateStatus,
				revision: enpProfiles.commissionCertificateRevision,
				fileObjectId: enpProfiles.commissionCertificateFileObjectId,
				reviewedAt: enpProfiles.commissionCertificateReviewedAt,
				reviewedByUserId: enpProfiles.commissionCertificateReviewedByUserId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)
			.for("update")
		if (!current) throw new ORPCError("NOT_FOUND", { message: "ENP application not found" })

		const conflict = (): never => {
			throw new ORPCError("CONFLICT", {
				message:
					current.status === "revoked"
						? "This certificate was already revoked."
						: "This certificate is no longer the approved version you opened.",
				data: {
					currentStatus: current.status,
					currentRevision: String(current.revision),
				} satisfies AdminRevokeEnpCommissionCertificateConflict,
			})
		}
		if (current.status !== "approved" || String(current.revision) !== args.expectedRevision) {
			conflict()
		}

		const nextRevision = current.revision + 1
		const [updated] = await tx
			.update(enpProfiles)
			.set({
				commissionCertificateStatus: "revoked",
				commissionCertificateRevokedAt: now,
				commissionCertificateRevokedByUserId: args.actorUserId,
				commissionCertificateRevocationReason: reason,
				commissionCertificateRevocationNotifiedAt: null,
				commissionCertificateRevision: nextRevision,
				updatedAt: now,
			})
			.where(
				and(
					eq(enpProfiles.userId, args.userId),
					eq(enpProfiles.commissionCertificateStatus, "approved"),
					eq(enpProfiles.commissionCertificateRevision, current.revision)
				)
			)
			.returning({ userId: enpProfiles.userId })
		if (!updated) conflict()

		// T-007 re-review: the ENP's open marketplace offers on notarial reviews are withdrawn with
		// the revoke, so a client can't pick one. Consultation offers stay (no commission needed).
		const withdrawnOffers = await tx
			.update(documentReviewOffers)
			.set({ status: "withdrawn", updatedAt: now })
			.where(
				and(
					eq(documentReviewOffers.enpUserId, args.userId),
					eq(documentReviewOffers.status, "active"),
					inArray(
						documentReviewOffers.reviewRequestId,
						tx
							.select({ id: documentReviewRequests.id })
							.from(documentReviewRequests)
							.where(
								sql`coalesce(${documentReviewRequests.appointmentPurpose}, 'notarization') <> 'consultation'`
							)
					)
				)
			)
			.returning({ id: documentReviewOffers.id })

		await tx.insert(auditEvents).values({
			actorUserId: args.actorUserId,
			subOrgId: null,
			eventType: "admin_enp_commission_certificate_revoked",
			targetTable: "enp_profiles",
			targetId: args.userId,
			payload: {
				actorId: args.actorUserId,
				oldStatus: "approved",
				newStatus: "revoked",
				fileObjectId: current.fileObjectId ?? null,
				reason,
				previousRevision: current.revision,
				revision: nextRevision,
				approvedAt: iso(current.reviewedAt),
				approvedByUserId: current.reviewedByUserId ?? null,
				revokedAt: now.toISOString(),
				withdrawnOfferIds: withdrawnOffers.map(offer => offer.id),
			},
		})
		return { revision: nextRevision }
	})

	return {
		certificate: await getEnpCommissionCertificate(args.userId),
		revision: transition.revision,
		revokedAt: now,
	}
}

/** Refusals for a superadmin upload on behalf: they read as a plain admin error on the page. */
export const ADMIN_UPLOAD_COPY = {
	userNotFound: "That user wasn't found.",
	noProfile:
		"This account hasn't started an ENP application, so there's no certificate to attach. Ask them to start one from Profile first.",
	staff: "Platform staff accounts can't hold a commission certificate.",
	replaceRequired: (status: "pending" | "approved") =>
		`This user already has ${status === "approved" ? "an approved" : "a pending"} certificate. Confirm you want to replace it.`,
	changed: "This certificate changed since you opened it. Review the row again before uploading.",
	revocationClearRequired:
		"This user's certificate is revoked. Confirm you understand the upload clears the revocation.",
} as const

type UploadState = {
	status: EnpCommissionCertificateStatus
	revision: number
	/** Non-null while a revocation is active (revoked, or a pending/rejected replacement). */
	revokedAt: Date | null
}

type UploadOptions = { replace: boolean; clearRevocation: boolean; expectedRevision?: string }

/**
 * The replace and freshness rules for a superadmin upload on behalf. A pending or approved
 * certificate is only replaced when `replace` is set; while a revocation is active the upload,
 * which clears it, needs `clearRevocation` (Ken); `expectedRevision`, when sent, must still be
 * current. All are `409`s with a machine-readable `code` the page reads.
 */
export function assertAdminCertificateUploadAllowed(
	current: UploadState,
	options: UploadOptions
): void {
	if (
		options.expectedRevision !== undefined &&
		options.expectedRevision !== String(current.revision)
	) {
		throw new ConflictException({
			message: ADMIN_UPLOAD_COPY.changed,
			code: ADMIN_CERTIFICATE_UPLOAD_CHANGED,
			currentStatus: current.status,
			currentRevision: String(current.revision),
		})
	}
	if ((current.status === "revoked" || current.revokedAt !== null) && !options.clearRevocation) {
		throw new ConflictException({
			message: ADMIN_UPLOAD_COPY.revocationClearRequired,
			code: ADMIN_CERTIFICATE_UPLOAD_REVOCATION_CLEAR_REQUIRED,
			currentStatus: current.status,
			currentRevision: String(current.revision),
		})
	}
	if ((current.status === "pending" || current.status === "approved") && !options.replace) {
		throw new ConflictException({
			message: ADMIN_UPLOAD_COPY.replaceRequired(current.status),
			code: ADMIN_CERTIFICATE_UPLOAD_REPLACE_REQUIRED,
			currentStatus: current.status,
			currentRevision: String(current.revision),
		})
	}
}

/**
 * Who the file is stored for, read before any bytes are stored so a refused upload leaves nothing
 * behind. The target needs an ENP profile (lawyers, and clients who started the application);
 * deleted accounts and platform staff are refused.
 */
export async function loadAdminCertificateUploadTarget(
	userId: string,
	options: UploadOptions
): Promise<UploadState & { subOrgId: string }> {
	const [row] = await db
		.select({
			deletedAt: users.deletedAt,
			platformRole: users.platformRole,
			subOrgId: enpProfiles.subOrgId,
			status: enpProfiles.commissionCertificateStatus,
			revision: enpProfiles.commissionCertificateRevision,
			revokedAt: enpProfiles.commissionCertificateRevokedAt,
		})
		.from(users)
		.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
		.where(eq(users.id, userId))
		.limit(1)
	if (!row || row.deletedAt) throw new NotFoundException(ADMIN_UPLOAD_COPY.userNotFound)
	if (row.platformRole && row.platformRole !== "none") {
		throw new ForbiddenException(ADMIN_UPLOAD_COPY.staff)
	}
	if (!row.subOrgId || !row.status) throw new BadRequestException(ADMIN_UPLOAD_COPY.noProfile)
	const state = { status: row.status, revision: row.revision ?? 0, revokedAt: row.revokedAt }
	assertAdminCertificateUploadAllowed(state, options)
	return { ...state, subOrgId: row.subOrgId }
}

export type AdminCertificateUploadResult = {
	replaced: boolean
	approvedAt: Date
	revision: number
}

/**
 * A superadmin uploaded a certificate for this user (T-007 scope addition, Ken): it is approved at
 * once. The approval and its audit row (actor, target user, file) commit in one transaction, on
 * the row locked and re-checked against the state the upload was checked against, so a revoke,
 * review or user upload that lands meanwhile wins and this one gets a `409`.
 *
 * Like a superadmin re-approval it ends an active revocation (history stays in the audit log).
 * Roll, NPN, validity and SC status are left alone: without them the strict notarial guard keeps
 * notarization paused, which is expected.
 *
 * Returns once the transaction has committed and does no read after it: the caller reads the
 * certificate separately, so a failed read is never mistaken for a failed approval (T-007
 * re-review).
 */
export async function approveCommissionCertificateUploadedForUser(args: {
	userId: string
	actorUserId: string
	fileObjectId: string
	replace: boolean
	clearRevocation: boolean
	expectedRevision?: string
	/** The revision the upload was checked against before the file was stored. */
	checkedRevision: number
	now?: Date
}): Promise<AdminCertificateUploadResult> {
	const now = args.now ?? new Date()
	const transition = await db.transaction(async tx => {
		const [current] = await tx
			.select({
				status: enpProfiles.commissionCertificateStatus,
				revision: enpProfiles.commissionCertificateRevision,
				fileObjectId: enpProfiles.commissionCertificateFileObjectId,
				revokedAt: enpProfiles.commissionCertificateRevokedAt,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)
			.for("update")
		if (!current) throw new BadRequestException(ADMIN_UPLOAD_COPY.noProfile)
		assertAdminCertificateUploadAllowed(current, {
			replace: args.replace,
			clearRevocation: args.clearRevocation,
			expectedRevision: args.expectedRevision ?? String(args.checkedRevision),
		})

		const nextRevision = current.revision + 1
		const [updated] = await tx
			.update(enpProfiles)
			.set({
				commissionCertificateFileObjectId: args.fileObjectId,
				commissionCertificateStatus: "approved",
				commissionCertificateSubmittedAt: now,
				commissionCertificateReviewedAt: now,
				commissionCertificateReviewedByUserId: args.actorUserId,
				commissionCertificateRejectionReason: null,
				commissionCertificateUploadedByUserId: args.actorUserId,
				commissionCertificateNoticeDismissedAt: now,
				commissionCertificateRevokedAt: null,
				commissionCertificateRevokedByUserId: null,
				commissionCertificateRevocationReason: null,
				commissionCertificateRevocationNotifiedAt: null,
				commissionCertificateRevision: nextRevision,
				// Same as an approval: the course counts as complete and `certificate_status` stays
				// `certified` for the notarial gates that still read it.
				courseCompletedAt: sql`coalesce(${enpProfiles.courseCompletedAt}, ${now})`,
				certificateStatus: "certified",
				updatedAt: now,
			})
			.where(
				and(
					eq(enpProfiles.userId, args.userId),
					eq(enpProfiles.commissionCertificateStatus, current.status),
					eq(enpProfiles.commissionCertificateRevision, current.revision)
				)
			)
			.returning({ userId: enpProfiles.userId })
		if (!updated) {
			throw new ConflictException({
				message: ADMIN_UPLOAD_COPY.changed,
				code: ADMIN_CERTIFICATE_UPLOAD_CHANGED,
			})
		}

		const replaced = current.status === "pending" || current.status === "approved"
		await tx.insert(auditEvents).values({
			actorUserId: args.actorUserId,
			subOrgId: null,
			eventType: "admin_enp_commission_certificate_uploaded_for_user",
			targetTable: "enp_profiles",
			targetId: args.userId,
			payload: {
				actorId: args.actorUserId,
				targetUserId: args.userId,
				fileObjectId: args.fileObjectId,
				previousFileObjectId: current.fileObjectId ?? null,
				oldStatus: current.status,
				newStatus: "approved",
				replaced,
				revocationCleared: current.revokedAt !== null && current.revokedAt !== undefined,
				previousRevision: current.revision,
				revision: nextRevision,
				approvedAt: now.toISOString(),
			},
		})
		return { revision: nextRevision, replaced }
	})

	return {
		replaced: transition.replaced,
		approvedAt: now,
		revision: transition.revision,
	}
}
