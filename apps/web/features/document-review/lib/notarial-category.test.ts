import { describe, expect, it } from "vitest"

import {
	defaultTypeForNotarialCategory,
	notarialCategoryForType,
	optionsForNotarialCategory,
	signingModesAllowedForNotarialAct,
} from "./notarial-category"

describe("notarial-category", () => {
	it("maps act vs request categories", () => {
		expect(notarialCategoryForType("jurat")).toBe("act")
		expect(notarialCategoryForType("acknowledgment")).toBe("act")
		expect(notarialCategoryForType("copy_certification")).toBe("request")
		expect(notarialCategoryForType("inspection_request")).toBe("request")
		expect(notarialCategoryForType("reproduction_request")).toBe("request")
	})

	it("lists the filtered dropdown options per category", () => {
		expect(optionsForNotarialCategory("act").map(o => o.value)).toEqual([
			"acknowledgment",
			"jurat",
			"oath_affirmation",
			"signature_witnessing",
		])
		expect(optionsForNotarialCategory("request").map(o => o.value)).toEqual([
			"copy_certification",
			"inspection_request",
			"reproduction_request",
		])
		expect(defaultTypeForNotarialCategory("request")).toBe("copy_certification")
	})

	it("allows only Unsigned (live) for Jurat", () => {
		expect(signingModesAllowedForNotarialAct("jurat")).toEqual(["live"])
		expect(signingModesAllowedForNotarialAct("acknowledgment")).toEqual(["live", "pre_signed"])
	})
})
