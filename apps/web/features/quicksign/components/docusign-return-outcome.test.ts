import { describe, expect, it } from "vitest"

import { docusignReturnSucceeded } from "./docusign-embedded-return-client"

describe("docusignReturnSucceeded", () => {
	describe("signing", () => {
		it("succeeds only on signing_complete", () => {
			expect(docusignReturnSucceeded("sign", "signing_complete")).toBe(true)
		})

		it("fails on ttl_expired — the case that falsely reported a recorded signature", () => {
			expect(docusignReturnSucceeded("sign", "ttl_expired")).toBe(false)
		})

		it.each(["cancel", "decline", "session_timeout", "exception", "id_check_failed", "viewing_complete"])(
			"fails on %s",
			e => expect(docusignReturnSucceeded("sign", e)).toBe(false)
		)
	})

	describe("plotting", () => {
		it("succeeds on Send, which is what actually ships the envelope", () => {
			expect(docusignReturnSucceeded("plot", "Send")).toBe(true)
			expect(docusignReturnSucceeded("plot", "send")).toBe(true)
		})

		it.each(["Save", "Cancel", "Discard", "SessionEnd"])("fails on %s", e =>
			expect(docusignReturnSucceeded("plot", e)).toBe(false)
		)

		it("does not treat signing_complete as a successful plot", () => {
			expect(docusignReturnSucceeded("plot", "signing_complete")).toBe(false)
		})
	})

	it("treats a missing event as success, for return URLs that carry none", () => {
		expect(docusignReturnSucceeded("sign", null)).toBe(true)
		expect(docusignReturnSucceeded("plot", "")).toBe(true)
		expect(docusignReturnSucceeded("sign", "   ")).toBe(true)
	})
})
