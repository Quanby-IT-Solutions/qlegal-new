import { describe, expect, it } from "vitest"

import { isUploadLocationVerificationRequiredError } from "./upload-location-error"

const CODE = "UPLOAD_LOCATION_VERIFICATION_REQUIRED"

describe("isUploadLocationVerificationRequiredError", () => {
	it.each([
		["top-level code", { code: CODE }],
		["data.code", { code: "FORBIDDEN", data: { code: CODE } }],
		["body.error.data.code", { body: { error: { data: { code: CODE } } } }],
		["data.body.error.code", { data: { body: { error: { code: CODE } } } }],
		["cause", { cause: { data: { code: CODE } } }],
		[
			"message fallback",
			{
				code: "FORBIDDEN",
				message: "Please verify your location again to submit this request.",
			},
		],
	])("detects %s", (_label, error) => {
		expect(isUploadLocationVerificationRequiredError(error)).toBe(true)
	})

	it.each([
		["null", null],
		["a string", "UPLOAD_LOCATION_VERIFICATION_REQUIRED"],
		["another forbidden", { code: "FORBIDDEN", data: { code: "MESSAGE_BLOCKED" } }],
		["an unrelated error", new Error("Could not submit your upload")],
		[
			"the same message under another code",
			{ code: "BAD_REQUEST", message: "Please verify your location again to submit this request." },
		],
	])("ignores %s", (_label, error) => {
		expect(isUploadLocationVerificationRequiredError(error)).toBe(false)
	})

	it("does not recurse forever on cycles", () => {
		const loop: Record<string, unknown> = {}
		loop.data = loop
		expect(isUploadLocationVerificationRequiredError(loop)).toBe(false)
	})
})
