import { z } from "zod"

import {
	CertificateStatusEnum,
	HypervergeStatusEnum,
	IdentityStatusEnum,
	OnboardingStepEnum,
	UserRoleEnum,
} from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const UserProfileSchema = z.object({
	id: z.string(),
	email: z.string().email(),
	name: z.string(),
	role: UserRoleEnum,
	avatarUrl: z.string().nullable(),
	phone: z.string().nullable(),
	identityStatus: IdentityStatusEnum,
	certificateStatus: CertificateStatusEnum,
	onboardingStep: OnboardingStepEnum,
	commissionNumber: z.string().nullable(),
	commissionExpiry: z.string().nullable(),
	/** Issued ENP certificate public id (e.g. QL-ENP-…); null until certified */
	certificateId: z.string().nullable(),
	subOrgId: z.string().nullable(),
	...TimestampFields,
})

export const UpdateProfileSchema = z.object({
	name: z.string().min(1).max(255).optional(),
	phone: z.string().optional(),
	avatarUrl: z.string().url().optional(),
})

export const HypervergeTransactionSchema = z.object({
	id: z.string(),
	userId: z.string(),
	status: HypervergeStatusEnum,
	transactionId: z.string(),
	documentType: z.string(),
	confidence: z.number().min(0).max(100).nullable(),
	reason: z.string().nullable(),
	...TimestampFields,
})

export type UserProfile = z.infer<typeof UserProfileSchema>
export type UpdateProfile = z.infer<typeof UpdateProfileSchema>
export type HypervergeTransaction = z.infer<typeof HypervergeTransactionSchema>
