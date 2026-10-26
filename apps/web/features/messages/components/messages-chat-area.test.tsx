import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { MessagesChatArea } from "./messages-chat-area"

const usePathname = vi.hoisted(() => vi.fn(() => "/messages"))

Object.defineProperty(HTMLElement.prototype, "scrollTo", {
	value: vi.fn(),
	writable: true,
})

vi.mock("next/navigation", () => ({ usePathname }))

vi.mock("@/features/messages/context/messages-context", () => ({
	useMessagesContext: () => ({
		selectedConversation: {
			id: "conversation-1",
			participantIds: ["client-1", "support-1"],
			participantNames: ["Ada", "Support"],
			participantVerified: [false, true],
			lastMessagePreview: null,
			lastMessageAt: null,
			unreadCount: 0,
			createdAt: "2026-09-01T10:00:00.000Z",
			updatedAt: "2026-09-01T10:00:00.000Z",
		},
		selectedId: "conversation-1",
		thread: [
			{
				id: "message-1",
				conversationId: "conversation-1",
				senderId: "support-1",
				senderName: "Support",
				type: "text",
				content: "We can help.",
				fileUrl: null,
				ticketId: 42,
				ticketCode: "TECH-42-TICKET",
				isRead: false,
				isDeletedForEveryone: false,
				createdAt: "2026-09-03T02:00:00.000Z",
				updatedAt: "2026-09-03T02:00:00.000Z",
			},
		],
		loadingMessages: false,
		loadingOlderMessages: false,
		hasOlderMessages: false,
		userId: "client-1",
		draft: "",
		draftHasBlock: false,
		draftMasked: false,
		draftMaskedText: "",
		setDraft: vi.fn(),
		sendMessage: vi.fn(),
		isSending: false,
		clearSelectedConversation: vi.fn(),
		isPeerTyping: false,
		typingParticipantName: null,
		setTyping: vi.fn(),
		loadOlderMessages: vi.fn(),
		pendingSharedFiles: [],
		composeSourceLabel: null,
		clearPendingSharedFile: vi.fn(),
	}),
}))

vi.mock("@/features/messages/api/messages.hooks", async importOriginal => {
	const actual = await importOriginal<typeof import("@/features/messages/api/messages.hooks")>()
	return {
		...actual,
		useDmPeerProfileQuery: () => ({ data: null }),
	}
})

describe("MessagesChatArea ticket links", () => {
	it("renders the server-provided linked ticket code to the client ticket detail", () => {
		usePathname.mockReturnValue("/messages")
		render(<MessagesChatArea />)

		expect(screen.getByRole("link", { name: "TECH-42-TICKET" })).toHaveAttribute(
			"href",
			"/submit-ticket?ticketId=42"
		)
	})

	it("renders the same server-provided code to the admin ticket detail in admin messages", () => {
		usePathname.mockReturnValue("/admin/messages")
		render(<MessagesChatArea />)

		expect(screen.getByRole("link", { name: "TECH-42-TICKET" })).toHaveAttribute(
			"href",
			"/admin/tickets/42"
		)
	})
})

describe("MessagesChatArea screenshot paste", () => {
	/**
	 * The composer is the only place this can be proven: the helper decides what a paste
	 * carries, but what matters to the person pasting is that the attachment appears in the
	 * thread they are typing in, without a file picker and without a file left on their disk.
	 */
	it("attaches a pasted screenshot to the message being typed", async () => {
		usePathname.mockReturnValue("/messages")
		render(<MessagesChatArea />)

		const composer = screen.getByPlaceholderText("Type a message…")
		const screenshot = new File([new Uint8Array([1, 2, 3])], "image.png", { type: "image/png" })

		fireEvent.paste(composer, {
			clipboardData: {
				files: [screenshot],
				getData: () => "",
			},
		})

		expect(await screen.findByRole("button", { name: "Remove attachment" })).toBeInTheDocument()
		expect(screen.getByText(/^screenshot-\d{4}-\d{2}-\d{2}-\d{6}\.png$/)).toBeInTheDocument()
	})

	it("leaves a text paste to the textarea", () => {
		usePathname.mockReturnValue("/messages")
		render(<MessagesChatArea />)

		const composer = screen.getByPlaceholderText("Type a message…")
		fireEvent.paste(composer, {
			clipboardData: {
				files: [new File([new Uint8Array([1])], "image.png", { type: "image/png" })],
				getData: (type: string) => (type === "text/plain" ? "pasted words" : ""),
			},
		})

		expect(screen.queryByRole("button", { name: "Remove attachment" })).not.toBeInTheDocument()
	})
})
