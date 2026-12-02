import { describe, expect, it } from "vitest"

import { signingUiTypeFromApiField } from "./signing-field-ui-type"

describe("signingUiTypeFromApiField", () => {
	it("maps core API types", () => {
		expect(signingUiTypeFromApiField({ type: "signature", label: null })).toBe("SIGNATURE")
		expect(signingUiTypeFromApiField({ type: "initials", label: "Initial 1" })).toBe("INITIAL")
		expect(signingUiTypeFromApiField({ type: "date", label: "Date" })).toBe("DATE")
	})

	it("recovers Name vs Text vs Email from the placement label", () => {
		expect(signingUiTypeFromApiField({ type: "text", label: "Name" })).toBe("NAME")
		expect(signingUiTypeFromApiField({ type: "text", label: "Name 2" })).toBe("NAME")
		expect(signingUiTypeFromApiField({ type: "text", label: "Text" })).toBe("TEXT")
		expect(signingUiTypeFromApiField({ type: "text", label: "Text 3" })).toBe("TEXT")
		expect(signingUiTypeFromApiField({ type: "text", label: "Email 1" })).toBe("EMAIL")
		expect(signingUiTypeFromApiField({ type: "text", label: "Custom clause" })).toBe("TEXT")
	})
})
