import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotKnowledgeReviewContent } from "@/features/admin/components/admin-chatbot-knowledge-review-content"
import { AdminChatbotSubNav } from "@/features/admin/components/admin-chatbot-sub-nav"

export const metadata: Metadata = {
	title: "Chatbot OCR Review",
}

export default function AdminChatbotKnowledgeReviewPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="OCR knowledge intake"
				description="Turn scanned documents into chatbot knowledge base items."
			/>
			<AdminChatbotSubNav />
			<AdminChatbotKnowledgeReviewContent />
		</div>
	)
}
