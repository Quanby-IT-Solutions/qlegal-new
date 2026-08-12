import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotFaqsContent } from "@/features/admin/components/admin-chatbot-faqs-content"
import { AdminChatbotSubNav } from "@/features/admin/components/admin-chatbot-sub-nav"

export const metadata: Metadata = {
	title: "Chatbot Knowledge Base",
}

export default function AdminChatbotFaqsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Chatbot knowledge base"
				description="Edit the FAQ answers and retrieval content the site chatbot draws from."
			/>
			<AdminChatbotSubNav />
			<AdminChatbotFaqsContent />
		</div>
	)
}
