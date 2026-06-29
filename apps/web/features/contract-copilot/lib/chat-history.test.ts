import { describe, expect, it } from "vitest"

import { buildChatHistory, type ChatHistorySourceMessage } from "./chat-history"

describe("buildChatHistory", () => {
	it("includes compact user and assistant chat turns", () => {
		const history = buildChatHistory(
			[
				{ role: "user", text: "I need a full command for affidavit of loss" },
				{
					role: "assistant",
					kind: "chat",
					reply: "Use /create followed by affidavit of loss details.",
				},
			],
			"Help text"
		)

		expect(history).toEqual([
			{ role: "user", content: "I need a full command for affidavit of loss" },
			{ role: "assistant", content: "Use /create followed by affidavit of loss details." },
		])
	})

	it("excludes generated document workflow outputs", () => {
		const messages: ChatHistorySourceMessage[] = [
			{ role: "user", text: "I need a full command for affidavit of loss" },
			{ role: "assistant", kind: "create" },
			{ role: "assistant", kind: "review" },
			{ role: "assistant", kind: "suggest" },
		]

		expect(buildChatHistory(messages, "Help text")).toEqual([
			{ role: "user", content: "I need a full command for affidavit of loss" },
		])
	})

	it("includes help and fallback assistant turns", () => {
		const history = buildChatHistory(
			[
				{ role: "assistant", kind: "help" },
				{ role: "assistant", kind: "fallback", text: "  I could not   understand that.  " },
			],
			"  Use /create to draft a document.  "
		)

		expect(history).toEqual([
			{ role: "assistant", content: "Use /create to draft a document." },
			{ role: "assistant", content: "I could not understand that." },
		])
	})

	it("drops empty help and fallback content", () => {
		expect(
			buildChatHistory(
				[
					{ role: "assistant", kind: "help" },
					{ role: "assistant", kind: "fallback", text: "   " },
				],
				"   "
			)
		).toEqual([])
	})

	it("keeps only the last eight relevant messages and caps content length", () => {
		const messages: ChatHistorySourceMessage[] = Array.from({ length: 10 }, (_, index) => ({
			role: "user",
			text: `${index} ${"x".repeat(1200)}`,
		}))

		const history = buildChatHistory(messages, "Help text")

		expect(history).toHaveLength(8)
		expect(history[0]?.content.startsWith("2 ")).toBe(true)
		expect(history[0]?.content).toHaveLength(1000)
	})
})
