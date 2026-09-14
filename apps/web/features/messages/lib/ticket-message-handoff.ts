type PendingTicketHandoff = {
	ticketId: number
	conversationId: string
}

type TextMessageInput = {
	conversationId: string
	content: string
	type: "text"
}

export function pendingTicketHandoffFromRoute({
	ticketIdParam,
	handoffConversationId,
	selectedConversationId,
}: {
	ticketIdParam: string | null
	handoffConversationId: string | null
	selectedConversationId: string | null
}): PendingTicketHandoff | null {
	const ticketId = Number(ticketIdParam)
	if (
		!handoffConversationId ||
		!selectedConversationId ||
		selectedConversationId !== handoffConversationId ||
		!Number.isInteger(ticketId) ||
		ticketId <= 0
	) {
		return null
	}

	return { ticketId, conversationId: handoffConversationId }
}

export async function sendTextWithTicketHandoff({
	send,
	pending,
	message,
}: {
	send: (message: TextMessageInput & { ticketId?: number }) => Promise<unknown>
	pending: PendingTicketHandoff | null
	message: TextMessageInput
}): Promise<PendingTicketHandoff | null> {
	const ticketId = pending?.conversationId === message.conversationId ? pending.ticketId : undefined
	await send({ ...message, ...(ticketId ? { ticketId } : {}) })

	return ticketId ? null : pending
}
