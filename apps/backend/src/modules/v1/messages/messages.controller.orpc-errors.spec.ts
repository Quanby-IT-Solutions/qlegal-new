import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * A Nest exception thrown inside an oRPC handler is a 500 (`WN-262`).
 *
 * `MessagesService` refuses with `NotFoundException` and `ForbiddenException`, and
 * `@Implement` handlers do not understand either: oRPC maps `ORPCError` and turns anything
 * else into a generic "Internal server error". So a client opening a conversation that had
 * been deleted, or one they are not in, got a 500 — indistinguishable from the server
 * falling over, and with no remedy a client could act on.
 *
 * `runOrpcHandler` exists for exactly this and fourteen controllers already use it. This
 * one did not. A source-level assertion, in the shape `admin.controller.prv-3.spec.ts`
 * already uses: what matters is that the wrapper is *present* on the paths that refuse,
 * which no unit test of the service can show.
 */
describe("WN-262 — the messages controller converts Nest refusals for oRPC", () => {
	const source = readFileSync(join(__dirname, "messages.controller.ts"), "utf8")

	it("imports the adapter", () => {
		expect(source).toContain(
			'import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"'
		)
	})

	it("wraps every service call that can refuse", () => {
		// `getFilterTerms` is synchronous and reads a cache; `runOrpcHandler` takes a
		// future, and a wrapper there would be a type error rather than a safeguard.
		const calls = [
			...source.matchAll(/return (?:runOrpcHandler\(\(\) =>\s*)?this\.service\.(\w+)/g),
		]
		const unwrapped = calls
			.filter(match => !match[0].includes("runOrpcHandler"))
			.map(match => match[1])

		expect(unwrapped).toEqual(["getFilterTerms"])
		expect(calls.length).toBeGreaterThan(5)
	})

	it("covers the route the mobile client opens a conversation with", () => {
		// `GET /messages/conversations/{id}` — a stale id from a notification deep link is
		// the case that surfaced this, and it must answer 404 rather than 500.
		const getMessages = source.slice(source.indexOf("async getMessages"))
		expect(getMessages.slice(0, 600)).toContain("runOrpcHandler")
	})
})
