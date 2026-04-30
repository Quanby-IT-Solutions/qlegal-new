"use client"

export interface Conversation {
	id: string
	participantName: string
	participantAvatar?: string
	lastMessage: string
	lastMessageTime: string
	unreadCount: number
	isOnline: boolean
}

export interface DirectMessage {
	id: string
	conversationId: string
	senderId: string
	senderName: string
	text: string
	timestamp: string
	read: boolean
}

export const CURRENT_USER_ID = "me"

export const FIXTURE_CONVERSATIONS: Conversation[] = [
	{
		id: "conv-1",
		participantName: "Maria Cruz",
		lastMessage: "I've reviewed the deed and everything looks good.",
		lastMessageTime: "10:42 AM",
		unreadCount: 2,
		isOnline: true,
	},
	{
		id: "conv-2",
		participantName: "Juan Dela Cruz",
		lastMessage: "When can we schedule the signing?",
		lastMessageTime: "9:15 AM",
		unreadCount: 0,
		isOnline: false,
	},
	{
		id: "conv-3",
		participantName: "Ana Santos",
		lastMessage: "Thank you for the notarized copy!",
		lastMessageTime: "Yesterday",
		unreadCount: 1,
		isOnline: true,
	},
	{
		id: "conv-4",
		participantName: "Ricardo Tan",
		lastMessage: "Please send the affidavit draft.",
		lastMessageTime: "Yesterday",
		unreadCount: 0,
		isOnline: false,
	},
	{
		id: "conv-5",
		participantName: "Carmen Lim",
		lastMessage: "Got it. I'll prepare the documents.",
		lastMessageTime: "Apr 28",
		unreadCount: 0,
		isOnline: false,
	},
]

export const FIXTURE_MESSAGES: Record<string, DirectMessage[]> = {
	"conv-1": [
		{
			id: "dm-1",
			conversationId: "conv-1",
			senderId: "notary-001",
			senderName: "Maria Cruz",
			text: "Good morning! I received the Deed of Sale documents you uploaded.",
			timestamp: "10:30 AM",
			read: true,
		},
		{
			id: "dm-2",
			conversationId: "conv-1",
			senderId: CURRENT_USER_ID,
			senderName: "You",
			text: "Great, thank you! Are there any issues with the documents?",
			timestamp: "10:35 AM",
			read: true,
		},
		{
			id: "dm-3",
			conversationId: "conv-1",
			senderId: "notary-001",
			senderName: "Maria Cruz",
			text: "I've reviewed the deed and everything looks good. We can proceed with the notarization.",
			timestamp: "10:40 AM",
			read: false,
		},
		{
			id: "dm-4",
			conversationId: "conv-1",
			senderId: "notary-001",
			senderName: "Maria Cruz",
			text: "Would you like to schedule a session for tomorrow?",
			timestamp: "10:42 AM",
			read: false,
		},
	],
	"conv-2": [
		{
			id: "dm-5",
			conversationId: "conv-2",
			senderId: CURRENT_USER_ID,
			senderName: "You",
			text: "Hi Juan, your Special Power of Attorney has been notarized.",
			timestamp: "9:00 AM",
			read: true,
		},
		{
			id: "dm-6",
			conversationId: "conv-2",
			senderId: "client-001",
			senderName: "Juan Dela Cruz",
			text: "When can we schedule the signing?",
			timestamp: "9:15 AM",
			read: true,
		},
	],
	"conv-3": [
		{
			id: "dm-7",
			conversationId: "conv-3",
			senderId: CURRENT_USER_ID,
			senderName: "You",
			text: "Your certified copy is ready for pickup.",
			timestamp: "Yesterday",
			read: true,
		},
		{
			id: "dm-8",
			conversationId: "conv-3",
			senderId: "client-002",
			senderName: "Ana Santos",
			text: "Thank you for the notarized copy!",
			timestamp: "Yesterday",
			read: false,
		},
	],
	"conv-4": [
		{
			id: "dm-9",
			conversationId: "conv-4",
			senderId: "client-004",
			senderName: "Ricardo Tan",
			text: "Please send the affidavit draft.",
			timestamp: "Yesterday",
			read: true,
		},
	],
	"conv-5": [
		{
			id: "dm-10",
			conversationId: "conv-5",
			senderId: "client-005",
			senderName: "Carmen Lim",
			text: "Got it. I'll prepare the documents.",
			timestamp: "Apr 28",
			read: true,
		},
	],
}

export function getTotalUnreadCount(): number {
	return FIXTURE_CONVERSATIONS.reduce((sum, c) => sum + c.unreadCount, 0)
}
