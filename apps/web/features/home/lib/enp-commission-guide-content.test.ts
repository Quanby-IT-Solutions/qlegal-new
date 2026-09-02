import { ENP_COMMISSION_GUIDE } from "@/features/home/lib/enp-commission-guide-content"

describe("ENP commission guide content", () => {
	it("uses the approved applicant instructions and external links", () => {
		expect(ENP_COMMISSION_GUIDE.steps).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					id: "register",
					paragraphs: [[{ text: "Create your QLegal FREE account" }]],
					links: [
						{
							label: "Create QLegal account",
							href: "https://stg-qlegal.quanbyit.com/register",
						},
					],
				}),
				expect.objectContaining({
					id: "verify",
					paragraphs: [
						[
							{
								text: "Verify your identity by Liveness and KYC. Click Apply as ENP in your dashboard. Fill up and save your professional information.",
							},
						],
					],
				}),
				expect.objectContaining({
					id: "certify",
					paragraphs: [
						[
							{
								text: "Click open course on QLearn. Complete the QLegal course covering electronic notarization, QLegal workflows, security, data privacy, compliance, and ENP responsibilities. Upon passing, you will automatically receive your ",
							},
							{ text: "QLegal ENP Certificate", bold: true },
							{ text: "." },
						],
					],
				}),
				expect.objectContaining({
					id: "apply-sc",
					paragraphs: [
						[
							{ text: "Download and save your certificate. Start your application through the " },
							{
								text: "Supreme Court Electronic Notarization Portal",
								href: "https://portal.judiciary.gov.ph/",
							},
							{ text: "." },
						],
					],
					bullets: expect.arrayContaining([
						{
							text: "Electronic Notarization Facility (ENF) Provider Certification (QLegal ENP Certificate)",
						},
					]),
				}),
				expect.objectContaining({
					id: "submit-commission",
					paragraphs: [
						[
							{
								text: "Upload your Supreme Court ENP Commission Certificate to your QLegal dashboard and message QLegal Tech Support for ENP account activation.",
							},
						],
					],
					links: [
						{ label: "Go to dashboard", href: "https://stg-qlegal.quanbyit.com/login" },
						{
							label: "Contact support",
							href: "https://stg-qlegal.quanbyit.com/talk-to-sales",
						},
					],
				}),
				expect.objectContaining({
					id: "activate",
					paragraphs: [
						[
							{ text: "Once certified, your Applicant-ENP account is upgraded to a " },
							{ text: "Certified ENP Account", bold: true },
							{
								text: ", giving you access to the applicable QLegal electronic notarization tools and enabling you to serve clients through the platform.",
							},
						],
						[{ text: "Once certified, you are now part of QLegal ENP Partner Network." }],
					],
				}),
			])
		)
	})
})
