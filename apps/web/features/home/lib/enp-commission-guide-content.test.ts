import { env } from "@/env"
import { ENP_COMMISSION_GUIDE } from "@/features/home/lib/enp-commission-guide-content"

const appBase = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")

describe("ENP commission guide content", () => {
	it("uses the approved applicant instructions and app-origin links", () => {
		expect(ENP_COMMISSION_GUIDE.steps).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					id: "register",
					paragraphs: [
						[
							{
								text: "Create your NotarioPH by QLegal account and complete the ENP Application Form with your personal, professional, and notarial information.",
							},
						],
					],
					links: [
						{
							label: "Create NotarioPH by QLegal account",
							href: `${appBase}/register`,
						},
					],
				}),
				expect.objectContaining({
					id: "verify",
					paragraphs: [
						[
							{
								text: "Submit the required information and supporting documents for identity, professional, and eligibility verification.",
							},
						],
					],
				}),
				expect.objectContaining({
					id: "certify",
					paragraphs: [
						[
							{
								text: "Complete the NotarioPH by QLegal course covering electronic notarization, NotarioPH by QLegal workflows, security, data privacy, compliance, and ENP responsibilities. Upon passing, you will receive your ",
							},
							{ text: "NotarioPH by QLegal ENP Certificate", bold: true },
							{ text: "." },
						],
					],
				}),
				expect.objectContaining({
					id: "apply-sc",
					paragraphs: [
						[
							{ text: "Prepare and submit your application through the " },
							{
								text: "Supreme Court Electronic Notarization Portal",
								href: "https://portal.judiciary.gov.ph/",
							},
							{ text: "." },
						],
					],
					bullets: expect.arrayContaining([
						{
							text: "Electronic Notarization Facility (ENF) Provider Certification",
						},
					]),
				}),
				expect.objectContaining({
					id: "submit-commission",
					paragraphs: [
						[
							{
								text: "Upload your Supreme Court ENP Commission Certificate to your NotarioPH by QLegal dashboard and message NotarioPH by QLegal Tech Support for verification.",
							},
						],
					],
					links: [
						{ label: "Go to dashboard", href: `${appBase}/login` },
						{
							label: "Contact support",
							href: `${appBase}/talk-to-sales`,
						},
					],
				}),
				expect.objectContaining({
					id: "activate",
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
				}),
			])
		)
	})

	it("builds CTA and journey app links from NEXT_PUBLIC_APP_URL", () => {
		expect(ENP_COMMISSION_GUIDE.cta.actions.map(action => action.href)).toEqual([
			`${appBase}/register`,
			"https://portal.judiciary.gov.ph/",
			`${appBase}/enp-partner-network`,
		])
		expect(ENP_COMMISSION_GUIDE.journey.steps.map(step => step.href)).toEqual([
			`${appBase}/register`,
			"#verify",
			"#certify",
			"https://portal.judiciary.gov.ph/",
			"#hearing",
			"#submit-commission",
			"#activate",
			`${appBase}/enp-partner-network`,
		])
	})
})
