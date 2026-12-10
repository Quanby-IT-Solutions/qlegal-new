import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { MessagesChatArea } from "./messages-chat-area"

const usePathname = vi.hoisted(() => vi.fn(() => "/qchat"))
const threadExtra = vi.hoisted(() => ({ messages: [] as Record<string, unknown>[] }))
const sendState = vi.hoisted(() => ({
	failed: false,
	mobile: false,
	retrySend: vi.fn(),
	sendMessage: vi.fn(),
	draft: "",
}))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => sendState.mobile,
}))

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
				replyTo: null,
				createdAt: "2026-09-03T02:00:00.000Z",
				updatedAt: "2026-09-03T02:00:00.000Z",
			},
			...threadExtra.messages,
		],
		loadingMessages: false,
		loadingOlderMessages: false,
		hasOlderMessages: false,
		userId: "client-1",
		draft: sendState.draft,
		draftHasBlock: false,
		draftMasked: false,
		draftMaskedText: "",
		setDraft: vi.fn(),
		sendMessage: sendState.sendMessage,
		isSending: false,
		sendFailed: sendState.failed,
		retrySend: sendState.retrySend,
		clearSelectedConversation: vi.fn(),
		isPeerTyping: false,
		typingParticipantName: null,
		setTyping: vi.fn(),
		loadOlderMessages: vi.fn(),
		pendingSharedFiles: [],
		composeSourceLabel: null,
		clearPendingSharedFile: vi.fn(),
		replyingTo: null,
		setReplyingTo: vi.fn(),
	}),
}))

vi.mock("@/features/messages/api/messages.hooks", async importOriginal => {
	const actual = await importOriginal<typeof import("@/features/messages/api/messages.hooks")>()
	return {
		...actual,
		useDmPeerProfileQuery: () => ({ data: null }),
	}
})

describe("MessagesChatArea screenshot paste", () => {
	/**
	 * The composer is the only place this can be proven: the helper decides what a paste
	 * carries, but what matters to the person pasting is that the attachment appears in the
	 * thread they are typing in, without a file picker and without a file left on their disk.
	 */
	it("attaches a pasted screenshot to the message being typed", async () => {
		usePathname.mockReturnValue("/qchat")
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
		usePathname.mockReturnValue("/qchat")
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

describe("MessagesChatArea team thread, staff view (T-008 §10)", () => {
	it("names the teammate who replied and shows the client-facing file name", () => {
		threadExtra.messages = [
			{
				id: "message-2",
				conversationId: "conversation-1",
				senderId: "staff-2",
				senderName: "Sentinel Teammate",
				type: "file",
				content: "Sentinel notes.pdf",
				fileUrl: "https://api.example.test/v1/files/f1",
				ticketId: null,
				ticketCode: null,
				isRead: false,
				isDeletedForEveryone: false,
				replyTo: null,
				staffSender: {
					name: "Sentinel Teammate",
					email: "t@x.test",
					roleLabel: "Operations Admin",
				},
				customerFileName: "QLegal-document-2026-09-03.pdf",
				createdAt: "2026-09-03T04:00:00.000Z",
				updatedAt: "2026-09-03T04:00:00.000Z",
			},
		]
		try {
			render(<MessagesChatArea />)
			expect(screen.getByText("Sentinel Teammate · Operations Admin")).toBeInTheDocument()
			expect(screen.getByText("Client sees: QLegal-document-2026-09-03.pdf")).toBeInTheDocument()
		} finally {
			threadExtra.messages = []
		}
	})
})

describe("MessagesChatArea reply quotes (T-013 §5)", () => {
	function reply(replyTo: Record<string, unknown>) {
		return {
			id: "message-3",
			conversationId: "conversation-1",
			senderId: "client-1",
			senderName: "Ada",
			type: "text",
			content: "Thanks!",
			fileUrl: null,
			ticketId: null,
			ticketCode: null,
			isRead: false,
			isDeletedForEveryone: false,
			replyTo,
			createdAt: "2026-09-03T05:00:00.000Z",
			updatedAt: "2026-09-03T05:00:00.000Z",
		}
	}

	it("puts the quote inside the reply bubble and jumps to the original row", () => {
		threadExtra.messages = [
			reply({
				id: "message-1",
				senderId: "support-1",
				senderName: "Support",
				type: "text",
				content: "We can help.",
				fileUrl: null,
				isDeletedForEveryone: false,
			}),
		]
		try {
			render(<MessagesChatArea />)
			const quote = screen.getByRole("button", {
				name: "Go to replied message from Support: We can help.",
			})
			expect(quote.closest('[data-slot="chat-bubble-message"]')).toBeTruthy()
			expect(quote.closest('[data-message-id="message-3"]')).toBeTruthy()

			fireEvent.click(quote)
			const original = document.getElementById("dm-msg-message-1")
			expect(original?.getAttribute("data-message-id")).toBe("message-1")
			expect(document.activeElement).toBe(original)
		} finally {
			threadExtra.messages = []
		}
	})

	it("shows a deleted original as text, not a button", () => {
		threadExtra.messages = [
			reply({
				id: "gone",
				senderId: "support-1",
				senderName: "Support",
				type: "text",
				content: "",
				fileUrl: null,
				isDeletedForEveryone: true,
			}),
		]
		try {
			render(<MessagesChatArea />)
			expect(screen.getByText("Original message was deleted")).toBeInTheDocument()
			expect(screen.queryByRole("button", { name: /Go to replied message/ })).toBeNull()
		} finally {
			threadExtra.messages = []
		}
	})
})

describe("MessagesChatArea failed send", () => {
	afterEach(() => {
		sendState.failed = false
		sendState.mobile = false
		sendState.draft = ""
		sendState.retrySend.mockReset()
		sendState.sendMessage.mockReset()
	})

	it("marks a failed send on phones, and tapping it sends again", () => {
		sendState.failed = true
		sendState.mobile = true
		render(<MessagesChatArea />)

		fireEvent.click(screen.getByRole("button", { name: "Not sent, tap to retry" }))

		expect(sendState.retrySend).toHaveBeenCalledTimes(1)
	})

	it("retries through the composer when an attachment is waiting", async () => {
		sendState.failed = true
		sendState.mobile = true
		sendState.sendMessage.mockResolvedValue(false)
		render(<MessagesChatArea />)
		const screenshot = new File([new Uint8Array([1, 2, 3])], "image.png", { type: "image/png" })
		fireEvent.paste(screen.getByPlaceholderText("Type a message…"), {
			clipboardData: { files: [screenshot], getData: () => "" },
		})
		await screen.findByRole("button", { name: "Remove attachment" })

		fireEvent.click(screen.getByRole("button", { name: "Not sent, tap to retry" }))

		expect(sendState.sendMessage).toHaveBeenCalledWith({ file: screenshot })
		expect(sendState.retrySend).not.toHaveBeenCalled()
	})

	it("adds nothing on desktop", () => {
		sendState.failed = true
		render(<MessagesChatArea />)

		expect(screen.queryByText("Not sent, tap to retry")).not.toBeInTheDocument()
	})

	it("adds nothing on phones when the last send went through", () => {
		sendState.mobile = true
		render(<MessagesChatArea />)

		expect(screen.queryByText("Not sent, tap to retry")).not.toBeInTheDocument()
	})
})
