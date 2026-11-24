import { z } from "zod"

import {
	NPN_COMMISSION_REGEX,
	ROLL_NUMBER_REGEX,
} from "../auth-profile/notarial-credential-patterns.js"

/**
 * `revoked`: a superadmin took back an earlier approval (T-007). It is not `rejected`, which means
 * an application failed review. Only `approved` makes someone an ENP.
 */
export const EnpCommissionCertificateStatusEnum = z.enum([
	"none",
	"pending",
	"approved",
	"rejected",
	"revoked",
])

/** Revocation and rejection reasons: trimmed, 1–500 characters, plain text. */
export const COMMISSION_CERTIFICATE_REASON_MAX = 500

/** The active revocation as the ENP sees it. Never carries who revoked it. */
export const EnpCommissionCertificateRevocationSchema = z.object({
	revokedAt: z.string(),
	reason: z.string(),
})

/** Applicant-facing view of their uploaded commission status certificate. */
export const EnpCommissionCertificateSchema = z.object({
	status: EnpCommissionCertificateStatusEnum,
	fileObjectId: z.string().nullable(),
	submittedAt: z.string().nullable(),
	reviewedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	noticeDismissedAt: z.string().nullable(),
	/** Non-null while a revocation is active, through a pending or rejected replacement. */
	revocation: EnpCommissionCertificateRevocationSchema.nullable().optional(),
	/**
	 * When a superadmin uploaded the current certificate for this user (and so approved it). Null
	 * when the user uploaded it. Never says which admin.
	 */
	uploadedForYouAt: z.string().nullable().optional(),
})

export const AdminEnpCommissionCertificateSchema = z.object({
	userId: z.string(),
	email: z.string(),
	fullName: z.string(),
	phone: z.string().nullable(),
	status: EnpCommissionCertificateStatusEnum,
	fileObjectId: z.string().nullable(),
	fileMime: z.string().nullable(),
	rollNo: z.string().nullable(),
	npnCommissionNo: z.string().nullable(),
	commissionValidUntil: z.string().nullable(),
	scCommissionStatus: z.string().nullable(),
	servicesProvided: z.array(z.string()),
	submittedAt: z.string().nullable(),
	reviewedAt: z.string().nullable(),
	reviewedByEmail: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	/** Opaque server token; revoke sends it back so a stale tab can not act on a newer review. */
	revision: z.string(),
	/** The active revocation (admin-only fields). Null when none is active. */
	revokedAt: z.string().nullable(),
	revokedByEmail: z.string().nullable(),
	revocationReason: z.string().nullable(),
	/** True while a revocation is active, including a pending or rejected replacement. */
	revokedLineage: z.boolean(),
	/** The superadmin who uploaded the current file for this user; null when the user did. */
	uploadedByEmail: z.string().nullable().optional(),
})

export const AdminListEnpCommissionCertificatesInputSchema = z.object({
	status: z
		.enum(["pending", "approved", "rejected", "revoked", "none", "missing_credentials", "all"])
		.default("pending"),
	search: z.string().trim().min(2).max(120).optional(),
	page: z.coerce.number().int().min(1).default(1),
	pageSize: z.coerce.number().int().min(1).max(10).default(10),
})

export const AdminEnpCommissionCertificatesPageSchema = z.object({
	items: z.array(AdminEnpCommissionCertificateSchema),
	total: z.number().int().nonnegative(),
	missingNotarialRequirements: z.number().int().nonnegative(),
	page: z.number().int().positive(),
	pageSize: z.number().int().positive().max(10),
})

export const AdminApproveEnpCommissionCertificateSchema = z.object({
	userId: z.string().min(1),
	/** When sent, must still be current, so a delayed approve can not approve a replaced file. */
	expectedRevision: z.string().min(1).max(32).optional(),
})

export const AdminRejectEnpCommissionCertificateSchema = z.object({
	userId: z.string().min(1),
	reason: z.string().trim().min(1, "Add a reason so the applicant knows what to fix").max(500),
	/** Required, like revoke: must still be current, so a delayed reject can't reject a replaced file. */
	expectedRevision: z.string().min(1).max(32),
})

export const AdminRevokeEnpCommissionCertificateSchema = z.object({
	userId: z.string().min(1),
	reason: z
		.string()
		.trim()
		.min(1, "Enter a reason. Spaces alone don't count.")
		.max(COMMISSION_CERTIFICATE_REASON_MAX, "Keep the reason to 500 characters or fewer."),
	expectedRevision: z.string().min(1).max(32),
})

/** `CONFLICT` data for a revoke that lost a race or targeted a non-approved certificate. */
export const AdminRevokeEnpCommissionCertificateConflictSchema = z.object({
	currentStatus: EnpCommissionCertificateStatusEnum,
	currentRevision: z.string(),
})

/**
 * `data` of a stale approve or reject `CONFLICT`: the current state plus
 * `code: commission_certificate_changed`, the code a stale upload carries in `error.details.code`.
 */
export const AdminReviewEnpCommissionCertificateConflictSchema =
	AdminRevokeEnpCommissionCertificateConflictSchema.extend({
		code: z.literal("commission_certificate_changed"),
	})

/**
 * Superadmin upload on behalf (T-007 scope addition): `POST /v1/files/admin/enp-commission-certificate-upload`,
 * multipart. Only the file is required; `replace` must be `true` when the user already has a
 * pending or approved certificate, `clearRevocation` must be `true` while a revocation is active
 * (the upload clears it), and `expectedRevision`, when sent, must still be current.
 */
export const AdminUploadEnpCommissionCertificateFieldsSchema = z.object({
	userId: z.string().trim().min(1, "Choose the user to upload for."),
	replace: z
		.union([z.boolean(), z.enum(["true", "false"])])
		.optional()
		.transform(value => value === true || value === "true"),
	clearRevocation: z
		.union([z.boolean(), z.enum(["true", "false"])])
		.optional()
		.transform(value => value === true || value === "true"),
	expectedRevision: z.string().trim().min(1).max(32).optional(),
})

/** Error `code` (in `error.details.code`) when a pending or approved certificate needs `replace`. */
export const ADMIN_CERTIFICATE_UPLOAD_REPLACE_REQUIRED = "commission_certificate_replace_required"
/** Error `code` when the target's certificate is revoked and the upload lacks `clearRevocation`. */
export const ADMIN_CERTIFICATE_UPLOAD_REVOCATION_CLEAR_REQUIRED =
	"commission_certificate_revocation_clear_required"
/** Error `code` when the certificate changed after the admin opened it. */
export const ADMIN_CERTIFICATE_UPLOAD_CHANGED = "commission_certificate_changed"

export const AdminUploadEnpCommissionCertificateResultSchema = z.object({
	certificate: AdminEnpCommissionCertificateSchema,
	/** True when a pending or approved certificate was replaced. */
	replaced: z.boolean(),
})

/** Normalises an NPN the way the lookup does: trimmed, upper-cased. */
export function normalizeNpnForLookup(value: string): string {
	return value.trim().toUpperCase()
}

export const AdminVerifyNpnCommissionSchema = z.object({
	npn: z
		.string()
		.transform(normalizeNpnForLookup)
		.pipe(z.string().regex(NPN_COMMISSION_REGEX, "Enter an NPN like NPN-2025-012345 or 2019-12.")),
	rollNo: z
		.string()
		.trim()
		.regex(ROLL_NUMBER_REGEX, "Use 1 to 6 digits.")
		.optional(),
})

/**
 * Status only (Ken D7): no name, stored Roll, validity, region, link, match count or raw body.
 * `needs_roll` does not say whether there were zero or several local matches.
 */
export const AdminVerifyNpnCommissionResultSchema = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("verified_status"),
		/** Normalised Supreme Court status word, e.g. `active`, `suspended`, or any other word. */
		scStatus: z.string().min(1),
		checkedAt: z.string(),
	}),
	z.object({ kind: z.literal("needs_roll") }),
	z.object({ kind: z.literal("invalid_pair"), checkedAt: z.string() }),
	z.object({ kind: z.literal("unknown"), checkedAt: z.string() }),
])

export type EnpCommissionCertificate = z.infer<typeof EnpCommissionCertificateSchema>
export type AdminEnpCommissionCertificate = z.infer<typeof AdminEnpCommissionCertificateSchema>
export type AdminListEnpCommissionCertificatesInput = z.infer<
	typeof AdminListEnpCommissionCertificatesInputSchema
>
export type AdminEnpCommissionCertificatesPage = z.infer<
	typeof AdminEnpCommissionCertificatesPageSchema
>
export type AdminApproveEnpCommissionCertificateInput = z.infer<
	typeof AdminApproveEnpCommissionCertificateSchema
>
export type AdminRejectEnpCommissionCertificateInput = z.infer<
	typeof AdminRejectEnpCommissionCertificateSchema
>
export type EnpCommissionCertificateStatus = z.infer<typeof EnpCommissionCertificateStatusEnum>
export type EnpCommissionCertificateRevocation = z.infer<
	typeof EnpCommissionCertificateRevocationSchema
>
export type AdminRevokeEnpCommissionCertificateInput = z.infer<
	typeof AdminRevokeEnpCommissionCertificateSchema
>
export type AdminRevokeEnpCommissionCertificateConflict = z.infer<
	typeof AdminRevokeEnpCommissionCertificateConflictSchema
>
export type AdminReviewEnpCommissionCertificateConflict = z.infer<
	typeof AdminReviewEnpCommissionCertificateConflictSchema
>
export type AdminVerifyNpnCommissionInput = z.infer<typeof AdminVerifyNpnCommissionSchema>
export type AdminVerifyNpnCommissionResult = z.infer<typeof AdminVerifyNpnCommissionResultSchema>
export type AdminUploadEnpCommissionCertificateFields = z.infer<
	typeof AdminUploadEnpCommissionCertificateFieldsSchema
>
export type AdminUploadEnpCommissionCertificateResult = z.infer<
	typeof AdminUploadEnpCommissionCertificateResultSchema
>
