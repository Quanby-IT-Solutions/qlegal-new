import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotConversationsContent } from "@/features/admin/components/admin-chatbot-conversations-content"
import { AdminChatbotSubNav } from "@/features/admin/components/admin-chatbot-sub-nav"

export const metadata: Metadata = {
	title: "Chatbot Conversations",
}

export default function AdminChatbotConversationsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Chatbot conversations"
				description="Browse every session logged by the public chatbot widget."
			/>
			<AdminChatbotSubNav />
			<AdminChatbotConversationsContent />
		</div>
	)
}
