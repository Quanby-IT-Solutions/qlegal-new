import { describe, expect, it } from "vitest"

import { isUnauthorizedQueryError } from "./is-unauthorized-query-error"

describe("isUnauthorizedQueryError", () => {
	it("detects status / statusCode", () => {
		expect(isUnauthorizedQueryError({ status: 401 })).toBe(true)
		expect(isUnauthorizedQueryError({ statusCode: 403 })).toBe(true)
		expect(isUnauthorizedQueryError({ status: 500 })).toBe(false)
	})

	it("detects oRPC codes and Unauthorized messages", () => {
		expect(isUnauthorizedQueryError({ code: "UNAUTHORIZED" })).toBe(true)
		expect(isUnauthorizedQueryError({ message: "Unauthorized" })).toBe(true)
		expect(isUnauthorizedQueryError({ message: "Network error" })).toBe(false)
	})
})
