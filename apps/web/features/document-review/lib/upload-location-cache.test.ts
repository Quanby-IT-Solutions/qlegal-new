import { afterEach, describe, expect, it } from "vitest"

import {
	clearUploadLocationVerification,
	hasFreshUploadLocationVerification,
	markUploadLocationVerified,
	UPLOAD_LOCATION_CACHE_TTL_MS,
} from "./upload-location-cache"

afterEach(() => clearUploadLocationVerification())

describe("upload location cache", () => {
	it("is a 10 minute window", () => {
		expect(UPLOAD_LOCATION_CACHE_TTL_MS).toBe(600_000)
	})

	it("hits within the window and misses at the boundary", () => {
		markUploadLocationVerified("u1", 1_000)
		expect(hasFreshUploadLocationVerification("u1", 1_000 + UPLOAD_LOCATION_CACHE_TTL_MS - 1)).toBe(
			true
		)
		expect(hasFreshUploadLocationVerification("u1", 1_000 + UPLOAD_LOCATION_CACHE_TTL_MS)).toBe(
			false
		)
	})

	it("is keyed by user", () => {
		markUploadLocationVerified("u1")
		expect(hasFreshUploadLocationVerification("u1")).toBe(true)
		expect(hasFreshUploadLocationVerification("u2")).toBe(false)
	})

	it("never stores for a missing user", () => {
		markUploadLocationVerified(null)
		markUploadLocationVerified(undefined)
		markUploadLocationVerified("")
		expect(hasFreshUploadLocationVerification(null)).toBe(false)
		expect(hasFreshUploadLocationVerification("")).toBe(false)
	})

	it("clears one user or all users", () => {
		markUploadLocationVerified("u1")
		markUploadLocationVerified("u2")
		clearUploadLocationVerification("u1")
		expect(hasFreshUploadLocationVerification("u1")).toBe(false)
		expect(hasFreshUploadLocationVerification("u2")).toBe(true)
		clearUploadLocationVerification()
		expect(hasFreshUploadLocationVerification("u2")).toBe(false)
	})
})
