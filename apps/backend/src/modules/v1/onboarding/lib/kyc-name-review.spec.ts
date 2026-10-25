import { db } from "@/common/database/database.client"

import {
	beginKycNameReview,
	buildConfirmedNamePersistence,
	isFirstIdentityVerification,
	settleKycNameCapture,
} from "./kyc-name-review"

jest.mock("@/common/database/database.client", () => ({
	db: { update: jest.fn() },
}))

jest.mock("@repo/db/schema", () => ({
	users: { id: "users.id" },
}))

describe("isFirstIdentityVerification", () => {
	it("is the first verification only when identity has never been verified or expired", () => {
		expect(
			isFirstIdentityVerification({
				identityVerifiedAt: null,
				identityLastExpiredAt: null,
			})
		).toBe(true)
		expect(
			isFirstIdentityVerification({
				identityVerifiedAt: null,
				identityLastExpiredAt: new Date("2026-01-01T00:00:00Z"),
			})
		).toBe(false)
		expect(
			isFirstIdentityVerification({
				identityVerifiedAt: new Date("2026-01-01T00:00:00Z"),
				identityLastExpiredAt: null,
			})
		).toBe(false)
	})
})

describe("kyc name review flags", () => {
	const set = jest.fn().mockReturnValue({
		where: jest.fn().mockResolvedValue(undefined),
	})

	beforeEach(() => {
		jest.clearAllMocks()
		;(db.update as jest.Mock).mockReturnValue({ set })
	})

	it("marks the first verification as needing a name review before the ID name is ready", async () => {
		const now = new Date("2026-10-25T00:00:00Z")
		await beginKycNameReview("u1", now)
		expect(set).toHaveBeenCalledWith({
			kycNameReviewRequired: true,
			kycNameCaptureSettled: false,
			updatedAt: now,
		})
	})

	it("settles name capture after the OCR attempt finishes", async () => {
		const now = new Date("2026-10-25T00:00:00Z")
		await settleKycNameCapture("u1", now)
		expect(set).toHaveBeenCalledWith({
			kycNameCaptureSettled: true,
			updatedAt: now,
		})
	})
})

describe("buildConfirmedNamePersistence", () => {
	const now = new Date("2026-10-25T00:00:00Z")
	const parts = {
		firstName: "Jane",
		middleName: "Marie",
		lastName: "Doe",
		suffix: null,
	}

	it("writes the corrected name onto the user, canonical name, and both profiles and clears the review", () => {
		expect(
			buildConfirmedNamePersistence({
				now,
				reviewRequired: true,
				displayName: "Jane Marie Doe",
				parts,
				enpSuffix: "Jr.",
			})
		).toEqual({
			user: {
				name: "Jane Marie Doe",
				updatedAt: now,
				kycNameReviewRequired: false,
				kycNameCaptureSettled: true,
			},
			identity: {
				firstName: "Jane",
				middleName: "Marie",
				lastName: "Doe",
				suffix: null,
				source: "user_entered",
				updatedAt: now,
			},
			client: {
				firstName: "Jane",
				middleName: "Marie",
				lastName: "Doe",
				updatedAt: now,
			},
			enp: {
				firstName: "Jane",
				middleName: "Marie",
				lastName: "Doe",
				suffix: "Jr.",
				updatedAt: now,
			},
		})
	})

	it("leaves the review flag alone when this save is not confirming a KYC name", () => {
		expect(
			buildConfirmedNamePersistence({
				now,
				reviewRequired: false,
				displayName: "Jane Marie Doe",
				parts,
				enpSuffix: null,
			}).user
		).toEqual({
			name: "Jane Marie Doe",
			updatedAt: now,
		})
	})
})
