import { describe, expect, it } from "vitest"

import { resolveEnpNotarialActOptions } from "./resolve-enp-notarial-act-options"

describe("resolveEnpNotarialActOptions", () => {
	it("returns every act when the ENP has no directory specializations", () => {
		expect(resolveEnpNotarialActOptions([])).toEqual([
			"acknowledgment",
			"jurat",
			"oath_affirmation",
			"signature_witnessing",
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

describe("resolveEnpNotarialActOptions (RON-143)", () => {
	it("never offers CTC, inspection or reproduction, even when listed as a specialization", () => {
		expect(
			resolveEnpNotarialActOptions(["copy_certification", "inspection_request", "reproduction_request"])
		).toEqual(["signature_witnessing"])
	})
})
