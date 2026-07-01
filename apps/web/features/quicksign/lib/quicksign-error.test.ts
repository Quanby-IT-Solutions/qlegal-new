import { describe, expect, it } from "vitest"

import { formatQuicksignProjectLabel, getQuicksignErrorDetails } from "./quicksign-error"

describe("getQuicksignErrorDetails", () => {
	it("extracts quicksign code and projectId from oRPC error payload", () => {
		const error = {
			message: "Project expired",
			data: {
				quicksign: {
					code: "DC_PROJECT_EXPIRED",
					projectId: "  abc-123-def  ",
				},
			},
		}

		expect(getQuicksignErrorDetails(error)).toEqual({
			message: "Project expired",
			code: "DC_PROJECT_EXPIRED",
			projectId: "abc-123-def",
		})
	})

	it("ignores blank projectId and missing quicksign block", () => {
		expect(getQuicksignErrorDetails(new Error("boom"), "fallback")).toEqual({
			message: "boom",
			code: null,
			projectId: null,
		})
	})

	it("uses fallback message for non-object errors", () => {
		expect(getQuicksignErrorDetails("nope", "try again")).toEqual({
			message: "try again",
			code: null,
			projectId: null,
		})
	})
})

describe("formatQuicksignProjectLabel", () => {
	it("formats the last 8 hex chars of a uuid as QS-XXXXXXXX", () => {
		expect(formatQuicksignProjectLabel("246b67bc-67cc-41cb-825c-49f457e26e16")).toBe("QS-57E26E16")
	})
})
