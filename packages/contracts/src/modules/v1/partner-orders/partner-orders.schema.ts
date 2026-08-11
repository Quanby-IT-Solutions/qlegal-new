import { z } from "zod"

export const PartnerOrderBusinessTypeSchema = z.enum([
	"law_firm",
	"enp_organization",
	"corporation",
	"other",
])

export const PartnerOrderInitialTermSchema = z.enum([
	"12_months",
	"24_months",
	"month_to_month",
	"other",
])

export const PartnerOrderDomainManagementSchema = z.enum(["quanby", "partner"])
export const PartnerOrderHostingSchema = z.enum(["on_premise", "web_based"])
export const PartnerOrderStatusSchema = z.enum(["new", "contacted", "qualified", "closed"])

const dateLikeSchema = z
	.union([z.date(), z.string()])
	.transform(val => (typeof val === "string" ? new Date(val) : val))

export const PartnerOrderSchema = z.object({
	id: z.number().int().positive(),
	fullLegalBusinessName: z.string().min(1).max(255),
	businessType: PartnerOrderBusinessTypeSchema,
	businessTypeOther: z.string().max(255).nullable(),
	address: z.string().min(1).max(500),
	authorizedRepresentative: z.string().min(1).max(255),
	email: z.string().email(),
	mobile: z.string().min(1).max(50),
	effectiveDate: z.string().min(1).max(32),
	initialTerm: PartnerOrderInitialTermSchema,
	initialTermOther: z.string().max(255).nullable(),
	includeWhiteLabel: z.boolean(),
	whiteLabelPreferredDomain: z.string().max(255).nullable(),
	whiteLabelDomainManagement: PartnerOrderDomainManagementSchema.nullable(),
	whiteLabelServiceDescription: z.string().max(2000).nullable(),
	includeApiIntegration: z.boolean(),
	apiSystemForIntegration: z.string().max(255).nullable(),
	apiHostingType: PartnerOrderHostingSchema.nullable(),
	apiPreferredDomain: z.string().max(255).nullable(),
	apiDomainManagement: PartnerOrderDomainManagementSchema.nullable(),
	apiServiceDescription: z.string().max(2000).nullable(),
	status: PartnerOrderStatusSchema.default("new"),
	createdAt: dateLikeSchema,
	updatedAt: dateLikeSchema,
})

export const CreatePartnerOrderSchema = z
	.object({
		fullLegalBusinessName: z.string().min(1, "Full legal / business name is required").max(255),
		businessType: PartnerOrderBusinessTypeSchema,
		businessTypeOther: z.string().max(255).optional().default(""),
		address: z.string().min(1, "Address is required").max(500),
		authorizedRepresentative: z
			.string()
			.min(1, "Authorized representative is required")
			.max(255),
		email: z.string().email("Please enter a valid email"),
		mobile: z.string().min(1, "Mobile number is required").max(50),
		effectiveDate: z.string().min(1, "Effective date is required").max(32),
		initialTerm: PartnerOrderInitialTermSchema,
		initialTermOther: z.string().max(255).optional().default(""),
		includeWhiteLabel: z.boolean(),
		whiteLabelPreferredDomain: z.string().max(255).optional().default(""),
		whiteLabelDomainManagement: PartnerOrderDomainManagementSchema.optional(),
		whiteLabelServiceDescription: z.string().max(2000).optional().default(""),
		includeApiIntegration: z.boolean(),
		apiSystemForIntegration: z.string().max(255).optional().default(""),
		apiHostingType: PartnerOrderHostingSchema.optional(),
		apiPreferredDomain: z.string().max(255).optional().default(""),
		apiDomainManagement: PartnerOrderDomainManagementSchema.optional(),
		apiServiceDescription: z.string().max(2000).optional().default(""),
	})
	.superRefine((data, ctx) => {
		if (data.businessType === "other" && !data.businessTypeOther.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please specify the business type",
				path: ["businessTypeOther"],
			})
		}

		if (data.initialTerm === "other" && !data.initialTermOther.trim()) {
			ctx.addIssue({
				code: "custom",
				message: "Please specify the initial term",
				path: ["initialTermOther"],
			})
		}

		if (!data.includeWhiteLabel && !data.includeApiIntegration) {
			ctx.addIssue({
				code: "custom",
				message: "Select at least one customization option",
				path: ["includeWhiteLabel"],
			})
		}

		if (data.includeWhiteLabel) {
			if (!data.whiteLabelPreferredDomain.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Partner preferred domain is required",
					path: ["whiteLabelPreferredDomain"],
				})
			}
			if (!data.whiteLabelDomainManagement) {
				ctx.addIssue({
					code: "custom",
					message: "Please choose who will manage the domain",
					path: ["whiteLabelDomainManagement"],
				})
			}
			if (!data.whiteLabelServiceDescription.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Description of service required is required",
					path: ["whiteLabelServiceDescription"],
				})
			}
		}

		if (data.includeApiIntegration) {
			if (!data.apiSystemForIntegration.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "System for integration is required",
					path: ["apiSystemForIntegration"],
				})
			}
			if (!data.apiHostingType) {
				ctx.addIssue({
					code: "custom",
					message: "Please select whether the system is on premise or web based",
					path: ["apiHostingType"],
				})
			}
			if (!data.apiPreferredDomain.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Partner preferred domain is required",
					path: ["apiPreferredDomain"],
				})
			}
			if (!data.apiDomainManagement) {
				ctx.addIssue({
					code: "custom",
					message: "Please choose who will manage the domain",
					path: ["apiDomainManagement"],
				})
			}
			if (!data.apiServiceDescription.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "Description of service required is required",
					path: ["apiServiceDescription"],
				})
			}
		}
	})

export type PartnerOrder = z.infer<typeof PartnerOrderSchema>
export type CreatePartnerOrderInput = z.infer<typeof CreatePartnerOrderSchema>
export type PartnerOrderStatus = z.infer<typeof PartnerOrderStatusSchema>
