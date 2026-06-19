import { describe, expect, it } from "vitest"

import { notarialAttestationTextFor } from "./notarial-attestation-texts.js"

describe("notarialAttestationTextFor", () => {
	it("returns pre-signed acknowledgment text for principal and witness across channels", () => {
		for (const sessionMode of ["in_person", "remote"] as const) {
			expect(
				notarialAttestationTextFor({
					notarizationType: "acknowledgment",
					sessionMode,
					role: "principal",
					signingMode: "pre_signed",
				})
			).toContain("signature appearing on this electronic document is my own")

			expect(
				notarialAttestationTextFor({
					notarizationType: "acknowledgment",
					sessionMode,
					role: "witness",
					signingMode: "pre_signed",
				})
			).toContain("voluntarily affixed it as a witness")
		}
	})

	it("has no pre-signed acknowledgment text for the ENP", () => {
		expect(
			notarialAttestationTextFor({
				notarizationType: "acknowledgment",
				sessionMode: "in_person",
				role: "enp",
				signingMode: "pre_signed",
			})
		).toBeNull()
	})

	it("returns pre-signed oath or affirmation text for ENP and principal", () => {
		expect(
			notarialAttestationTextFor({
				notarizationType: "oath_affirmation",
				sessionMode: "in_person",
				role: "enp",
				signingMode: "pre_signed",
			})
		).toContain("confirmed that the electronic signature appearing")

		expect(
			notarialAttestationTextFor({
				notarizationType: "oath_affirmation",
				sessionMode: "remote",
				role: "principal",
				signingMode: "pre_signed",
			})
		).toContain("electronic signature appearing on this electronic document is my own")
	})

	it("returns null for pre-signed jurat and signature witnessing", () => {
		expect(
			notarialAttestationTextFor({
				notarizationType: "jurat",
				sessionMode: "in_person",
				role: "principal",
				signingMode: "pre_signed",
			})
		).toBeNull()

		expect(
			notarialAttestationTextFor({
				notarizationType: "signature_witnessing",
				sessionMode: "in_person",
				role: "principal",
				signingMode: "pre_signed",
			})
		).toBeNull()
	})

	it("keeps live attestation paths available", () => {
		expect(
			notarialAttestationTextFor({
				notarizationType: "acknowledgment",
				sessionMode: "in_person",
				role: "enp",
				signingMode: "live",
			})
		).toContain("personally appeared before me")

		expect(
			notarialAttestationTextFor({
				notarizationType: "jurat",
				sessionMode: "remote",
				role: "principal",
				signingMode: "live",
			})
		).toContain("solemnly swear")
	})
})
