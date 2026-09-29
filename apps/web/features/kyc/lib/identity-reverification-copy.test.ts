import { describe, expect, it } from "vitest"

import {
	FLOW_UPGRADE_RENEWAL_BANNER_MESSAGE,
	FLOW_UPGRADE_RENEWAL_DESCRIPTION,
	FLOW_UPGRADE_RENEWAL_TITLE,
	identityExpiryRenewalTitle,
	identityRenewalCopy,
} from "./identity-reverification-copy"

describe("identityRenewalCopy", () => {
	it("uses new-flow copy when identity was reset for the new verification flow", () => {
		expect(
			identityRenewalCopy({
				identityReverifyReason: "flow_upgrade",
				identityVerificationValidityDays: 14,
			})
		).toEqual({
			title: FLOW_UPGRADE_RENEWAL_TITLE,
			description: FLOW_UPGRADE_RENEWAL_DESCRIPTION,
			bannerMessage: FLOW_UPGRADE_RENEWAL_BANNER_MESSAGE,
		})
	})

	it("falls back to validity-window copy without a reset reason", () => {
		const copy = identityRenewalCopy({
			identityReverifyReason: null,
			identityVerificationValidityDays: 30,
		})
		expect(copy.title).toBe(identityExpiryRenewalTitle(30))
		expect(copy.bannerMessage).toContain("30 days")
	})
})
