import { describe, expect, it } from "vitest"

import {
	consultationChatPath,
	messagesInboxPath,
	messagesThreadPath,
	profileChatAuthPath,
	profileChatPath,
} from "./profile-chat-link"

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

	it("reopens the chat on the consultation page instead of the inbox", () => {
		expect(consultationChatPath("enp 1")).toBe("/consultation?chat=enp+1")
		expect(consultationChatPath("enp_1", "notarization")).toBe(
			"/consultation?purpose=notarization&chat=enp_1"
		)
	})

	it("sends guests to sign-in and back to the professional they picked", () => {
		expect(profileChatAuthPath("enp_1")).toBe("/login?redirect=%2Fconsultation%3Fchat%3Denp_1")
		expect(profileChatAuthPath("enp_1", "notarization")).toBe(
			"/login?redirect=%2Fconsultation%3Fpurpose%3Dnotarization%26chat%3Denp_1"
		)
	})
})
