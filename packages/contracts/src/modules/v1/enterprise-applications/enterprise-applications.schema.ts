import { z } from "zod"

import { PhilippinePhoneSchema } from "../shared/schemas.js"

export const EnterpriseTaxRegistrationTypeSchema = z.enum(["vat", "non_vat"])

export const EnterpriseDeploymentMethodSchema = z.enum([
	"web_platform_only",
	"api_sandbox_integration",
	"corporate_website",
])

export const EnterpriseInHouseLegalTeamStatusSchema = z.enum([
	"yes_in_house_enps",
	"no_ondemand_network",
	"hybrid_fallback_ondemand",
])

export const EnterpriseTrainingScheduleOptionSchema = z.enum(["standard", "custom"])

export const EnterpriseApplicationDocumentTypeSchema = z.enum([
	"sec_dti_certificate",
	"articles_of_incorporation",
	"mayors_business_permit",
	"bir_2303",
	"secretary_certificate",
	"signatory_government_id",
])

export const ENTERPRISE_PUBLIC_EMAIL_DOMAINS = [
	"gmail.com",
	"googlemail.com",
	"yahoo.com",
	"yahoo.com.ph",
	"ymail.com",
	"hotmail.com",
	"outlook.com",
	"live.com",
	"msn.com",
	"aol.com",
	"icloud.com",
	"me.com",
	"mac.com",
	"proton.me",
	"protonmail.com",
	"mail.com",
	"zoho.com",
	"gmx.com",
	"gmx.net",
] as const

const PUBLIC_EMAIL_DOMAIN_SET = new Set<string>(ENTERPRISE_PUBLIC_EMAIL_DOMAINS)

/** Normalize `@Company.COM`, `company.com`, or `mailto:x@company.com` to `company.com`. */
export function normalizeEnterpriseEmailDomain(raw: string): string {
	let value = raw.trim().toLowerCase()
	if (!value) return ""
	value = value.replace(/^mailto:/, "")
	if (value.includes("@")) {
		value = value.slice(value.lastIndexOf("@") + 1)
	}
	return value.replace(/^\.+/, "").replace(/\.+$/, "")
}

export function parseEnterpriseEmailDomains(raw: string): string[] {
	return raw
		.split(/[,;\s]+/)
		.map(normalizeEnterpriseEmailDomain)
		.filter(Boolean)
}

export function findRestrictedEnterpriseEmailDomains(raw: string): string[] {
	const seen = new Set<string>()
	const restricted: string[] = []
	for (const domain of parseEnterpriseEmailDomains(raw)) {
		if (!PUBLIC_EMAIL_DOMAIN_SET.has(domain) || seen.has(domain)) continue
		seen.add(domain)
		restricted.push(domain)
	}
	return restricted
}

export function isPublicEnterpriseEmailDomain(raw: string): boolean {
	const domain = normalizeEnterpriseEmailDomain(raw)
	return Boolean(domain) && PUBLIC_EMAIL_DOMAIN_SET.has(domain)
}

/**
 * Corporate email domain after normalization (e.g. `yourcompany.com`).
 * Requires a real hostname shape with a alphabetic TLD — rejects free text like `asdf`.
 */
export const ENTERPRISE_EMAIL_DOMAIN_REGEX =
	/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

export function isValidEnterpriseEmailDomain(raw: string): boolean {
	const domain = normalizeEnterpriseEmailDomain(raw)
	return Boolean(domain) && ENTERPRISE_EMAIL_DOMAIN_REGEX.test(domain)
}

export function findInvalidEnterpriseEmailDomains(raw: string): string[] {
	const seen = new Set<string>()
	const invalid: string[] = []
	for (const domain of parseEnterpriseEmailDomains(raw)) {
		if (ENTERPRISE_EMAIL_DOMAIN_REGEX.test(domain) || seen.has(domain)) continue
		seen.add(domain)
		invalid.push(domain)
	}
	return invalid
}

export const ENTERPRISE_APPLICATION_DOCUMENT_TYPES =
	EnterpriseApplicationDocumentTypeSchema.options

export const ENTERPRISE_APPLICATION_DOCUMENT_LABELS: Record<
	z.infer<typeof EnterpriseApplicationDocumentTypeSchema>,
	string
> = {
	sec_dti_certificate: "SEC / DTI Certificate of Registration",
	articles_of_incorporation: "Latest Articles of Incorporation (AOI) and By-Laws",
	mayors_business_permit: "Current Year Mayor’s / Business Permit",
	bir_2303: "BIR Certificate of Registration (Form 2303)",
	secretary_certificate:
		"Original, Notarized Secretary’s Certificate (authorizing the named representative)",
	signatory_government_id: "Scanned Front/Back Government Photo ID of Authorized Signatory",
}

const dateLikeSchema = z
	.union([z.date(), z.string()])
	.transform(val => (typeof val === "string" ? new Date(val) : val))

export const EnterpriseApplicationCompanyStepSchema = z.object({
	registeredCorporateName: z
		.string()
		.min(1, "Registered corporate name is required")
		.max(255),
	tradeDbaName: z.string().max(255).optional().default(""),
	secDtiRegistrationNumber: z
		.string()
		.min(1, "SEC/DTI registration number is required")
		.max(100),
	tin: z
		.string()
		.min(1, "TIN is required")
		.max(32)
		.refine(value => value.replace(/[\s-]/g, "").length >= 9, {
			message: "Enter a valid TIN (9-digit TIN + branch code)",
		}),
	taxRegistrationType: EnterpriseTaxRegistrationTypeSchema,
	registeredHeadOfficeAddress: z
		.string()
		.min(1, "Registered head office address is required")
		.max(1000),
	primaryCorporateWebsite: z
		.string()
		.max(500)
		.optional()
		.default("")
		.refine(
			value => {
				const trimmed = value.trim()
				if (!trimmed) return true
				try {
					const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`)
					return Boolean(url.hostname)
				} catch {
					return false
				}
			},
			{ message: "Enter a valid website URL" }
		),
	whitelistedEmailDomains: z
		.string()
		.min(1, "At least one email domain is required")
		.max(500)
		.superRefine((value, ctx) => {
			const domains = parseEnterpriseEmailDomains(value)
			if (domains.length === 0) {
				ctx.addIssue({
					code: "custom",
					message: "At least one email domain is required",
				})
				return
			}
			const invalid = findInvalidEnterpriseEmailDomains(value)
			if (invalid.length > 0) {
				ctx.addIssue({
					code: "custom",
					message: `Enter a valid domain (e.g. yourcompany.com), not "${invalid[0]}"`,
				})
				return
			}
			const restricted = findRestrictedEnterpriseEmailDomains(value)
			if (restricted.length > 0) {
				ctx.addIssue({
					code: "custom",
					message: `Public domains like @${restricted[0]} are restricted for Enterprise administrative layers`,
				})
			}
		}),
})

export const EnterpriseApplicationRepresentativesStepSchema = z.object({
	signatoryFullName: z.string().min(1, "Signatory full name is required").max(255),
	signatoryCorporateTitle: z.string().min(1, "Signatory title is required").max(255),
	signatoryEmail: z.email("Enter a valid signatory email"),
	signatoryPhone: PhilippinePhoneSchema,
	signatoryIdTypeAndNumber: z
		.string()
		.min(1, "Presented ID type and number is required")
		.max(255),
	adminFullName: z.string().min(1, "Administrator full name is required").max(255),
	adminCorporateTitle: z.string().min(1, "Administrator title is required").max(255),
	adminEmail: z.email("Enter a valid administrator email"),
	adminPhone: PhilippinePhoneSchema,
})

export const EnterpriseApplicationScopeStepSchema = z.object({
	primaryObjective: z.string().min(1, "Primary objective is required").max(2000),
	estimatedMonthlyVolume: z
		.string()
		.min(1, "Estimated monthly transaction volume is required")
		.max(255),
	deploymentMethods: z
		.array(EnterpriseDeploymentMethodSchema)
		.min(1, "Select at least one deployment method"),
	inHouseLegalTeamStatus: EnterpriseInHouseLegalTeamStatusSchema,
})

export const EnterpriseApplicationTrainingStepSchema = z
	.object({
		trainingScheduleOption: EnterpriseTrainingScheduleOptionSchema,
		standardSlotTuesday: z.boolean().default(false),
		standardSlotThursday: z.boolean().default(false),
		standardSlotSaturday: z.boolean().default(false),
		customSchedule1: z.string().max(255).optional().default(""),
		customSchedule2: z.string().max(255).optional().default(""),
		customSchedule3: z.string().max(255).optional().default(""),
		approximateAttendees: z
			.string()
			.min(1, "Approximate number of attendees is required")
			.max(100),
	})
	.superRefine((data, ctx) => {
		if (data.trainingScheduleOption === "standard") {
			if (
				!data.standardSlotTuesday &&
				!data.standardSlotThursday &&
				!data.standardSlotSaturday
			) {
				ctx.addIssue({
					code: "custom",
					message: "Select at least one standard weekly slot",
					path: ["standardSlotTuesday"],
				})
			}
			return
		}
		if (!data.customSchedule1?.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Preferred date & time 1 is required",
				path: ["customSchedule1"],
			})
		}
		if (!data.customSchedule2?.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Preferred date & time 2 is required",
				path: ["customSchedule2"],
			})
		}
		if (!data.customSchedule3?.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Preferred date & time 3 is required",
				path: ["customSchedule3"],
			})
		}
	})

export const EnterpriseApplicationComplianceStepSchema = z.object({
	signatureDataUrl: z
		.string()
		.min(32, "Signature is required")
		.max(500_000, "Signature image is too large")
		.refine(value => value.startsWith("data:image/"), "Signature must be an image"),
	signatoryPrintedName: z.string().min(1, "Printed name is required").max(255),
	designatedCorporateTitle: z.string().min(1, "Corporate title is required").max(255),
	signedAtDate: z.string().min(1, "Date is required").max(32),
	acceptedTerms: z.boolean().refine(value => value === true, {
		message: "Please agree to the Terms of Use and Privacy Policy",
	}),
	documentStagingIds: z.object({
		sec_dti_certificate: z.string().min(1, "SEC/DTI certificate is required"),
		articles_of_incorporation: z.string().min(1, "Articles of Incorporation are required"),
		mayors_business_permit: z.string().min(1, "Mayor’s / Business Permit is required"),
		bir_2303: z.string().min(1, "BIR Form 2303 is required"),
		secretary_certificate: z.string().min(1, "Secretary’s Certificate is required"),
		signatory_government_id: z.string().min(1, "Signatory government ID is required"),
	}),
})

export const CreateEnterpriseApplicationSchema = EnterpriseApplicationCompanyStepSchema.merge(
	EnterpriseApplicationRepresentativesStepSchema
)
	.merge(EnterpriseApplicationScopeStepSchema)
	.merge(EnterpriseApplicationTrainingStepSchema)
	.merge(
		EnterpriseApplicationComplianceStepSchema.omit({ acceptedTerms: true }).extend({
			acceptedTerms: z.literal(true),
		})
	)

export const EnterpriseApplicationDocumentMetaSchema = z.object({
	id: z.string().min(1),
	documentType: EnterpriseApplicationDocumentTypeSchema,
	fileName: z.string().min(1),
	mimeType: z.string().min(1),
	sizeBytes: z.number().int().nonnegative(),
	createdAt: dateLikeSchema,
})

export const EnterpriseApplicationSchema = z.object({
	id: z.string().min(1),
	salesLeadId: z.number().int().positive().nullable(),
	status: z.enum(["new", "contacted", "qualified", "closed"]),
	registeredCorporateName: z.string(),
	tradeDbaName: z.string().nullable(),
	secDtiRegistrationNumber: z.string(),
	tin: z.string(),
	taxRegistrationType: EnterpriseTaxRegistrationTypeSchema,
	registeredHeadOfficeAddress: z.string(),
	primaryCorporateWebsite: z.string(),
	whitelistedEmailDomains: z.string(),
	signatoryFullName: z.string(),
	signatoryCorporateTitle: z.string(),
	signatoryEmail: z.string(),
	signatoryPhone: z.string(),
	signatoryIdTypeAndNumber: z.string(),
	adminFullName: z.string(),
	adminCorporateTitle: z.string(),
	adminEmail: z.string(),
	adminPhone: z.string(),
	primaryObjective: z.string(),
	estimatedMonthlyVolume: z.string(),
	deploymentMethods: z.array(EnterpriseDeploymentMethodSchema),
	inHouseLegalTeamStatus: EnterpriseInHouseLegalTeamStatusSchema,
	trainingScheduleOption: EnterpriseTrainingScheduleOptionSchema,
	standardSlotTuesday: z.boolean(),
	standardSlotThursday: z.boolean(),
	standardSlotSaturday: z.boolean(),
	customSchedule1: z.string().nullable(),
	customSchedule2: z.string().nullable(),
	customSchedule3: z.string().nullable(),
	approximateAttendees: z.string(),
	signatureDataUrl: z.string().min(1),
	signatoryPrintedName: z.string(),
	designatedCorporateTitle: z.string(),
	signedAtDate: z.string(),
	acceptedTermsAt: dateLikeSchema,
	createdAt: dateLikeSchema,
	updatedAt: dateLikeSchema,
	documents: z.array(EnterpriseApplicationDocumentMetaSchema).default([]),
})

export const SubmitEnterpriseApplicationResultSchema = z.object({
	id: z.string().min(1),
	salesLeadId: z.number().int().positive().nullable(),
})

export const EnterpriseApplicationDocumentUploadResultSchema = z.object({
	stagingId: z.string().min(1),
	documentType: EnterpriseApplicationDocumentTypeSchema,
	fileName: z.string().min(1),
	mimeType: z.string().min(1),
	sizeBytes: z.number().int().nonnegative(),
})

export type EnterpriseTaxRegistrationType = z.infer<typeof EnterpriseTaxRegistrationTypeSchema>
export type EnterpriseDeploymentMethod = z.infer<typeof EnterpriseDeploymentMethodSchema>
export type EnterpriseInHouseLegalTeamStatus = z.infer<
	typeof EnterpriseInHouseLegalTeamStatusSchema
>
export type EnterpriseTrainingScheduleOption = z.infer<
	typeof EnterpriseTrainingScheduleOptionSchema
>
export type EnterpriseApplicationDocumentType = z.infer<
	typeof EnterpriseApplicationDocumentTypeSchema
>
export type CreateEnterpriseApplicationInput = z.infer<typeof CreateEnterpriseApplicationSchema>
export type EnterpriseApplication = z.infer<typeof EnterpriseApplicationSchema>
export type SubmitEnterpriseApplicationResult = z.infer<
	typeof SubmitEnterpriseApplicationResultSchema
>
export type EnterpriseApplicationDocumentUploadResult = z.infer<
	typeof EnterpriseApplicationDocumentUploadResultSchema
>
