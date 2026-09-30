import { describe, expect, it } from "vitest"

import { faqs } from "@/features/home/lib/faq-content"

describe("FAQ content", () => {
	it("describes the NotarioPH enterprise integration flow", () => {
		const enrollmentFaq = faqs.find(
			entry =>
				entry.question ===
				"Can enterprises integrate NotarioPH by QLegal with their existing systems?"
		)

		expect(enrollmentFaq?.blocks[0]).toMatchObject({
			type: "p",
		})
		expect(enrollmentFaq?.blocks[0]?.type === "p" ? enrollmentFaq.blocks[0].text : "").toMatch(
			/integrate.*enterprise systems.*secure APIs/i
		)
		expect(enrollmentFaq?.blocks[1]?.type === "p" ? enrollmentFaq.blocks[1].text : "").toMatch(
			/initiate notarization requests.*existing workflows/i
		)
	})
})
