import { describe, expect, it } from "vitest"

import { parseCommand, resolveChatSubmission } from "./chat-command-routing"

const attachment = {
	fileName: "lease.pdf",
	text: "LEASE AGREEMENT\nThe tenant shall pay rent monthly.",
}

describe("parseCommand", () => {
	it("routes plain create intent to chat so the assistant can teach the command", () => {
		expect(parseCommand("can you help me create a contract")).toEqual({
			command: "chat",
			arg: "can you help me create a contract",
		})
		expect(parseCommand("draft an NDA")).toEqual({
			command: "chat",
			arg: "draft an NDA",
		})
	})

	it("routes explicit slash commands to their document workflows", () => {
		expect(parseCommand("/create draft an NDA")).toEqual({
			command: "create",
			arg: "draft an NDA",
		})
		expect(parseCommand("/suggest this clause")).toEqual({
			command: "suggest",
			arg: "this clause",
		})
		expect(parseCommand("/review this contract")).toEqual({
			command: "review",
			arg: "this contract",
		})
	})

	it("returns unknown for unsupported slash commands", () => {
		expect(parseCommand("/summarize this contract")).toEqual({
			command: "unknown",
			arg: "this contract",
		})
	})
})

describe("resolveChatSubmission", () => {
	it("does not change prompts when there is no attachment", () => {
		expect(resolveChatSubmission("What is an affidavit?", null)).toEqual({
			command: "chat",
			arg: "What is an affidavit?",
			displayText: "What is an affidavit?",
			attachments: [],
			usedAttachment: false,
			consumedPendingAttachment: false,
		})
	})

	it("adds attachment context to normal chat without exposing full text in display text", () => {
		const result = resolveChatSubmission("Summarize this", attachment)

		expect(result.command).toBe("chat")
		expect(result.arg).toBe("Summarize this")
		expect(result.attachments).toEqual([attachment])
		expect(result.displayText).toBe("Summarize this\n\nAttached file: lease.pdf")
		expect(result.usedAttachment).toBe(true)
		expect(result.consumedPendingAttachment).toBe(true)
	})

	it("adds session attachment context to follow-up chat after the pending chip is consumed", () => {
		const result = resolveChatSubmission("give me specifics", null, attachment)

		expect(result.command).toBe("chat")
		expect(result.arg).toBe("give me specifics")
		expect(result.attachments).toEqual([attachment])
		expect(result.displayText).toBe("give me specifics\n\nUsing context from: lease.pdf")
		expect(result.usedAttachment).toBe(true)
		expect(result.consumedPendingAttachment).toBe(false)
	})

	it("adds attachment context to create prompts", () => {
		const result = resolveChatSubmission("/create draft an addendum", attachment)

		expect(result.command).toBe("create")
		expect(result.arg).toContain("draft an addendum")
		expect(result.arg).toContain("[Active file context: lease.pdf]")
		expect(result.attachments).toEqual([])
		expect(result.usedAttachment).toBe(true)
		expect(result.consumedPendingAttachment).toBe(true)
	})

	it("uses attachment text as review input when no review text is provided", () => {
		const result = resolveChatSubmission("/review", attachment)

		expect(result).toEqual({
			command: "review",
			arg: attachment.text,
			displayText: "/review Attached file: lease.pdf",
			attachments: [],
			usedAttachment: true,
			consumedPendingAttachment: true,
		})
	})

	it("uses session attachment text as review input after the pending chip is consumed", () => {
		const result = resolveChatSubmission("/review", null, attachment)

		expect(result).toEqual({
			command: "review",
			arg: attachment.text,
			displayText: "/review Using context from: lease.pdf",
			attachments: [],
			usedAttachment: true,
			consumedPendingAttachment: false,
		})
	})

	it("keeps explicit review text instead of replacing it with attachment text", () => {
		const result = resolveChatSubmission("/review pasted contract", attachment)

		expect(result).toEqual({
			command: "review",
			arg: "pasted contract",
			displayText: "/review pasted contract",
			attachments: [],
			usedAttachment: false,
			consumedPendingAttachment: true,
		})
	})

	it("uses attachment text as suggest input when no clause text is provided", () => {
		const result = resolveChatSubmission("/suggest", attachment)

		expect(result).toEqual({
			command: "suggest",
			arg: attachment.text,
			displayText: "/suggest Attached file: lease.pdf",
			attachments: [],
			usedAttachment: true,
			consumedPendingAttachment: true,
		})
	})

	it("bounds chat attachment text to the contract limit", () => {
		const result = resolveChatSubmission("Summarize this", {
			fileName: "large.txt",
			text: "x".repeat(20_050),
		})

		expect(result.attachments[0]?.text).toHaveLength(20_000)
	})
})
