import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotOverviewContent } from "@/features/admin/components/admin-chatbot-overview-content"
import { AdminChatbotSubNav } from "@/features/admin/components/admin-chatbot-sub-nav"

export const metadata: Metadata = {
	title: "Chatbot",
}

export default function AdminChatbotOverviewPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Chatbot"
				description="Manage the site chatbot's knowledge, conversations, and intake."
			/>
			<AdminChatbotSubNav />
			<AdminChatbotOverviewContent />
		</div>
	)
}
