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

	it("prefers Nest error.message nested under OpenAPI malformed data.body", () => {
		expect(
			getOrpcMutationErrorMessage({
				message: "Internal server error",
				data: {
					body: {
						success: false,
						error: { message: "Failed query: select from session_rooms" },
					},
				},
			})
		).toBe("Failed query: select from session_rooms")
	})

	it("skips oRPC openapi parse noise and surfaces Nest HyperVerge errors", () => {
		expect(
			getOrpcMutationErrorMessage({
				message: "Cannot parse response body, please check the response body and content-type.",
				data: {
					body: {
						success: false,
						error: {
							message:
								"HyperVerge rate limit exceeded while starting liveness. Wait about a minute, then try again.",
						},
					},
				},
			})
		).toBe(
			"HyperVerge rate limit exceeded while starting liveness. Wait about a minute, then try again."
		)
	})

	it("surfaces structured validation issues instead of generic invalid input", () => {
		expect(
			getOrpcMutationErrorMessage({
				message: "Invalid input",
				data: {
					body: {
						error: {
							issues: [
								{
									path: ["lineItems", 0, "feeRemarks"],
									message: "Enter remarks when the fee is ₱0.",
								},
							],
						},
					},
				},
			})
		).toBe("Document 1 fee remarks: Enter remarks when the fee is ₱0.")
	})

	it("names consultation fields in validation errors", () => {
		expect(
			getOrpcMutationErrorMessage({
				message: "Input validation failed",
				data: {
					body: { issues: [{ path: ["consultationScheduledAt"], message: "Choose a time" }] },
				},
			})
		).toBe("Meeting time: Choose a time")
	})

	it("surfaces a nested consultation slot conflict from Nest OpenAPI bodies", () => {
		expect(
			getOrpcMutationErrorMessage({
				message: "Internal server error",
				data: {
					body: {
						success: false,
						error: {
							message:
								"The selected time slot is no longer available. Please select a different schedule.",
						},
					},
				},
			})
		).toBe(
			"The selected time slot is no longer available. Please select a different schedule."
		)
	})
})
