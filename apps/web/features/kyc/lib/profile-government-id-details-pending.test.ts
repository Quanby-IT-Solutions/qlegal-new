import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import {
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
	it("is pending when verified client has unknown kind and no ID type", () => {
		expect(isProfileGovernmentIdDetailsPending(baseProfile())).toBe(true)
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
})
