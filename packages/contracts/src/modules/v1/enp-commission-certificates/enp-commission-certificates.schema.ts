import { z } from "zod"

export const EnpCommissionCertificateStatusEnum = z.enum([
	"none",
	"pending",
	"approved",
	"rejected",
])

/** Applicant-facing view of their uploaded commission status certificate. */
export const EnpCommissionCertificateSchema = z.object({
	status: EnpCommissionCertificateStatusEnum,
	fileObjectId: z.string().nullable(),
	submittedAt: z.string().nullable(),
	reviewedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
	noticeDismissedAt: z.string().nullable(),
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
})

export const AdminListEnpCommissionCertificatesInputSchema = z.object({
	status: z
		.enum(["pending", "approved", "rejected", "missing_credentials", "all"])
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
})

export const AdminRejectEnpCommissionCertificateSchema = z.object({
	userId: z.string().min(1),
	reason: z.string().trim().min(1, "Add a reason so the applicant knows what to fix").max(500),
})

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
