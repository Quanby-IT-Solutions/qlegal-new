import { describe, expect, it } from "vitest"

import { shouldCollapseClientSidebar } from "./client-sidebar-collapse"

describe("shouldCollapseClientSidebar", () => {
	it("keeps the mobile drawer below 768px", () => {
		expect(shouldCollapseClientSidebar(375)).toBe(false)
		expect(shouldCollapseClientSidebar(767)).toBe(false)
	})

	it("icon-collapses at the 1024px breakpoint and the rest of the laptop band", () => {
		expect(shouldCollapseClientSidebar(768)).toBe(true)
		expect(shouldCollapseClientSidebar(1024)).toBe(true)
		expect(shouldCollapseClientSidebar(1279)).toBe(true)
	})

	it("stays expanded from the xl breakpoint up", () => {
		expect(shouldCollapseClientSidebar(1280)).toBe(false)
		expect(shouldCollapseClientSidebar(1440)).toBe(false)
	})
})
