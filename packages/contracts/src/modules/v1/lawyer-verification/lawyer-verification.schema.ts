import { z } from "zod"

export const LawyerVerificationStatusEnum = z.enum(["none", "pending", "approved", "rejected"])

export const LawyerVerificationSchema = z.object({
	status: LawyerVerificationStatusEnum,
	ibpCardFileObjectId: z.string().nullable(),
	mcleCardFileObjectId: z.string().nullable(),
	ptrReceiptFileObjectId: z.string().nullable(),
	submittedAt: z.string().nullable(),
	reviewedAt: z.string().nullable(),
	rejectionReason: z.string().nullable(),
})

export const AdminLawyerVerificationSchema = z.object({
	userId: z.string(),
	email: z.string(),
	fullName: z.string(),
	phone: z.string().nullable(),
	status: LawyerVerificationStatusEnum,
	rollNo: z.string().nullable(),
	ibpNo: z.string().nullable(),
	mcleNo: z.string().nullable(),
	ptrNo: z.string().nullable(),
	ibpCardFileObjectId: z.string().nullable(),
	ibpCardFileMime: z.string().nullable(),
	mcleCardFileObjectId: z.string().nullable(),
	mcleCardFileMime: z.string().nullable(),
	ptrReceiptFileObjectId: z.string().nullable(),
	ptrReceiptFileMime: z.string().nullable(),
	submittedAt: z.string().nullable(),
	reviewedAt: z.string().nullable(),
	reviewedByEmail: z.string().nullable(),
	rejectionReason: z.string().nullable(),
})

export const AdminListLawyerVerificationsInputSchema = z.object({
	status: z.enum(["pending", "approved", "rejected", "all"]).default("pending"),
})

export const AdminApproveLawyerVerificationSchema = z.object({
	userId: z.string().min(1),
})

export const AdminRejectLawyerVerificationSchema = z.object({
	userId: z.string().min(1),
	reason: z.string().trim().min(1, "Add a reason so the applicant knows what to fix").max(500),
})

export type LawyerVerification = z.infer<typeof LawyerVerificationSchema>
export type AdminLawyerVerification = z.infer<typeof AdminLawyerVerificationSchema>
export type AdminListLawyerVerificationsInput = z.infer<
	typeof AdminListLawyerVerificationsInputSchema
>
export type AdminApproveLawyerVerificationInput = z.infer<
	typeof AdminApproveLawyerVerificationSchema
>
export type AdminRejectLawyerVerificationInput = z.infer<
	typeof AdminRejectLawyerVerificationSchema
>
