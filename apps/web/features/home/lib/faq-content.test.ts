import { describe, expect, it } from "vitest"

import { faqs } from "@/features/home/lib/faq-content"

describe("FAQ content", () => {
	it("directs enterprise prospects to the NotarioPH partnership programs", () => {
		const partnerFaq = faqs.find(
			entry =>
				entry.question === "How can our organization become a NotarioPH by QLegal Enterprise Partner?"
		)

		expect(partnerFaq?.category).toBe("For Enterprises")

		const programs = partnerFaq?.blocks.find(block => block.type === "ul")
		expect(programs?.type === "ul" ? programs.items : []).toEqual(
			expect.arrayContaining([expect.stringMatching(/^NotarioPH by QLegal for Business/)])
		)
	})
})
