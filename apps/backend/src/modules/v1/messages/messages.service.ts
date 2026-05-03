import { Injectable, NotFoundException } from "@nestjs/common"

import { mockConversations, mockMessages } from "../mock-data/messages.fixtures"

@Injectable()
export class MessagesService {
	private conversations = [...mockConversations]
	private messages = [...mockMessages]

	listConversations() {
		return this.conversations
	}

	getMessages(conversationId: string) {
		const conv = this.conversations.find(c => c.id === conversationId)
		if (!conv) throw new NotFoundException(`Conversation ${conversationId} not found`)
		return this.messages.filter(m => m.conversationId === conversationId)
	}

	sendMessage(data: { conversationId: string; content: string; type?: string; fileUrl?: string }) {
		const conv = this.conversations.find(c => c.id === data.conversationId)
		if (!conv) throw new NotFoundException(`Conversation ${data.conversationId} not found`)

		const now = new Date().toISOString()
		const message = {
			id: `msg_${Date.now()}`,
			conversationId: data.conversationId,
			senderId: "usr_enp_001",
			senderName: "Atty. Maria Santos",
			type: (data.type ?? "text") as any,
			content: data.content,
			fileUrl: data.fileUrl ?? null,
			isRead: false,
			createdAt: now,
			updatedAt: now,
		}
		this.messages.push(message)

		conv.lastMessagePreview = data.content.substring(0, 100)
		conv.lastMessageAt = now
		conv.updatedAt = now

		return message
	}
}
