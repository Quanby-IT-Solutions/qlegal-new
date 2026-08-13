import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotSubNav } from "@/features/admin/components/admin-chatbot-sub-nav"
import { AdminChatbotUnansweredContent } from "@/features/admin/components/admin-chatbot-unanswered-content"

export const metadata: Metadata = {
	title: "Chatbot Unanswered Questions",
}

export default function AdminChatbotUnansweredPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Unanswered questions"
				description="Questions the chatbot couldn't answer — the knowledge base content gaps."
			/>
			<AdminChatbotSubNav />
			<AdminChatbotUnansweredContent />
		</div>
	)
}
