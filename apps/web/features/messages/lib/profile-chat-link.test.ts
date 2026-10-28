import { describe, expect, it } from "vitest"

import { messagesInboxPath, messagesThreadPath, profileChatPath } from "./profile-chat-link"

describe("profile chat links", () => {
	it("keeps the Chat with me query on the public inbox", () => {
		expect(profileChatPath("enp 1")).toBe("/messages?with=enp%201")
	})

	it("forwards the full thread the same way the messages page forwards roles", () => {
		expect(messagesInboxPath("admin")).toBe("/admin/messages")
		expect(messagesInboxPath("super_admin")).toBe("/admin/messages")
		expect(messagesInboxPath("sales")).toBe("/sales/messages")
		expect(messagesInboxPath("accounting")).toBe("/accounting/messages")
		expect(messagesInboxPath("client")).toBe("/messages")
		expect(messagesThreadPath("admin", "conv 1")).toBe("/admin/messages?conversation=conv%201")
		expect(messagesThreadPath("client", "conv_1", "/secretary/messages")).toBe(
			"/secretary/messages?conversation=conv_1"
		)
	})
})
