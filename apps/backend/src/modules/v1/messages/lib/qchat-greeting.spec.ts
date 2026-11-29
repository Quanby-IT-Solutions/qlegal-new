import type { DmParticipantKind } from "./client-ena-dm"
import { qChatGreetingFor, qChatGreetingSalutation } from "./qchat-greeting"

describe("qChatGreetingFor", () => {
	const body = [
		"Thank you for messaging. We have received your query and our team will assist you shortly.",
		"",
		"In the meantime, feel free to leave any details, document links, or specific questions here so we can assist you right away when we reply.",
		"",
		"Thank you for your patience!",
	].join("\n")

	it('keeps "Hello, Attorney!" for effective ENPs', () => {
		expect(qChatGreetingSalutation("enp")).toBe("Hello, Attorney!")
		expect(qChatGreetingFor("enp")).toBe(`Hello, Attorney! ${body}`)
	})

	it.each([
		["client"],
		["secretary"],
		["ena"],
		["tech"],
		["sales"],
		["accounting"],
		["warehouse"],
		["other"],
	] as const satisfies ReadonlyArray<readonly [DmParticipantKind]>)(
		"uses a role-neutral Hello! for %s users",
		kind => {
			expect(qChatGreetingSalutation(kind)).toBe("Hello!")
			expect(qChatGreetingFor(kind)).toBe(`Hello! ${body}`)
			expect(qChatGreetingFor(kind)).not.toContain("Attorney")
		}
	)

	it("falls back to Hello! when the recipient's kind is unknown", () => {
		expect(qChatGreetingFor(undefined)).toBe(`Hello! ${body}`)
		expect(qChatGreetingFor(null)).toBe(`Hello! ${body}`)
	})

	it("does not change the body of the greeting", () => {
		expect(qChatGreetingFor("enp").slice("Hello, Attorney! ".length)).toBe(body)
		expect(qChatGreetingFor("client").slice("Hello! ".length)).toBe(body)
	})
})

