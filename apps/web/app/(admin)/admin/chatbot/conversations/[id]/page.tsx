import type { Metadata } from "next"
import Link from "next/link"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotConversationDetailContent } from "@/features/admin/components/admin-chatbot-conversation-detail-content"

export const metadata: Metadata = {
	title: "Chatbot Conversation",
}

function BackToConversationsLink() {
	return (
		<Link
			href="/admin/chatbot/conversations"
			className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
		>
			<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
			Back to conversations
		</Link>
	)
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
				<BackToConversationsLink />
				<PageHeader title="Chatbot conversation" description="Conversation detail" />
				<p className="text-destructive text-sm">Invalid conversation ID.</p>
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<BackToConversationsLink />
			<PageHeader
				title={`Conversation #${conversationId}`}
				description="Full message transcript."
			/>
			<AdminChatbotConversationDetailContent conversationId={conversationId} />
		</div>
	)
}
