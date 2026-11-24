import { describe, expect, it } from "vitest"

import { LEGAL_TEMPLATES } from "@/features/legal-templates/types"

describe("LEGAL_TEMPLATES", () => {
	it("lists each template once", () => {
		// A merge once kept two copies of the land and motor-vehicle deeds, so the hub counted
		// 5 templates while showing 3.
		const ids = LEGAL_TEMPLATES.map(template => template.id)
		expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([])
	})

	it("files every template under a notarial act", () => {
		expect(LEGAL_TEMPLATES.filter(template => !template.notarialAct)).toEqual([])
	})
})
