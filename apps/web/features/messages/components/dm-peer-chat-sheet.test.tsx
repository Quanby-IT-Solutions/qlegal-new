import type { ComponentProps } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DmPeerChatSheet } from "./dm-peer-chat-sheet"

const openMutateAsync = vi.fn()
const sendMutateAsync = vi.fn()
const conversations = vi.hoisted(() => ({
	current: [] as Array<{ id: string; participantIds: string[] }>,
}))
const messages = vi.hoisted(() => ({
	current: [] as Array<{
		id: string
		conversationId: string
		senderId: string
		content: string
		createdAt: string
		type: "text"
		isRead: boolean
	}>,
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: { useSession: () => ({ data: { user: { id: "me" } } }) },
}))

vi.mock("@/services/ws/ws-client", () => ({
	emitQlegalClientEvent: vi.fn(),
	ensureQlegalSocketConnected: vi.fn(),
	subscribeQlegalEvent: () => () => {},
}))

vi.mock("@/features/messages/api/messages.hooks", () => ({
	DM_MESSAGE_MAX_LENGTH: 2000,
	flattenMessagePages: (data: { pages?: Array<{ items?: unknown[] }> } | undefined) =>
		data?.pages?.flatMap(page => page.items ?? []) ?? [],
	useConversationMessagesQuery: () => ({
		data: { pages: [{ items: messages.current }] },
		isLoading: false,
		hasNextPage: false,
		isFetchingNextPage: false,
		fetchNextPage: vi.fn(),
	}),
	useConversationsQuery: () => ({ data: conversations.current, isLoading: false }),
	useDmPeerProfileQuery: () => ({
		data: { name: "Atty. Cruz", image: null, isVerified: true, supportTag: null },
	}),
	useMarkConversationReadMutation: () => ({ mutate: vi.fn() }),
	useOpenDmConversationMutation: () => ({ mutateAsync: openMutateAsync, isPending: false }),
	useSendMessageMutation: () => ({ mutateAsync: sendMutateAsync, isPending: false }),
}))

function renderSheet(props: Partial<ComponentProps<typeof DmPeerChatSheet>> = {}) {
	const client = new QueryClient()
	return render(
		<QueryClientProvider client={client}>
			<DmPeerChatSheet
				open
				onOpenChange={vi.fn()}
				peerUserId="enp_1"
				peerName="Atty. Cruz"
				{...props}
			/>
		</QueryClientProvider>
	)
}

describe("DmPeerChatSheet profile chat", () => {
	it("shows an empty state and does not create a thread on open", () => {
		conversations.current = []
		messages.current = []
		openMutateAsync.mockReset()
		sendMutateAsync.mockReset()

		renderSheet({ deferCreateUntilSend: true })

		expect(
			screen.getByText("No messages yet. Send a message to start the conversation.")
		).toBeVisible()
		expect(openMutateAsync).not.toHaveBeenCalled()
		expect(sendMutateAsync).not.toHaveBeenCalled()
	})

	it("shows existing messages without opening a new thread", () => {
		conversations.current = [{ id: "conv_1", participantIds: ["me", "enp_1"] }]
		messages.current = [
			{
				id: "msg_1",
				conversationId: "conv_1",
				senderId: "enp_1",
				content: "See you at 2",
				createdAt: "2026-10-28T02:00:00.000Z",
				type: "text",
				isRead: true,
			},
		]
		openMutateAsync.mockReset()

		renderSheet({ deferCreateUntilSend: true })

		expect(screen.getByText("See you at 2")).toBeVisible()
		expect(openMutateAsync).not.toHaveBeenCalled()
	})

	it("creates the thread on send, delivers the message, and hands off the id", async () => {
		const user = userEvent.setup()
		const onSent = vi.fn()
		conversations.current = []
		messages.current = []
		openMutateAsync.mockReset()
		sendMutateAsync.mockReset()
		openMutateAsync.mockResolvedValue({ id: "conv_new" })
		sendMutateAsync.mockResolvedValue({ id: "msg_new" })

		renderSheet({ deferCreateUntilSend: true, openSource: "profile_qr", onSent })

		await user.type(screen.getByPlaceholderText("Type a message…"), "Hello")
		await user.click(screen.getByRole("button", { name: "Send message" }))

		expect(openMutateAsync).toHaveBeenCalledWith({ peerUserId: "enp_1", source: "profile_qr" })
		expect(sendMutateAsync).toHaveBeenCalledWith({
			conversationId: "conv_new",
			content: "Hello",
			type: "text",
			fileUrl: undefined,
		})
		expect(onSent).toHaveBeenCalledWith("conv_new")
	})
})
