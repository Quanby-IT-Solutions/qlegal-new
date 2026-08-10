import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotConversationDetailContent } from "@/features/admin/components/admin-chatbot-conversation-detail-content"

export const metadata: Metadata = {
	title: "Chatbot Conversation",
}

export default async function AdminChatbotConversationDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	const conversationId = Number(id)

	if (!Number.isInteger(conversationId) || conversationId <= 0) {
		return (
			<div className="space-y-6">
				<PageHeader title="Chatbot conversation" description="Conversation detail" />
				<p className="text-destructive text-sm">Invalid conversation ID.</p>
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title={`Conversation #${conversationId}`}
				description="Full message transcript."
			/>
			<AdminChatbotConversationDetailContent conversationId={conversationId} />
		</div>
	)
}
