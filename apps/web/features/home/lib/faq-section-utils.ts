import type { FaqBlock } from "@/features/home/lib/faq-content"

export function faqSectionId(text: string) {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)/g, "")
}

export function extractFaqSections(blocks: FaqBlock[]) {
	return blocks
		.filter((block): block is Extract<FaqBlock, { type: "h" }> => block.type === "h")
		.map((block, index) => ({
			id: `${faqSectionId(block.text) || "section"}-${index + 1}`,
			title: block.text,
		}))
}
