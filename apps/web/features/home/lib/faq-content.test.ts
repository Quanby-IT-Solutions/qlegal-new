import { describe, expect, it } from "vitest"

import { faqs } from "@/features/home/lib/faq-content"

describe("FAQ content", () => {
	it("directs business account prospects to the sales-led enterprise flow", () => {
		const enrollmentFaq = faqs.find(
			entry => entry.question === "Choose the QLegal Account That Fits Your Needs"
		)
		const businessBlock = enrollmentFaq?.blocks.find(
			block => block.type === "p" && block.href === "/talk-to-sales"
		)

		expect(businessBlock).toMatchObject({
			type: "p",
			linkLabel: "Talk to Sales",
			href: "/talk-to-sales",
		})
		expect(businessBlock?.type === "p" ? businessBlock.text : "").toMatch(
			/sales.*prepares.*enterprise application.*sends/i
		)
	})
})
