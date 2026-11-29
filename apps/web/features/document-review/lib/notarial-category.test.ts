import { describe, expect, it } from "vitest"

import {
	defaultTypeForNotarialCategory,
	NOTARIAL_ACT_TYPE_OPTIONS,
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
			"inspection_request",
			"reproduction_request",
		])
		expect(defaultTypeForNotarialCategory("request")).toBe("inspection_request")
	})

	it("never offers a Certified True Copy on a blank upload (RON-127)", () => {
		const offered = [
			...optionsForNotarialCategory("act"),
			...optionsForNotarialCategory("request"),
		].map(o => o.value as string)
		expect(offered).not.toContain("copy_certification")
	})

	it("allows only Unsigned (live) for Jurat", () => {
		expect(signingModesAllowedForNotarialAct("jurat")).toEqual(["live"])
		expect(signingModesAllowedForNotarialAct("acknowledgment")).toEqual(["live", "pre_signed"])
	})
})

describe("NotarialCategoryField (RON-143)", () => {
	it("offers only the four notarial acts for new work", () => {
		expect(NOTARIAL_ACT_TYPE_OPTIONS.map(o => o.value)).toEqual([
			"acknowledgment",
			"jurat",
			"oath_affirmation",
			"signature_witnessing",
		])
	})
})
