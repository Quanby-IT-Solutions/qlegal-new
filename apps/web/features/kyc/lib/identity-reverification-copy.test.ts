import { describe, expect, it } from "vitest"

import {
	FLOW_UPGRADE_RENEWAL_BANNER_MESSAGE,
	FLOW_UPGRADE_RENEWAL_DESCRIPTION,
	FLOW_UPGRADE_RENEWAL_TITLE,
	IDENTITY_DUPLICATE_BLOCKED_TITLE,
	IDENTITY_RENEWAL_BANNER_MESSAGE,
	IDENTITY_RENEWAL_DESCRIPTION,
	IDENTITY_RENEWAL_TITLE,
	identityRenewalCopy,
	identityReverificationBadgeLabel,
	isKycAlreadyVerifiedMessage,
	isKycAwaitingReviewMessage,
	isKycDuplicateIdentityMessage,
	KYC_ALREADY_VERIFIED_MESSAGE,
	KYC_AWAITING_REVIEW_MESSAGE,
	KYC_DUPLICATE_IDENTITY_MESSAGE,
} from "./identity-reverification-copy"

describe("isKycAwaitingReviewMessage", () => {
	it("matches the start-attempt conflict so the card can show in progress", () => {
		expect(isKycAwaitingReviewMessage(KYC_AWAITING_REVIEW_MESSAGE)).toBe(true)
		expect(isKycAwaitingReviewMessage("Could not start verification")).toBe(false)
	})
})

describe("isKycAlreadyVerifiedMessage", () => {
	it("matches the start-attempt conflict so the UI can heal stale Not started status", () => {
		expect(isKycAlreadyVerifiedMessage(KYC_ALREADY_VERIFIED_MESSAGE)).toBe(true)
		expect(isKycAlreadyVerifiedMessage(KYC_AWAITING_REVIEW_MESSAGE)).toBe(false)
		expect(isKycAlreadyVerifiedMessage("Could not start verification")).toBe(false)
	})
})

describe("isKycDuplicateIdentityMessage", () => {
	it("matches the start-attempt conflict so the UI can show Identity already registered", () => {
		expect(KYC_DUPLICATE_IDENTITY_MESSAGE).toBe(IDENTITY_DUPLICATE_BLOCKED_TITLE)
		expect(isKycDuplicateIdentityMessage(KYC_DUPLICATE_IDENTITY_MESSAGE)).toBe(true)
		expect(isKycDuplicateIdentityMessage(KYC_ALREADY_VERIFIED_MESSAGE)).toBe(false)
		expect(isKycDuplicateIdentityMessage("Could not start verification")).toBe(false)
	})
})

describe("identityRenewalCopy", () => {
	it("uses new-flow copy when identity was reset for the new verification flow", () => {
		expect(identityRenewalCopy({ identityReverifyReason: "flow_upgrade" })).toEqual({
			title: FLOW_UPGRADE_RENEWAL_TITLE,
			description: FLOW_UPGRADE_RENEWAL_DESCRIPTION,
			bannerMessage: FLOW_UPGRADE_RENEWAL_BANNER_MESSAGE,
		})
	})

	it("falls back to generic renewal copy without a reset reason", () => {
		expect(identityRenewalCopy({ identityReverifyReason: null })).toEqual({
			title: IDENTITY_RENEWAL_TITLE,
			description: IDENTITY_RENEWAL_DESCRIPTION,
			bannerMessage: IDENTITY_RENEWAL_BANNER_MESSAGE,
		})
	})

	it("never mentions a day-based reverification period", () => {
		for (const reason of ["flow_upgrade", null] as const) {
			const copy = identityRenewalCopy({ identityReverifyReason: reason })
			for (const text of Object.values(copy)) {
				expect(text).not.toMatch(/\bdays?\b/i)
			}
		}
	})
})

describe("identityReverificationBadgeLabel", () => {
	it("labels face authentication for dedupe-enrolled users", () => {
		expect(identityReverificationBadgeLabel({ identityDedupeEnrolled: true })).toBe(
			"Face authentication enabled"
		)
	})

	it("returns null for users not enrolled in face dedupe", () => {
		expect(identityReverificationBadgeLabel({ identityDedupeEnrolled: false })).toBeNull()
	})
})
