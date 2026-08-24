import { describe, expect, it } from "vitest"

import { isMessagesPath } from "./navigation-layout-preference"

describe("isMessagesPath", () => {
	it("treats secretary messages like other account inboxes", () => {
		expect(isMessagesPath("/messages")).toBe(true)
		expect(isMessagesPath("/admin/messages")).toBe(true)
		expect(isMessagesPath("/secretary/messages")).toBe(true)
		expect(isMessagesPath("/secretary/requests")).toBe(false)
	})
})
