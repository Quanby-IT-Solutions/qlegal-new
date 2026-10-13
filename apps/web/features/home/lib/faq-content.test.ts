import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"
import { faqs } from "@/features/home/lib/faq-content"

describe("FAQ content", () => {
	it("directs enterprise prospects to the NotarioPH partnership programs", () => {
		const partnerFaq = faqs.find(
			entry =>
				entry.question === `How can our organization become a ${brand.name} Enterprise Partner?`
		)

		expect(partnerFaq?.category).toBe("For Enterprises")

		const programs = partnerFaq?.blocks.find(block => block.type === "ul")
		expect(programs?.type === "ul" ? programs.items : []).toEqual(
			expect.arrayContaining([expect.stringMatching(new RegExp(`^${brand.name} for Business`, ""))])
		)
	})
})
