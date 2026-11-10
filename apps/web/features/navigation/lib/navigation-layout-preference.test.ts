import { describe, expect, it } from "vitest"

import { isMessagesPath } from "./navigation-layout-preference"

describe("isMessagesPath", () => {
	it("treats secretary and sales messages like other account inboxes", () => {
		expect(isMessagesPath("/qchat")).toBe(true)
		expect(isMessagesPath("/messages")).toBe(true)
		expect(isMessagesPath("/admin/messages")).toBe(true)
		expect(isMessagesPath("/secretary/messages")).toBe(true)
		expect(isMessagesPath("/sales/messages")).toBe(true)
		expect(isMessagesPath("/secretary/requests")).toBe(false)
		expect(isMessagesPath("/sales/leads")).toBe(false)
	})
})
