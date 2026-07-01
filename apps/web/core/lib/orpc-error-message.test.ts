import { describe, expect, it } from "vitest"

import { getOrpcMutationErrorMessage } from "./orpc-error-message"

describe("getOrpcMutationErrorMessage", () => {
	it("returns Error.message when present", () => {
		expect(getOrpcMutationErrorMessage(new Error("Network failed"))).toBe("Network failed")
	})

	it("returns fallback for empty Error message", () => {
		expect(getOrpcMutationErrorMessage(new Error("   "), "fallback")).toBe("fallback")
	})

	it("reads message from plain object", () => {
		expect(getOrpcMutationErrorMessage({ message: "  Bad request  " })).toBe("Bad request")
	})

	it("reads message from data.message", () => {
		expect(getOrpcMutationErrorMessage({ data: { message: "Validation failed" } })).toBe(
			"Validation failed"
		)
	})

	it("reads message from body.message", () => {
		expect(getOrpcMutationErrorMessage({ body: { message: "Conflict" } })).toBe("Conflict")
	})

	it("returns fallback for unknown shapes", () => {
		expect(getOrpcMutationErrorMessage(null, "default")).toBe("default")
		expect(getOrpcMutationErrorMessage({ code: 500 }, "default")).toBe("default")
	})
})
