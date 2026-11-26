import { describe, expect, it } from "vitest"

import {
	DEFAULT_PROFILE_TAB,
	getProfileTabsForRole,
	profileAnchorForFocus,
	resolveProfileTab,
	tabForProfileAnchor,
} from "./profile-tabs"

describe("getProfileTabsForRole", () => {
	it("gives clients only Overview and Your Details", () => {
		expect(getProfileTabsForRole("client")).toEqual(["overview", "your-details"])
		expect(getProfileTabsForRole("client", { includeSignature: true })).toEqual([
			"overview",
			"your-details",
		])
	})

	it("gives lawyers the five requested tabs", () => {
		expect(getProfileTabsForRole("lawyer")).toEqual([
			"overview",
			"practice-readiness",
			"your-details",
			"client-feedback",
			"consultation-booking",
		])
	})

	it("adds Notarial Act and Signature for ENP accounts when the signature section exists", () => {
		expect(getProfileTabsForRole("enp")).toEqual([
			"overview",
			"practice-readiness",
			"your-details",
			"client-feedback",
			"consultation-booking",
			"notarial-act",
		])
		expect(getProfileTabsForRole("enp", { includeSignature: true })).toEqual([
			"overview",
			"practice-readiness",
			"your-details",
			"client-feedback",
			"consultation-booking",
			"notarial-act",
			"signature",
		])
	})
})

describe("resolveProfileTab", () => {
	const clientTabs = getProfileTabsForRole("client")
	const lawyerTabs = getProfileTabsForRole("lawyer")
	const enpTabs = getProfileTabsForRole("enp", { includeSignature: true })

	it("defaults to Overview when tab is missing or invalid", () => {
		expect(resolveProfileTab({ tabParam: null, allowedTabs: clientTabs })).toBe(DEFAULT_PROFILE_TAB)
		expect(resolveProfileTab({ tabParam: "nope", allowedTabs: lawyerTabs })).toBe("overview")
		expect(resolveProfileTab({ tabParam: "signature", allowedTabs: lawyerTabs })).toBe("overview")
	})

	it("falls back to Overview for tabs the account is not allowed to see", () => {
		expect(resolveProfileTab({ tabParam: "practice-readiness", allowedTabs: clientTabs })).toBe(
			"overview"
		)
		expect(resolveProfileTab({ tabParam: "client-feedback", allowedTabs: clientTabs })).toBe(
			"overview"
		)
		expect(resolveProfileTab({ tabParam: "consultation-booking", allowedTabs: clientTabs })).toBe(
			"overview"
		)
		expect(resolveProfileTab({ tabParam: "notarial-act", allowedTabs: clientTabs })).toBe(
			"overview"
		)
	})

	it("keeps a valid tab for the role", () => {
		expect(resolveProfileTab({ tabParam: "your-details", allowedTabs: clientTabs })).toBe(
			"your-details"
		)
		expect(resolveProfileTab({ tabParam: "consultation-booking", allowedTabs: lawyerTabs })).toBe(
			"consultation-booking"
		)
		expect(resolveProfileTab({ tabParam: "signature", allowedTabs: enpTabs })).toBe("signature")
	})

	it("lets focus choose the tab that contains the target, even when tab disagrees", () => {
		expect(
			resolveProfileTab({
				tabParam: "overview",
				focusParam: "kyc",
				allowedTabs: enpTabs,
			})
		).toBe("practice-readiness")
		expect(
			resolveProfileTab({
				tabParam: "overview",
				focusParam: "notarial",
				allowedTabs: lawyerTabs,
			})
		).toBe("your-details")
		expect(
			resolveProfileTab({
				tabParam: "practice-readiness",
				focusParam: "attestation",
				allowedTabs: enpTabs,
			})
		).toBe("notarial-act")
		expect(
			resolveProfileTab({
				tabParam: "your-details",
				focusParam: "tokens",
				allowedTabs: enpTabs,
			})
		).toBe("overview")
		expect(
			resolveProfileTab({
				tabParam: "your-details",
				focusParam: "wallet",
				allowedTabs: clientTabs,
			})
		).toBe("overview")
	})

	it("maps client identity focus targets to Your Details and hides ENP-only focus tabs", () => {
		expect(
			resolveProfileTab({
				tabParam: "overview",
				focusParam: "kyc",
				allowedTabs: clientTabs,
			})
		).toBe("your-details")
		expect(
			resolveProfileTab({
				tabParam: "your-details",
				focusParam: "attestation",
				allowedTabs: clientTabs,
			})
		).toBe("overview")
	})

	it("infers the tab from a hash when focus is absent", () => {
		expect(
			resolveProfileTab({
				tabParam: "overview",
				hash: "#profile-attestation-text",
				allowedTabs: enpTabs,
			})
		).toBe("notarial-act")
		expect(
			resolveProfileTab({
				tabParam: null,
				hash: "#profile-kyc-verification",
				allowedTabs: clientTabs,
			})
		).toBe("your-details")
	})
})

describe("profileAnchorForFocus and tabForProfileAnchor", () => {
	it("maps known focus values to their section ids", () => {
		expect(profileAnchorForFocus("kyc")).toBe("profile-kyc-verification")
		expect(profileAnchorForFocus("wallet")).toBe("profile-wallet")
		expect(profileAnchorForFocus("unknown")).toBeNull()
	})

	it("maps tour anchors onto the matching ENP tab", () => {
		const enpTabs = getProfileTabsForRole("enp", { includeSignature: true })
		expect(tabForProfileAnchor("tour-profile-personal", enpTabs)).toBe("your-details")
		expect(tabForProfileAnchor("tour-profile-client-reviews", enpTabs)).toBe("client-feedback")
		expect(tabForProfileAnchor("tour-profile-schedule-availability", enpTabs)).toBe(
			"consultation-booking"
		)
		expect(tabForProfileAnchor("enp-profile-signature", enpTabs)).toBe("signature")
	})
})
