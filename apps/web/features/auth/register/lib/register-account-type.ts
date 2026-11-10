import { isNotarioPh } from "@/core/brand/brand"

export const REGISTER_ACCOUNT_TYPES = ["basic", "enterprise"] as const

export type RegisterAccountType = (typeof REGISTER_ACCOUNT_TYPES)[number]

export const ENTERPRISE_FIRM_INTEREST_MARKER = "[Enterprise account signup]"
export const ENTERPRISE_TRIAL_APPLICATION_MARKER = "[Enterprise trial application]"

/** Canonical sign-in route (legacy `?intent=signin` bookmarks still work). */
export const AUTH_SIGN_IN_HREF = "/login" as const

export type RegisterAccountFeature = {
	label: string
	detail: string
}

export const REGISTER_ACCOUNT_TYPE_COPY = {
	basic: {
		id: "basic" as const,
		title: "Basic Individual Account",
		headerTitle: "BASIC INDIVIDUAL ACCOUNT",
		tagline: "Free & Accessible",
		badge: null as string | null,
		summary:
			"Designed for individual signers and authorized Supreme Court-commissioned ENPs to instantly get started with electronic notarization.",
		bestFor: "Individual Signers, and Solo ENPs with minimal notarization transactions",
		features: [
			{
				label: "No subscription",
				detail: isNotarioPh
					? "Free registration. There are no subscription plans. Platform fees are billed on prepaid or postpaid Qredit plans."
					: "Free registration. There are no subscription plans. Platform fees are paid per transaction in Qredits.",
			},
			{
				label: "Accelerated Onboarding",
				detail: "Fast identity verification (eKYC) for quick setup.",
			},
			{
				label: "Professional Independence",
				detail: "Ensures full statutory compliance & autonomy for ENPs.",
			},
			{
				label: "Free Document Templates",
				detail: "Upload and save up to two (2) free templates.",
			},
			{
				label: "File Size Limit",
				detail: "25 MB upload limit per request (50 MB available).",
			},
			{
				label: isNotarioPh ? "Prepaid or postpaid" : "Pay per notarization",
				detail: isNotarioPh
					? "Platform fees are paid in Qredits on a prepaid or postpaid plan. 1 Qredit is PHP 50, exclusive of VAT."
					: "IEN and REN sessions are paid per transaction in Qredits.",
			},
			{
				label: "Scheduling Policy",
				detail: "Cancellation, rescheduling, and no-show fees apply.",
			},
		] satisfies RegisterAccountFeature[],
		cta: "Continue with Basic",
		/** Kept for short callouts elsewhere (e.g. basic signup subtitle). */
		audience:
			"Designed for individual signers and authorized Supreme Court-commissioned ENPs to instantly get started with electronic notarization.",
		description: isNotarioPh
			? "Free registration with no subscription. Platform fees are billed on prepaid or postpaid Qredit plans. Fast eKYC onboarding, IEN/REN access, up to 2 free document templates, and 25 MB uploads per request."
			: "Free registration with no subscription. Platform fees are paid per transaction in Qredits. Fast eKYC onboarding, IEN/REN access, up to 2 free document templates, and 25 MB uploads per request.",
	},
	enterprise: {
		id: "enterprise" as const,
		title: "Enterprise Account",
		headerTitle: "ENTERPRISE ACCOUNT",
		tagline: "Scalable & Integrated",
		badge: "5000 Qredits minimum",
		summary:
			"Tailored for organizations requiring custom branding, workflow integration, and volume discounts.",
		bestFor: "Corporations, Financial Institutions & Legal Teams",
		features: [
			{
				label: "Centralized Dashboard",
				detail: "Role-based access control (RBAC) for assigned users.",
			},
			{
				label: "Multi-Channel Access",
				detail: "Share access to signers via QR codes, email links, and notifications.",
			},
			{
				label: "Reports & Analytics",
				detail: "Secretary or admin can generate reports and view operational analytics.",
			},
			{
				label: "Unlimited Users",
				detail: "No limit on the number of users within the account.",
			},
			{
				label: "Partner Network",
				detail: "Enables white-label branding & channel management.",
			},
			{
				label: "Embedded Tech",
				detail: "Seamless API/SDK integration for automated workflows.",
			},
			{
				label: "Custom Templates",
				detail: "Customize up to ten (10) templates for streamlined workflows.",
			},
			{
				label: "Special Contracted Rates",
				detail: "₱250 – ₱500 for basic notarial acts, discounted for commercial contracts.",
			},
			{
				label: "In-House ENP Access",
				detail: "Free onboarding & managing of internal ENPs for corporate eNotarization.",
			},
			{
				label: "No Expiration & Transferable Qredits",
				detail: "Qredits never expire and are fully transferable.",
			},
			{
				label: "Volume Discounts & Fee Waivers",
				detail: "Bulk Qredits pricing; cancellation & rescheduling fees fully waived.",
			},
		] satisfies RegisterAccountFeature[],
		cta: "Contact sales to set up your firm",
		audience:
			"Tailored for organizations requiring custom branding, workflow integration, and volume discounts.",
		description:
			"Firm setup is sales-led (not self-signup). Centralized dashboard with RBAC, multi-channel access, analytics, partner/white-label options, API/SDK, up to 10 custom templates, and waived cancel/reschedule fees.",
	},
} as const

export function parseRegisterAccountType(
	raw: string | null | undefined
): RegisterAccountType | null {
	if (raw === "basic" || raw === "enterprise") return raw
	return null
}

export function buildEnterpriseFirmInterestDetails(input: {
	address: string
	approxEnps?: string
	notes?: string
}): string {
	const lines = [ENTERPRISE_FIRM_INTEREST_MARKER, `Firm address: ${input.address.trim()}`]
	const approxEnps = input.approxEnps?.trim()
	if (approxEnps) lines.push(`Approx. ENPs / notaries: ${approxEnps}`)
	const notes = input.notes?.trim()
	if (notes) lines.push(`Notes: ${notes}`)
	return lines.join("\n")
}

export function isEnterpriseFirmInterestLead(input: {
	helpTopic: string
	helpDetails?: string | null
}): boolean {
	if (input.helpTopic === "enterprise") return true
	const details = input.helpDetails ?? ""
	return (
		details.includes(ENTERPRISE_FIRM_INTEREST_MARKER) ||
		details.includes(ENTERPRISE_TRIAL_APPLICATION_MARKER)
	)
}
