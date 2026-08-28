import {
	CreateEnpPartnerApplicationSchema,
	EnpPartnerApplicationObjectSchema,
	type CreateEnpPartnerApplicationInput,
} from "@repo/contracts"

export const YES_NO = ["yes", "no"] as const
export const ENP_STATUS = ["yes", "no", "pending"] as const

export const SERVICE_COVERAGE_OPTIONS = [
	{ value: "electronic", label: "Electronic Notarization" },
	{ value: "remote", label: "Remote Electronic Notarization" },
	{ value: "inPerson", label: "In-Person Notarization" },
	{ value: "both", label: "Both Electronic and In-Person Notarization" },
] as const

export const AVAILABILITY_OPTIONS = [
	{ value: "weekdays", label: "Weekdays" },
	{ value: "weekends", label: "Weekends" },
	{ value: "afterHours", label: "After Office Hours" },
	{ value: "always", label: "24/7 Availability (In demand ENP)" },
] as const

export const INTEREST_OPTIONS = [
	{ value: "expand", label: "Expand my notarial practice" },
	{ value: "remote", label: "Serve clients remotely" },
	{ value: "reach", label: "Increase client reach" },
	{ value: "technology", label: "Access digital notarization technology" },
	{ value: "records", label: "Streamline notarial recordkeeping" },
	{ value: "opportunities", label: "Generate additional professional opportunities" },
	{ value: "other", label: "Other" },
] as const

export const CLIENT_COVERAGE_OPTIONS = [
	{ value: "individual", label: "Individual Clients" },
	{ value: "business", label: "Businesses / Corporations" },
	{ value: "government", label: "Government Agencies" },
	{ value: "realEstate", label: "Real Estate / Property Transactions" },
	{ value: "legalDocs", label: "Legal Documents" },
	{ value: "contracts", label: "Contracts and Agreements" },
	{ value: "affidavits", label: "Affidavits and Sworn Statements" },
	{ value: "other", label: "Other" },
] as const

export const DOCUMENT_OPTIONS = [
	{ value: "govId", label: "Valid Government-Issued ID" },
	{ value: "commission", label: "Supreme Court Notarial Commission" },
	{ value: "businessPermit", label: "Business Permit" },
	{ value: "tin", label: "TIN IDs" },
	{ value: "other", label: "Other Documents" },
] as const

export const EnpPartnerNetworkSchema = CreateEnpPartnerApplicationSchema
export type EnpPartnerNetworkForm = CreateEnpPartnerApplicationInput

export const ENP_PARTNER_STEPS = [
	{
		id: "profile",
		title: "Profile",
		description: "Personal and professional information",
		fields: [
			"onboardingPartnerSlug",
			"fullName",
			"commissionName",
			"dateOfBirth",
			"mobileNumber",
			"email",
			"residentialAddress",
			"rollNumber",
			"ibpChapter",
			"ibpMembershipNo",
			"ptrNo",
			"mcleComplianceNo",
			"lawOffice",
			"lawOfficeAddress",
			"yearsInPractice",
		] as const,
	},
	{
		id: "commission",
		title: "Commission",
		description: "Notarial commission and electronic notarization",
		fields: [
			"commissionedNotary",
			"electronicNotaryStatus",
			"notarialCommissionNo",
			"commissionDateIssued",
			"commissionValidUntil",
			"affiliatedWithEnf",
			"enfName",
			"enfAccreditation",
			"hasElectronicSeal",
			"serviceCoverage",
			"availability",
		] as const,
	},
	{
		id: "preferences",
		title: "Preferences",
		description: "Partner preferences and required documents",
		fields: [
			"interests",
			"interestOther",
			"clientCoverage",
			"clientCoverageOther",
			"documents",
			"documentsOther",
		] as const,
	},
	{
		id: "declaration",
		title: "Declaration",
		description: "Declaration and consent",
		fields: ["applicantFullName", "signature", "declarationDate", "acceptedDeclaration"] as const,
	},
] as const

export type EnpPartnerStepId = (typeof ENP_PARTNER_STEPS)[number]["id"]

const stepSchemas = [
	EnpPartnerApplicationObjectSchema.pick({
		onboardingPartnerSlug: true,
		fullName: true,
		commissionName: true,
		dateOfBirth: true,
		mobileNumber: true,
		email: true,
		residentialAddress: true,
		rollNumber: true,
		ibpChapter: true,
		ibpMembershipNo: true,
		ptrNo: true,
		mcleComplianceNo: true,
		lawOffice: true,
		lawOfficeAddress: true,
		yearsInPractice: true,
	}),
	EnpPartnerApplicationObjectSchema.pick({
		commissionedNotary: true,
		electronicNotaryStatus: true,
		notarialCommissionNo: true,
		commissionDateIssued: true,
		commissionValidUntil: true,
		affiliatedWithEnf: true,
		enfName: true,
		enfAccreditation: true,
		hasElectronicSeal: true,
		serviceCoverage: true,
		availability: true,
	}).superRefine((data, ctx) => {
		if (data.affiliatedWithEnf === "yes" && !data.enfName.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please enter the ENF name",
				path: ["enfName"],
			})
		}
	}),
	EnpPartnerApplicationObjectSchema.pick({
		interests: true,
		interestOther: true,
		clientCoverage: true,
		clientCoverageOther: true,
		documents: true,
		documentsOther: true,
	}).superRefine((data, ctx) => {
		if (data.interests.includes("other") && !data.interestOther.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please specify your other interest",
				path: ["interestOther"],
			})
		}
		if (data.clientCoverage.includes("other") && !data.clientCoverageOther.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please specify other client coverage",
				path: ["clientCoverageOther"],
			})
		}
		if (data.documents.includes("other") && !data.documentsOther.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please specify other documents",
				path: ["documentsOther"],
			})
		}
	}),
	EnpPartnerApplicationObjectSchema.pick({
		applicantFullName: true,
		signature: true,
		declarationDate: true,
		acceptedDeclaration: true,
	}),
] as const

export function validateEnpPartnerStep(
	stepIndex: number,
	values: EnpPartnerNetworkForm
):
	| { success: true }
	| { success: false; fieldErrors: Partial<Record<keyof EnpPartnerNetworkForm, string>> } {
	const schema = stepSchemas[stepIndex]
	if (!schema) return { success: true }
	const result = schema.safeParse(values)
	if (result.success) return { success: true }

	const fieldErrors: Partial<Record<keyof EnpPartnerNetworkForm, string>> = {}
	for (const issue of result.error.issues) {
		const key = issue.path[0]
		if (typeof key === "string" && !(key in fieldErrors)) {
			fieldErrors[key as keyof EnpPartnerNetworkForm] = issue.message
		}
	}
	return { success: false, fieldErrors }
}
