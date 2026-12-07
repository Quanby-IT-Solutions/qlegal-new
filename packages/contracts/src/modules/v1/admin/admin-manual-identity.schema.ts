import { z } from "zod"

import { IdentityStatusEnum } from "../shared/enums.js"

/**
 * Super admin manual government ID, for users whose ID HyperVerge does not support. The labels
 * match the backend's HyperVerge display labels so certificates and the notarial book print the
 * same text either way; `other` takes a free-text type name.
 */
export const MANUAL_ID_TYPE_LABELS = [
	"Philippine National ID",
	"LTO Driver's License",
	"Philippine Passport",
	"Foreign Passport",
	"Unified Multi-purpose ID (UMID)",
	"Philippine SSS ID",
	"Philippine Postal ID",
	"PhilHealth ID",
	"Voter's ID",
	"PRC ID",
	"NBI Clearance",
	"Integrated Bar of the Philippines ID",
] as const

export const MANUAL_ID_TYPE_OTHER = "other" as const

export const ManualIdTypeOptionEnum = z.enum([...MANUAL_ID_TYPE_LABELS, MANUAL_ID_TYPE_OTHER])
export type ManualIdTypeOption = z.infer<typeof ManualIdTypeOptionEnum>

/** Issuing agency to prefill "Place of issue / authority" (editable). */
export const MANUAL_ID_ISSUING_AUTHORITY: Readonly<Partial<Record<ManualIdTypeOption, string>>> = {
	"LTO Driver's License": "LTO",
	"Philippine Passport": "DFA",
	"Philippine National ID": "PSA",
	"Philippine SSS ID": "SSS",
	"Unified Multi-purpose ID (UMID)": "SSS / GSIS",
	"Voter's ID": "COMELEC",
	"Integrated Bar of the Philippines ID": "IBP",
	"NBI Clearance": "NBI",
	"PhilHealth ID": "PhilHealth",
	"Philippine Postal ID": "PHLPost",
	"PRC ID": "PRC",
}

/** Images only for a manual ID, same 10 MB cap as the KYC bucket. */
export const MANUAL_ID_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"] as const
export const MANUAL_ID_IMAGE_MAX_BYTES = 10 * 1024 * 1024

export const MANUAL_ID_DEFAULT_REASON = "ID type not supported by HyperVerge"

const YMD = /^\d{4}-\d{2}-\d{2}$/

function isRealYmd(value: string): boolean {
	if (!YMD.test(value)) return false
	const d = new Date(`${value}T00:00:00.000Z`)
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** Calendar date `YYYY-MM-DD` (Asia/Manila is used for "today" comparisons). */
export const ManualIdYmdSchema = z
	.string()
	.trim()
	.refine(isRealYmd, { message: "Use a valid date (YYYY-MM-DD)." })

/** Today in Asia/Manila as `YYYY-MM-DD`. */
export function manilaTodayYmd(now: Date = new Date()): string {
	return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export const ManualIdExpiryKindEnum = z.enum(["dated", "none"])

export const AdminSaveManualIdentityInputSchema = z
	.object({
		userId: z.string().trim().min(1),
		idType: ManualIdTypeOptionEnum,
		/** Required when `idType` is `other`. */
		idTypeOther: z.string().trim().max(120).optional(),
		idNumber: z.string().trim().min(1, "Enter the ID number.").max(64),
		dateOfIssue: ManualIdYmdSchema,
		placeOfIssue: z.string().trim().min(1, "Enter the place of issue.").max(160),
		expiryKind: ManualIdExpiryKindEnum,
		/** Required when `expiryKind` is `dated`; must be after today (Asia/Manila). */
		validUntil: ManualIdYmdSchema.optional(),
		dateOfBirth: ManualIdYmdSchema.optional(),
		reason: z.string().trim().min(1, "Enter a reason.").max(200),
		notes: z.string().trim().max(1000).optional(),
		/** `qlegal-kyc` / `kyc_id` image owned by the user (uploaded via the admin image endpoint). */
		frontFileObjectId: z.string().trim().min(1, "Upload the front of the ID."),
		backFileObjectId: z.string().trim().min(1).optional(),
		/** Also set `users.kyc_bypass` so daily and session liveness are skipped. */
		skipLiveness: z.boolean().default(true),
	})
	.superRefine((input, ctx) => {
		if (input.idType === MANUAL_ID_TYPE_OTHER && !input.idTypeOther?.trim()) {
			ctx.addIssue({ code: "custom", path: ["idTypeOther"], message: "Enter the ID type name." })
		}
		const today = manilaTodayYmd()
		if (input.dateOfIssue > today) {
			ctx.addIssue({
				code: "custom",
				path: ["dateOfIssue"],
				message: "Date of issue cannot be in the future.",
			})
		}
		if (input.expiryKind === "dated") {
			if (!input.validUntil) {
				ctx.addIssue({ code: "custom", path: ["validUntil"], message: "Enter the expiry date." })
			} else if (input.validUntil <= today) {
				ctx.addIssue({
					code: "custom",
					path: ["validUntil"],
					message: "This ID has expired. Expiry must be after today.",
				})
			} else if (input.validUntil <= input.dateOfIssue) {
				ctx.addIssue({
					code: "custom",
					path: ["validUntil"],
					message: "Expiry must be after the date of issue.",
				})
			}
		}
		if (input.dateOfBirth && input.dateOfBirth >= today) {
			ctx.addIssue({
				code: "custom",
				path: ["dateOfBirth"],
				message: "Date of birth must be in the past.",
			})
		}
		if (input.backFileObjectId && input.backFileObjectId === input.frontFileObjectId) {
			ctx.addIssue({
				code: "custom",
				path: ["backFileObjectId"],
				message: "Front and back must be different images.",
			})
		}
	})
export type AdminSaveManualIdentityInput = z.infer<typeof AdminSaveManualIdentityInputSchema>

export const AdminManualIdentityInputSchema = z.object({
	userId: z.string().trim().min(1),
})

export const AdminManualIdentityImageSchema = z.object({
	fileObjectId: z.string(),
	/** Short-lived signed GET URL. */
	url: z.string(),
	mime: z.string(),
	sizeBytes: z.number().int().nonnegative(),
})

export const AdminManualIdentityRecordSchema = z.object({
	txnId: z.string(),
	/** Printed label (the list label, or the free-text name for `other`). */
	idTypeLabel: z.string(),
	idType: ManualIdTypeOptionEnum,
	idTypeOther: z.string().nullable(),
	idNumber: z.string(),
	dateOfIssue: z.string(),
	placeOfIssue: z.string(),
	expiryKind: ManualIdExpiryKindEnum,
	validUntil: z.string().nullable(),
	dateOfBirth: z.string().nullable(),
	reason: z.string(),
	notes: z.string().nullable(),
	verifiedAt: z.string(),
	verifiedByName: z.string().nullable(),
	front: AdminManualIdentityImageSchema.nullable(),
	back: AdminManualIdentityImageSchema.nullable(),
})
export type AdminManualIdentityRecord = z.infer<typeof AdminManualIdentityRecordSchema>

export const AdminManualIdentitySummarySchema = z.object({
	userId: z.string(),
	userName: z.string(),
	userEmail: z.string(),
	identityStatus: IdentityStatusEnum,
	kycBypass: z.boolean(),
	/** Latest HyperVerge (non-manual, non-liveness) attempt, if any. */
	latestHyperverge: z
		.object({
			status: z.enum(["started", "success", "fail", "needs_review"]),
			at: z.string(),
		})
		.nullable(),
	/** The manual ID currently on the profile, if the latest ID record is manual. */
	manual: AdminManualIdentityRecordSchema.nullable(),
})
export type AdminManualIdentitySummary = z.infer<typeof AdminManualIdentitySummarySchema>

export const AdminManualIdentityImageUploadResultSchema = z.object({
	fileObjectId: z.string(),
})
export type AdminManualIdentityImageUploadResult = z.infer<
	typeof AdminManualIdentityImageUploadResultSchema
>
