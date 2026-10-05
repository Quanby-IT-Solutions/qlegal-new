import { env } from "@/env"

function appHref(path: `/${string}`): string {
	return `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}${path}`
}

export interface EnpGuideExternalLink {
	label: string
	href: string
}

export interface EnpGuideBullet {
	text: string
	/** Optional phrase inside `text` that should become a clickable link. */
	linkLabel?: string
	href?: string
}

export interface EnpGuideRichPart {
	text: string
	href?: string
	/** Internal Next.js route when set (takes precedence over external `href`). */
	route?: string
	bold?: boolean
}

export interface EnpGuideStep {
	id: string
	title: string
	paragraphs: EnpGuideRichPart[][]
	bulletsTitle?: string
	bullets?: EnpGuideBullet[]
	links?: EnpGuideExternalLink[]
	note?: string
}

export interface EnpGuideJourneyStep {
	label: string
	href: string
	external?: boolean
}

export interface EnpGuideCta {
	label: string
	href: string
	variant: "default" | "outline" | "secondary"
	description: string
}

const SC_PORTAL = "https://portal.judiciary.gov.ph/"
const SC_APPLICATION_FORM = "https://sc.judiciary.gov.ph/enotarization/enp-application-form/"
const JEPS = "https://epayment.judiciary.gov.ph/"
const ENS_NAV_GUIDE =
	"https://sc.judiciary.gov.ph/wp-content/uploads/2026/08/ENS-draft-eNotarization-Navigation-Guide-v1.pdf"

/** Public Apply as ENP guide — How to Become a NotarioPH by QLegal ENP Partner. */
export const ENP_COMMISSION_GUIDE = {
	badge: "Apply as an ENP",
	title: "How to Become a NotarioPH by QLegal ENP Partner",
	subtitle:
		"A simple, guided process from NotarioPH by QLegal registration to Supreme Court ENP commissioning and account activation.",
	steps: [
		{
			id: "register",
			title: "Step 1 — Register as an Applicant-ENP",
			paragraphs: [
				[
					{
						text: "Create your NotarioPH by QLegal account and complete the ENP Application Form with your personal, professional, and notarial information.",
					},
				],
			],
			links: [{ label: "Create NotarioPH by QLegal account", href: appHref("/register") }],
		},
		{
			id: "verify",
			title: "Step 2 — Complete NotarioPH by QLegal Verification",
			paragraphs: [
				[
					{
						text: "Submit the required information and supporting documents for identity, professional, and eligibility verification.",
					},
				],
			],
		},
		{
			id: "certify",
			title: "Step 3 — Complete the NotarioPH by QLegal ENP Certification Course",
			paragraphs: [
				[
					{
						text: "Complete the NotarioPH by QLegal course covering electronic notarization, NotarioPH by QLegal workflows, security, data privacy, compliance, and ENP responsibilities. Upon passing, you will receive your ",
					},
					{ text: "NotarioPH by QLegal ENP Certificate", bold: true },
					{ text: "." },
				],
			],
		},
		{
			id: "apply-sc",
			title: "Step 4 — Apply for Your Supreme Court ENP Commission",
			paragraphs: [
				[
					{ text: "Prepare and submit your application through the " },
					{
						text: "Supreme Court Electronic Notarization Portal",
						href: SC_PORTAL,
					},
					{ text: "." },
				],
			],
			bulletsTitle: "Key documents to prepare:",
			bullets: [
				{
					text: "ENP Application Form",
					linkLabel: "ENP Application Form",
					href: SC_APPLICATION_FORM,
				},
				{
					text: "₱3,000 application fee — proof of payment through the Judiciary ePayment System (JePS)",
					linkLabel: "Judiciary ePayment System (JePS)",
					href: JEPS,
				},
				{ text: "IBP Certificate of No Pending Case" },
				{ text: "MCLE Certificate" },
				{ text: "Current Professional Tax Receipt (PTR)" },
				{ text: "Electronic Notarization Facility (ENF) Provider Certification" },
			],
			links: [
				{ label: "Supreme Court Electronic Notarization Portal", href: SC_PORTAL },
				{ label: "ENP Application Form", href: SC_APPLICATION_FORM },
				{ label: "Judiciary ePayment System (JePS)", href: JEPS },
				{ label: "ENS eNotarization Navigation Guide (PDF)", href: ENS_NAV_GUIDE },
			],
		},
		{
			id: "hearing",
			title: "After you submit — Assessment, Virtual Summary Hearing, and Commission",
			paragraphs: [
				[
					{ text: "After submission, the " },
					{ text: "Electronic Notary Services (ENS)", bold: true },
					{
						text: " conducts an initial assessment and verifies the completeness and correctness of your application.",
					},
				],
				[
					{ text: "Qualified applicants are then scheduled for a " },
					{ text: "Virtual Summary Hearing", bold: true },
					{ text: ", where their knowledge of the " },
					{ text: "Rules on Electronic Notarization", bold: true },
					{ text: " and proper use of an " },
					{ text: "Electronic Notarization Facility (ENF)", bold: true },
					{ text: " are assessed." },
				],
				[
					{ text: "Upon successful evaluation, the Supreme Court issues the " },
					{
						text: "Certificate Evidencing the Electronic Notarial Commission",
						bold: true,
					},
					{ text: "." },
				],
			],
			links: [{ label: "ENS eNotarization Navigation Guide (PDF)", href: ENS_NAV_GUIDE }],
		},
		{
			id: "submit-commission",
			title: "Step 5 — Submit Your Commission to NotarioPH by QLegal",
			paragraphs: [
				[
					{
						text: "Upload your Supreme Court ENP Commission Certificate to your NotarioPH by QLegal dashboard and message NotarioPH by QLegal Tech Support for verification.",
					},
				],
			],
			links: [
				{ label: "Go to dashboard", href: appHref("/login") },
				{ label: "Contact support", href: appHref("/talk-to-sales") },
			],
		},
		{
			id: "activate",
			title: "Step 6 — Activate Your NotarioPH by QLegal ENP Account",
			paragraphs: [
				[
					{ text: "Once verified, your Applicant-ENP account is upgraded to a " },
					{ text: "Certified ENP Account", bold: true },
					{
						text: ", giving you access to the applicable NotarioPH by QLegal electronic notarization tools and enabling you to serve clients through the platform.",
					},
				],
				[
					{
						text: "Once certified, you may now join the NotarioPH by QLegal ENP Partner Network.",
					},
				],
			],
		},
	] as EnpGuideStep[],
	journey: {
		title: "Your Journey to Becoming a NotarioPH by QLegal ENP",
		steps: [
			{ label: "Register", href: appHref("/register") },
			{ label: "Verify", href: "#verify" },
			{ label: "Get NotarioPH by QLegal Certified", href: "#certify" },
			{
				label: "Apply to the Supreme Court",
				href: SC_PORTAL,
				external: true,
			},
			{ label: "Virtual Hearing", href: "#hearing" },
			{ label: "Get Commissioned", href: "#submit-commission" },
			{ label: "Activate Your ENP Account", href: "#activate" },
			{
				label: "Join NotarioPH by QLegal ENP Partner Network",
				href: appHref("/enp-partner-network"),
			},
		] satisfies EnpGuideJourneyStep[],
	},
	cta: {
		title: "Ready to become a NotarioPH by QLegal ENP Partner?",
		subtitle: "Start enrollment, or contact our team if you already have your commission.",
		actions: [
			{
				label: "Start ENP Enrollment",
				href: appHref("/register"),
				variant: "default",
				description: "Create your NotarioPH by QLegal account and begin as an Applicant-ENP.",
			},
			{
				label: "Open Supreme Court Portal",
				href: SC_PORTAL,
				variant: "outline",
				description: "Apply for your Electronic Notarial Commission with the Supreme Court.",
			},
			{
				label: "Join ENP Partner Network",
				href: appHref("/enp-partner-network"),
				variant: "secondary",
				description: "Submit the NotarioPH by QLegal ENP Partner Network application form.",
			},
		] satisfies EnpGuideCta[],
	},
} as const
