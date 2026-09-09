import { faqSections } from "@/features/home/lib/faq-accordion-content"

const faqJsonLd = {
	"@context": "https://schema.org",
	"@type": "FAQPage",
	"mainEntity": faqSections.flatMap(section =>
		section.items.map(faq => ({
			"@type": "Question",
			"name": faq.question,
			"acceptedAnswer": { "@type": "Answer", "text": faq.answer },
		}))
	),
}

export function FaqStructuredData() {
	return (
		<script
			type="application/ld+json"
			dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
		/>
	)
}
