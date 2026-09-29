import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import {
	isGovernmentIdOcrReady,
	isProfileGovernmentIdDetailsPending,
	pollProfileAfterKycSuccess,
} from "@/features/kyc/lib/profile-government-id-details-pending"

function baseProfile(overrides: Partial<UserProfile> = {}): UserProfile {
	return {
		id: "u1",
		email: "a@example.com",
		emailVerified: true,
		name: "Test User",
		firstName: "Test",
		middleName: "",
		lastName: "User",
		role: "client",
		identityStatus: "verified",
		governmentIdType: null,
		governmentIdExpiryKind: "unknown",
		governmentIdExpiry: null,
		governmentIdValidation: null,
		...overrides,
	} as UserProfile
}

describe("isProfileGovernmentIdDetailsPending", () => {
	it("is not pending for default unknown with no ID type (avoids infinite loading)", () => {
		expect(isProfileGovernmentIdDetailsPending(baseProfile())).toBe(false)
	})

	it("is pending when verified client has null kind and no ID type", () => {
		expect(isProfileGovernmentIdDetailsPending(baseProfile({ governmentIdExpiryKind: null }))).toBe(
			true
		)
	})

	it("is not pending when ID type is populated", () => {
		expect(
			isProfileGovernmentIdDetailsPending(
				baseProfile({ governmentIdType: "Philippine National ID" })
			)
		).toBe(false)
	})

	it("is not pending when expiry kind is none", () => {
		expect(
			isProfileGovernmentIdDetailsPending(
				baseProfile({ governmentIdExpiryKind: "none", governmentIdType: "Philippine National ID" })
			)
		).toBe(false)
	})

	it("is not pending for non client/enp roles", () => {
		expect(
			isProfileGovernmentIdDetailsPending(
				baseProfile({ role: "admin", identityStatus: "verified" })
			)
		).toBe(false)
	})
})

describe("isGovernmentIdOcrReady", () => {
	it("is not ready for default unknown with no type", () => {
		expect(isGovernmentIdOcrReady(baseProfile())).toBe(false)
	})

	it("is ready when ID type is populated", () => {
		expect(
			isGovernmentIdOcrReady(baseProfile({ governmentIdType: "Philippine National ID" }))
		).toBe(true)
	})

	it("is ready when expiry kind is dated", () => {
		expect(
			isGovernmentIdOcrReady(
				baseProfile({
					governmentIdExpiryKind: "dated",
					governmentIdExpiry: "2030-01-01",
				})
			)
		).toBe(true)
	})
})

describe("pollProfileAfterKycSuccess", () => {
	it("stops when government ID details become available", async () => {
		let calls = 0
		const profile = baseProfile({
			governmentIdType: "Philippine National ID",
			governmentIdExpiryKind: "none",
		})

		const result = await pollProfileAfterKycSuccess(
			async () => {
				calls += 1
				if (calls < 3) {
					return { data: baseProfile() }
				}
				return { data: profile }
			},
			{ maxAttempts: 5, intervalMs: 1 }
		)

		expect(calls).toBe(3)
		expect(result).toEqual(profile)
	})

	it("stops as soon as the identity is blocked as a duplicate", async () => {
		let calls = 0
		const blocked = baseProfile({ identityReviewReason: "dedupe_match" })

		const result = await pollProfileAfterKycSuccess(
			async () => {
				calls += 1
				return { data: calls < 2 ? baseProfile() : blocked }
			},
			{ maxAttempts: 5, intervalMs: 1 }
		)

		expect(calls).toBe(2)
		expect(result).toEqual(blocked)
	})
})
