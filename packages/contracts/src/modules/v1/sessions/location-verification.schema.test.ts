import { describe, expect, it } from "vitest"

import { locationVerificationContract } from "./location-verification.contract"
import {
	UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE,
	UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE,
	VerifyLocationInputSchema,
	VerifyUploadLocationInputSchema,
} from "./location-verification.schema"

const MANILA = { latitude: 14.5995, longitude: 120.9842, accuracyMeters: 25 }

describe("VerifyUploadLocationInputSchema", () => {
	it("needs no appointmentId (an upload has no appointment yet)", () => {
		expect(VerifyUploadLocationInputSchema.safeParse(MANILA).success).toBe(true)
	})

	it("keeps the same coordinate bounds and optional browser IP as the lobby input", () => {
		expect(
			VerifyUploadLocationInputSchema.safeParse({ ...MANILA, browserPublicIp: "175.176.30.40" })
				.success
		).toBe(true)
		expect(VerifyUploadLocationInputSchema.safeParse({ ...MANILA, latitude: 91 }).success).toBe(
			false
		)
		expect(VerifyUploadLocationInputSchema.safeParse({ ...MANILA, longitude: -181 }).success).toBe(
			false
		)
	})

	it("leaves the lobby input unchanged: appointmentId is still required there", () => {
		expect(VerifyLocationInputSchema.safeParse(MANILA).success).toBe(false)
		expect(
			VerifyLocationInputSchema.safeParse({
				...MANILA,
				appointmentId: "7b9d8f0e-1c2a-4d3b-8e4f-5a6b7c8d9e0f",
			}).success
		).toBe(true)
	})
})

describe("upload location verify route", () => {
	it("lives outside /sessions so the partner delegation wildcard cannot reach it", () => {
		const route = locationVerificationContract.verifyUploadLocation["~orpc"].route
		expect(route.method).toBe("POST")
		expect(route.path).toBe("/upload-location/verify")
		expect(route.path?.startsWith("/sessions")).toBe(false)
	})
})

describe("upload location rejection constants", () => {
	it("exposes the stable code and the user-facing message", () => {
		expect(UPLOAD_LOCATION_VERIFICATION_REQUIRED_CODE).toBe("UPLOAD_LOCATION_VERIFICATION_REQUIRED")
		expect(UPLOAD_LOCATION_VERIFICATION_REQUIRED_MESSAGE).toBe(
			"Please verify your location again to submit this request."
		)
	})
})
