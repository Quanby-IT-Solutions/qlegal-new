import { faqCategories, faqs } from "@/features/home/lib/faq-content"

describe("documents FAQ content", () => {
	it("lists the supported document types and their e-notarization guidance", () => {
		expect(faqCategories).toContain("Documents")

		const faq = faqs.find(entry => entry.question === "Can My Document Be E-Notarized?")
		expect(faq).toEqual({
			category: "Documents",
			question: "Can My Document Be E-Notarized?",
			blocks: [
				{
					type: "p",
					text: "Most electronic documents can be subject to the Supreme Court Rules and the requirements of the organization receiving your document.",
				},
				{
					type: "table",
					headers: ["Document", "E-Notarization", "Simple Explanation"],
					rows: [
						[
							"Contracts & Agreements",
							"✅ Generally eligible",
							"Supply, service, business, lease, NDA and similar agreements may be e-notarized when notarization is required.",
						],
						[
							"Affidavits & Sworn Statements",
							"✅ Generally eligible",
							"Can be notarized electronically through an electronic oath or jurat, subject to the receiving agency or institution's requirements.",
						],
						[
							"Powers of Attorney",
							"✅ Generally eligible",
							"General or special powers of attorney may be electronically notarized, subject to any additional requirements of the organization or government office receiving them.",
						],
						[
							"Corporate Documents",
							"✅ Generally eligible",
							"Board resolutions, secretary's certificates and similar documents may be e-notarized when notarization is required.",
						],
						[
							"Deeds & Property Documents",
							"⚠️ Check First",
							"The document may qualify for e-notarization, but check the requirements of the Registry of Deeds, government agency, bank, or other receiving party before proceeding.",
						],
						[
							"Loan & Mortgage Documents",
							"⚠️ Check First",
							"May be eligible for e-notarization, but separate registration or filing requirements may apply.",
						],
						[
							"Court Documents",
							"⚠️ Check First",
							"Electronic notarization may be possible, but the court's filing and document requirements must also be followed.",
						],
						[
							"Government Forms & Submissions",
							"⚠️ Check First",
							"Acceptance depends on the specific government agency and its filing requirements.",
						],
						[
							"Notarial Wills",
							"❌ Not covered",
							"Notarial wills are specifically excluded from the Rules on Electronic Notarization.",
						],
						[
							"Depositions",
							"❌ Not covered",
							"Depositions are specifically excluded from electronic notarization under the Rules.",
						],
					],
				},
			],
		})
	})
})
