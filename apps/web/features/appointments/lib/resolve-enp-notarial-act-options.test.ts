import { describe, expect, it } from "vitest"

import { resolveEnpNotarialActOptions } from "./resolve-enp-notarial-act-options"

describe("resolveEnpNotarialActOptions", () => {
	it("returns every act when the ENP has no directory specializations", () => {
		expect(resolveEnpNotarialActOptions([])).toEqual([
			"acknowledgment",
			"jurat",
			"oath_affirmation",
			"signature_witnessing",
			"copy_certification",
			"inspection_request",
			"reproduction_request",
		])
	})

	it("always includes signature witnessing even when older profiles omit it", () => {
		expect(
			resolveEnpNotarialActOptions(["acknowledgment", "jurat", "oath_affirmation"])
		).toEqual(["acknowledgment", "jurat", "oath_affirmation", "signature_witnessing"])
	})

	it("keeps a narrowed specialization list and still adds signature witnessing", () => {
		expect(resolveEnpNotarialActOptions(["acknowledgment", "jurat"])).toEqual([
			"acknowledgment",
			"jurat",
			"signature_witnessing",
		])
	})
})
