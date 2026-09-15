import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotDocumentReviewContent } from "@/features/admin/components/admin-chatbot-document-review-content"
import { AdminChatbotSubNav } from "@/features/admin/components/admin-chatbot-sub-nav"

export const metadata: Metadata = {
	title: "Chatbot Document Review",
}

export default function AdminChatbotDocumentReviewPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Document knowledge intake"
				description="Turn Word documents, Markdown, or plain text files into chatbot knowledge base items."
			/>
			<AdminChatbotSubNav />
			<AdminChatbotDocumentReviewContent />
		</div>
	)
}
