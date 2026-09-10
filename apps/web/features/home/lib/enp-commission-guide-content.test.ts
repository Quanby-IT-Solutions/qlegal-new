import { ENP_COMMISSION_GUIDE } from "@/features/home/lib/enp-commission-guide-content"

describe("ENP commission guide content", () => {
	it("uses NotarioPH applicant instructions and portal links", () => {
		expect(ENP_COMMISSION_GUIDE.steps).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					id: "register",
					paragraphs: [
						[
							{
								text: "Create your NotarioPH account and complete the ENP Application Form with your personal, professional, and notarial information.",
							},
						],
					],
					links: [{ label: "Create NotarioPH account", href: "/register" }],
				}),
				expect.objectContaining({
					id: "certify",
					paragraphs: [
						[
							{
								text: "Complete the NotarioPH course covering electronic notarization, NotarioPH workflows, security, data privacy, compliance, and ENP responsibilities. Upon passing, you will receive your ",
							},
							{ text: "NotarioPH ENP Certificate", bold: true },
							{ text: "." },
						],
					],
				}),
				expect.objectContaining({
					id: "submit-commission",
					paragraphs: [
						[
							{
								text: "Upload your Supreme Court ENP Commission Certificate to your NotarioPH dashboard and message NotarioPH Tech Support for verification.",
							},
						],
					],
					links: [
						{ label: "Go to dashboard", href: "/login" },
						{ label: "Contact support", href: "/talk-to-sales" },
					],
				}),
				expect.objectContaining({
					id: "activate",
					paragraphs: [
						[
							{ text: "Once verified, your Applicant-ENP account is upgraded to a " },
							{ text: "Certified ENP Account", bold: true },
							{
								text: ", giving you access to the applicable NotarioPH electronic notarization tools and enabling you to serve clients through the platform.",
							},
						],
						[
							{
								text: "Once certified, you may now join the NotarioPH ENP Partner Network.",
							},
						],
					],
				}),
			])
		)
	})
})
