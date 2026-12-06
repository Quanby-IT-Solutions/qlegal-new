import { describe, expect, it } from "vitest"

import { JUANNOTARYO_BRAND } from "@/features/juannotaryo/lib/channel-brand"

import { PRC_BRAND } from "./prc-brand"

describe("PRC_BRAND", () => {
	it("tags sign-ups with the prc channel and scopes to its own stylesheet", () => {
		expect(PRC_BRAND.signupChannel).toBe("prc")
		expect(PRC_BRAND.rootClassName).toBe("prc-site")
		expect(PRC_BRAND.rootClassName).not.toBe(JUANNOTARYO_BRAND.rootClassName)
		expect(PRC_BRAND.notariophOnly).toBe(true)
		expect(JUANNOTARYO_BRAND.notariophOnly).toBeFalsy()
	})

	it("keeps the two-tone name in step with the display name", () => {
		expect(`${PRC_BRAND.nameLead}${PRC_BRAND.nameAccent}`).toBe(PRC_BRAND.name)
		expect(`${JUANNOTARYO_BRAND.nameLead}${JUANNOTARYO_BRAND.nameAccent}`).toBe(
			JUANNOTARYO_BRAND.name
		)
	})

	it("serves its own artwork from public/prc, sharing only the NotarioPH logo", () => {
		const { notarioph, ...own } = PRC_BRAND.assets
		for (const asset of Object.values(own)) expect(asset.src).toMatch(/^\/prc\//)
		expect(notarioph).toBe(JUANNOTARYO_BRAND.assets.notarioph)
	})
})
