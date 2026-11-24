import { brand } from "@/core/brand/brand"
import { faqCategories, faqs } from "@/features/home/lib/faq-content"

describe("FAQ content", () => {
	it("includes the public landing FAQ categories", () => {
		expect(faqCategories).toEqual([
			"General Information",
			"Electronic Notarization",
			"Legal Compliance",
			"Pricing",
			"For Electronic Notaries Public (ENPs)",
			"For Enterprises",
		])
	})

	it("includes the core NotarioPH overview question", () => {
		const faq = faqs.find(entry => entry.question === `What is ${brand.name}?`)
		expect(faq?.category).toBe("General Information")
		expect(faq?.blocks[0]).toMatchObject({
			type: "p",
			text: expect.stringContaining("digital trust network"),
		})
	})

	it("includes the IEN vs REN distinction", () => {
		const faq = faqs.find(entry => entry.question === "What is the difference between IEN and REN?")
		expect(faq?.category).toBe("Electronic Notarization")
		expect(faqBlocksContain(faq?.blocks ?? [], "In-Person Electronic Notarization")).toBe(true)
		expect(faqBlocksContain(faq?.blocks ?? [], "Remote Electronic Notarization")).toBe(true)
	})
})

function faqBlocksContain(
	blocks: Array<{ type: string; text?: string; items?: string[] }>,
	needle: string
) {
	return blocks.some(block => {
		if ("text" in block && typeof block.text === "string") {
			return block.text.includes(needle)
		}
		if ("items" in block && Array.isArray(block.items)) {
			return block.items.some(item => item.includes(needle))
		}
		return false
	})
}
