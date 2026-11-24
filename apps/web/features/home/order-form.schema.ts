import { z } from "zod"

import { brand } from "@/core/brand/brand"

export const BUSINESS_TYPE_OPTIONS = [
	{ value: "law_firm", label: "Law Firm" },
	{ value: "enp_organization", label: "ENP Organization" },
	{ value: "corporation", label: "Corporation" },
	{ value: "other", label: "Other" },
] as const

export const INITIAL_TERM_OPTIONS = [
	{ value: "12_months", label: "12 months" },
	{ value: "24_months", label: "24 months" },
	{ value: "month_to_month", label: "Month-to-month" },
	{ value: "other", label: "Other" },
] as const

export const DOMAIN_MANAGEMENT_OPTIONS = [
	{ value: "quanby", label: `Yes — ${brand.shortName} to register and manage domain` },
	{ value: "partner", label: "No — Domain will be managed by partner" },
] as const

export const INTEGRATION_HOSTING_OPTIONS = [
	{ value: "on_premise", label: "System is on premise" },
	{ value: "web_based", label: "System is web based" },
] as const
export const BusinessTypeSchema = z.enum(["law_firm", "enp_organization", "corporation", "other"])

export const InitialTermSchema = z.enum(["12_months", "24_months", "month_to_month", "other"])

export const DomainManagementSchema = z.enum(["quanby", "partner"])
export const IntegrationHostingSchema = z.enum(["on_premise", "web_based"])

export const OrderFormSchema = z
	.object({
		fullLegalBusinessName: z.string().min(1, "Full legal / business name is required").max(255),
		businessType: BusinessTypeSchema,
		businessTypeOther: z.string().max(255),
		address: z.string().min(1, "Address is required").max(500),
		authorizedRepresentative: z.string().min(1, "Authorized representative is required").max(255),
		email: z.email("Please enter a valid email"),
		mobile: z.string().min(1, "Mobile number is required").max(50),

		effectiveDate: z.string().min(1, "Effective date is required"),
		initialTerm: InitialTermSchema,
		initialTermOther: z.string().max(255),

		includeWhiteLabel: z.boolean(),
		whiteLabelPreferredDomain: z.string().max(255),
		whiteLabelDomainManagement: z.union([z.literal(""), DomainManagementSchema]),
		whiteLabelServiceDescription: z.string().max(2000),

		includeApiIntegration: z.boolean(),
		apiSystemForIntegration: z.string().max(255),
		apiHostingType: z.union([z.literal(""), IntegrationHostingSchema]),
		apiPreferredDomain: z.string().max(255),
		apiDomainManagement: z.union([z.literal(""), DomainManagementSchema]),
		apiServiceDescription: z.string().max(2000),

		acceptedTerms: z.boolean().refine(value => value === true, {
			message: "Please agree to the Terms and Conditions",
		}),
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

export type OrderFormValues = z.infer<typeof OrderFormSchema>

export function formatOrderFormHelpDetails(values: OrderFormValues): string {
	const businessTypeLabel =
		BUSINESS_TYPE_OPTIONS.find(option => option.value === values.businessType)?.label ??
		values.businessType
	const initialTermLabel =
		INITIAL_TERM_OPTIONS.find(option => option.value === values.initialTerm)?.label ??
		values.initialTerm
	const domainManagementLabel = (value: string) =>
		DOMAIN_MANAGEMENT_OPTIONS.find(option => option.value === value)?.label ?? value
	const hostingLabel = (value: string) =>
		INTEGRATION_HOSTING_OPTIONS.find(option => option.value === value)?.label ?? value

	const lines: string[] = [
		`[${brand.shortName} Order Form]`,
		"",
		"Business Partner Details",
		`- Full Legal / Business Name: ${values.fullLegalBusinessName.trim()}`,
		`- Business Type: ${businessTypeLabel}${
			values.businessType === "other" ? ` (${values.businessTypeOther.trim()})` : ""
		}`,
		`- Address: ${values.address.trim()}`,
		`- Authorized Representative: ${values.authorizedRepresentative.trim()}`,
		`- Email: ${values.email.trim()}`,
		`- Mobile: ${values.mobile.trim()}`,
		"",
		"1. Target Date & Term",
		`- Effective Date: ${values.effectiveDate}`,
		`- Initial Term: ${initialTermLabel}${
			values.initialTerm === "other" ? ` (${values.initialTermOther.trim()})` : ""
		}`,
		"- Automatic renewal unless 30 days' written notice of non-renewal is given.",
		"",
		"2. Customization",
	]

	if (values.includeWhiteLabel) {
		lines.push(
			"",
			"White-Label Portal Details:",
			"New Domain",
			`- Partner's preferred domain: ${values.whiteLabelPreferredDomain.trim()}`,
			`- Domain management: ${domainManagementLabel(values.whiteLabelDomainManagement)}`,
			`- Description of service required: ${values.whiteLabelServiceDescription.trim()}`
		)
	}

	if (values.includeApiIntegration) {
		lines.push(
			"",
			"API/Integration Details:",
			`- System for integration: ${values.apiSystemForIntegration.trim()}`,
			`- Hosting: ${hostingLabel(values.apiHostingType)}`,
			"Existing Domain",
			`- Partner's preferred domain: ${values.apiPreferredDomain.trim()}`,
			`- Domain management: ${domainManagementLabel(values.apiDomainManagement)}`,
			`- Description of service required: ${values.apiServiceDescription.trim()}`
		)
	}

	return lines.join("\n")
}

export function splitRepresentativeName(fullName: string): {
	firstName: string
	lastName: string
} {
	const parts = fullName.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Partner", lastName: "Contact" }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "Contact" }
	return {
		firstName: parts[0]!,
		lastName: parts.slice(1).join(" "),
	}
}
