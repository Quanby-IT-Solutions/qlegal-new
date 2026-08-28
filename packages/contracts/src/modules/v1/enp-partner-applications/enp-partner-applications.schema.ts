import { z } from "zod"

export const EnpPartnerApplicationYesNoSchema = z.enum(["yes", "no"])
export const EnpPartnerApplicationEnpStatusSchema = z.enum(["yes", "no", "pending"])
export const EnpPartnerApplicationStatusSchema = z.enum([
	"new",
	"under_review",
	"approved",
	"rejected",
])

const dateLikeSchema = z
	.union([z.date(), z.string()])
	.transform(val => (typeof val === "string" ? new Date(val) : val))

export const EnpPartnerApplicationObjectSchema = z.object({
	fullName: z.string().min(1, "Full name is required").max(255),
	commissionName: z.string().min(1, "Commission name is required").max(255),
	dateOfBirth: z.string().min(1, "Date of birth is required"),
	mobileNumber: z.string().min(1, "Mobile number is required").max(50),
	email: z.email("Please enter a valid email"),
	residentialAddress: z.string().min(1, "Residential address is required").max(500),

	rollNumber: z.string().min(1, "Roll of Attorneys No. is required").max(100),
	ibpChapter: z.string().min(1, "IBP Chapter is required").max(255),
	ibpMembershipNo: z.string().min(1, "IBP Membership No. is required").max(100),
	ptrNo: z.string().min(1, "PTR No. is required").max(100),
	mcleComplianceNo: z.string().min(1, "MCLE Compliance No. is required").max(100),
	lawOffice: z.string().min(1, "Current law office / firm is required").max(255),
	lawOfficeAddress: z.string().min(1, "Law office address is required").max(500),
	yearsInPractice: z.string().min(1, "Years in legal practice is required").max(50),

	commissionedNotary: EnpPartnerApplicationYesNoSchema,
	electronicNotaryStatus: EnpPartnerApplicationEnpStatusSchema,
	notarialCommissionNo: z.string().max(100),
	commissionDateIssued: z.string().max(50),
	commissionValidUntil: z.string().max(50),

	affiliatedWithEnf: EnpPartnerApplicationYesNoSchema,
	enfName: z.string().max(255),
	enfAccreditation: z.string().max(500),
	/** Partner group for volume attribution (quanbylegal, notario.ph, …). */
	onboardingPartnerId: z.string().min(1).optional(),
	onboardingPartnerSlug: z.string().min(1, "Partner group is required").max(64),
	hasElectronicSeal: EnpPartnerApplicationYesNoSchema,
	serviceCoverage: z.array(z.string()).min(1, "Select at least one service coverage"),
	availability: z.array(z.string()).min(1, "Select at least one availability option"),

	interests: z.array(z.string()).min(1, "Select at least one interest"),
	interestOther: z.string().max(255),
	clientCoverage: z.array(z.string()).min(1, "Select at least one client coverage"),
	clientCoverageOther: z.string().max(255),

	documents: z.array(z.string()).min(1, "Select at least one document you can provide"),
	documentsOther: z.string().max(255),

	applicantFullName: z.string().min(1, "Applicant full name is required").max(255),
	signature: z.string().min(1, "Type your full name as signature").max(255),
	declarationDate: z.string().min(1, "Date is required"),
	acceptedDeclaration: z.boolean().refine(value => value === true, {
		message: "Please confirm the declaration and consent",
	}),
})

export const CreateEnpPartnerApplicationSchema = EnpPartnerApplicationObjectSchema.superRefine(
	(data, ctx) => {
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
		if (data.affiliatedWithEnf === "yes" && !data.enfName.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please enter the ENF name",
				path: ["enfName"],
			})
		}
	}
)

export const EnpPartnerApplicationSchema = EnpPartnerApplicationObjectSchema.extend({
	id: z.number().int().positive(),
	status: EnpPartnerApplicationStatusSchema.default("new"),
	onboardingPartnerDisplayName: z.string().nullable().optional(),
	createdAt: dateLikeSchema,
	updatedAt: dateLikeSchema,
})

export type EnpPartnerApplicationYesNo = z.infer<typeof EnpPartnerApplicationYesNoSchema>
export type EnpPartnerApplicationEnpStatus = z.infer<typeof EnpPartnerApplicationEnpStatusSchema>
export type EnpPartnerApplicationStatus = z.infer<typeof EnpPartnerApplicationStatusSchema>
export type CreateEnpPartnerApplicationInput = z.infer<typeof CreateEnpPartnerApplicationSchema>
export type EnpPartnerApplication = z.infer<typeof EnpPartnerApplicationSchema>
