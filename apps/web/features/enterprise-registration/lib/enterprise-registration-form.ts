import { z } from "zod"

export const REGISTRATION_TYPES = [
	"Corporation",
	"Partnership",
	"Sole proprietorship",
	"Government agency",
	"Educational institution",
	"Other organization",
] as const

export const MONTHLY_VOLUMES = [
	"1–50 documents",
	"51–200 documents",
	"201–1,000 documents",
	"More than 1,000 documents",
	"Not sure yet",
] as const
export const INDUSTRIES = [
	"Banking and financial services",
	"Real estate and property",
	"Legal and professional services",
	"Government and public sector",
	"Education",
	"Healthcare",
	"Technology and telecommunications",
	"Retail and consumer services",
	"Manufacturing and logistics",
	"Other",
] as const
export const USE_CASES = [
	"Contracts and agreements",
	"Affidavits and declarations",
	"HR and employee documents",
	"Corporate and business documents",
	"Property and financial transactions",
	"Other notarization needs",
] as const
export const INTEGRATION_NEEDS = [
	"Web platform for our team",
	"API integration",
	"Connect existing systems",
	"Not sure yet",
] as const
export const BILLING_PREFERENCES = [
	"Pay per transaction",
	"Volume-based arrangement",
	"Discuss with our team",
] as const
export const NOTARIZATION_MODES = [
	"Remote electronic notarization (REN)",
	"In-person electronic notarization (IEN)",
	"Both REN and IEN",
] as const

const requiredText = (label: string, max = 255) =>
	z.string().trim().min(1, `${label} is required.`).max(max, `${label} is too long.`)

export const BusinessInformationSchema = z.object({
	businessName: requiredText("Registered business / organization name"),
	registrationType: z.enum(REGISTRATION_TYPES, { error: "Select a registration type." }),
	industry: z.enum(INDUSTRIES, { error: "Select your industry." }),
	businessAddress: requiredText("Business address", 1000),
	countryOfRegistration: requiredText("Country of registration"),
	businessTin: z.string().trim().max(100),
	companyWebsite: z
		.string()
		.trim()
		.refine(value => {
			if (!value) return true
			try {
				const url = new URL(value)
				return url.protocol === "https:" || url.protocol === "http:"
			} catch {
				return false
			}
		}, "Enter a complete website address starting with https:// or http://."),
	firstName: requiredText("First name"),
	lastName: requiredText("Last name"),
	jobTitle: requiredText("Job title / designation"),
	businessEmail: z.string().trim().pipe(z.email("Enter a valid business email address.")),
	contactNumber: z
		.string()
		.trim()
		.refine(
			value =>
				/^[+\d\s().-]+$/.test(value) &&
				value.replace(/\D/g, "").length >= 7 &&
				value.replace(/\D/g, "").length <= 15,
			"Enter a valid contact number, including your country code."
		),
})

export const RequirementsConsentSchema = z.object({
	estimatedMonthlyVolume: z.enum(MONTHLY_VOLUMES, { error: "Select an estimated monthly volume." }),
	useCases: z.array(z.enum(USE_CASES)).min(1, "Select at least one notarization use case."),
	preferredMode: z.union([z.enum(NOTARIZATION_MODES), z.literal("")]),
	integrationNeeds: z
		.array(z.enum(INTEGRATION_NEEDS))
		.min(1, "Select an integration preference, or choose Not sure yet."),
	billingPreference: z.enum(BILLING_PREFERENCES, { error: "Select a billing preference." }),
	requirementsNotes: z.string().trim().max(2000, "Keep your notes within 2,000 characters."),
	privacyConsent: z
		.boolean()
		.refine(Boolean, "Please agree to the Privacy Policy and Terms of Use."),
	authorizedRepresentative: z
		.boolean()
		.refine(Boolean, "Please confirm that you are authorized to represent your organization."),
	reviewAcknowledgment: z
		.boolean()
		.refine(Boolean, "Please acknowledge that review is separate from approval and activation."),
})

export type EnterpriseRegistrationValues = {
	businessName: string
	registrationType: string
	industry: string
	businessAddress: string
	countryOfRegistration: string
	businessTin: string
	companyWebsite: string
	firstName: string
	lastName: string
	jobTitle: string
	businessEmail: string
	contactNumber: string
	estimatedMonthlyVolume: string
	useCases: string[]
	preferredMode: string
	integrationNeeds: string[]
	billingPreference: string
	requirementsNotes: string
	privacyConsent: boolean
	authorizedRepresentative: boolean
	reviewAcknowledgment: boolean
}

export const INITIAL_REGISTRATION_VALUES: EnterpriseRegistrationValues = {
	businessName: "",
	registrationType: "",
	industry: "",
	businessAddress: "",
	countryOfRegistration: "Philippines",
	businessTin: "",
	companyWebsite: "",
	firstName: "",
	lastName: "",
	jobTitle: "",
	businessEmail: "",
	contactNumber: "",
	estimatedMonthlyVolume: "",
	useCases: [],
	preferredMode: "",
	integrationNeeds: [],
	billingPreference: "",
	requirementsNotes: "",
	privacyConsent: false,
	authorizedRepresentative: false,
	reviewAcknowledgment: false,
}
