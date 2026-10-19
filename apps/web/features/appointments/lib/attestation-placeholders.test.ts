import { describe, expect, it } from "vitest"

import {
	customPlaceholderFromName,
	customPlaceholderFromToken,
	insertAttestationPlaceholder,
	removeAttestationPlaceholder,
	tokensInAttestationContent,
} from "./attestation-placeholders"

describe("attestation placeholders", () => {
	it("normalizes custom names into reusable tokens", () => {
		expect(customPlaceholderFromName("  Person or Entity Represented ")).toMatchObject({
			label: "Person or Entity Represented",
			token: "{{PERSON_OR_ENTITY_REPRESENTED}}",
		})
	})

	it("reconstructs saved custom placeholders from template content", () => {
		expect(customPlaceholderFromToken("{{HEARING_LOCATION}}"))?.toMatchObject({
			label: "Hearing Location",
			token: "{{HEARING_LOCATION}}",
		})
	})

	it("inserts at the selected cursor range", () => {
		expect(insertAttestationPlaceholder("BEFORE ME", "{{DATE}}", 7, 7)).toEqual({
			value: "BEFORE {{DATE}}ME",
			cursor: 15,
		})
	})

	it("finds unique tokens and removes a custom token", () => {
		const content = "{{DATE}} {{DATE}} {{CAPACITY}}"
		expect(tokensInAttestationContent(content)).toEqual(["{{DATE}}", "{{CAPACITY}}"])
		expect(removeAttestationPlaceholder(content, "{{CAPACITY}}")).toBe("{{DATE}} {{DATE}} ")
	})
})
