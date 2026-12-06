import { describe, expect, it } from "vitest"

import { JUANNOTARYO_BRAND } from "@/features/juannotaryo/lib/channel-brand"

import { DFA_BRAND } from "./dfa-brand"

describe("DFA_BRAND", () => {
	it("tags sign-ups with the dfa channel and scopes to its own stylesheet", () => {
		expect(DFA_BRAND.signupChannel).toBe("dfa")
		expect(DFA_BRAND.rootClassName).toBe("dfa-site")
		expect(DFA_BRAND.rootClassName).not.toBe(JUANNOTARYO_BRAND.rootClassName)
		expect(DFA_BRAND.notariophOnly).toBe(true)
		expect(JUANNOTARYO_BRAND.notariophOnly).toBeFalsy()
	})

	it("keeps the two-tone name in step with the display name", () => {
		expect(`${DFA_BRAND.nameLead}${DFA_BRAND.nameAccent}`).toBe(DFA_BRAND.name)
		expect(`${JUANNOTARYO_BRAND.nameLead}${JUANNOTARYO_BRAND.nameAccent}`).toBe(
			JUANNOTARYO_BRAND.name
		)
	})

	it("serves its own artwork from public/dfa, sharing only the NotarioPH logo", () => {
		const { notarioph, ...own } = DFA_BRAND.assets
		for (const asset of Object.values(own)) expect(asset.src).toMatch(/^\/dfa\//)
		expect(notarioph).toBe(JUANNOTARYO_BRAND.assets.notarioph)
	})
})
