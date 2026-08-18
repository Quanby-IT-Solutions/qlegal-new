import { describe, expect, it } from "vitest"

import {
	ENB_SIGNATURE_ACK_TEXT,
	enbSignatureAckTextFor,
	normalizeNotarialAcknowledgmentText,
	notarialActAttestationHeading,
	notarialAttestationChannel,
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	resolveNotarialAttestationText,
	witnessAttestationApplies,
} from "./notarial-attestation-texts.js"

describe("notarialAttestationChannel", () => {
	it("maps in-person sessions to IEN and remote to REN", () => {
		expect(notarialAttestationChannel("in_person")).toBe("ien")
		expect(notarialAttestationChannel("remote")).toBe("ren")
	})

	it("maps hybrid appearance to IEN or REN per signer", () => {
		expect(notarialAttestationChannel("hybrid")).toBe("ren")
		expect(notarialAttestationChannel("hybrid", "remote")).toBe("ren")
		expect(notarialAttestationChannel("hybrid", "in_person")).toBe("ien")
	})
})

describe("requiresNotarialAttestation", () => {
	it("requires attestation for standard appointments and in-person quicksign", () => {
		expect(requiresNotarialAttestation({ kind: "standard", sessionMode: "remote" })).toBe(true)
		expect(requiresNotarialAttestation({ kind: "quicksign", sessionMode: "in_person" })).toBe(true)
	})

	it("skips attestation for commission hearings and remote quicksign", () => {
		expect(requiresNotarialAttestation({ kind: "commission_hearing", sessionMode: "remote" })).toBe(
			false
		)
		expect(requiresNotarialAttestation({ kind: "quicksign", sessionMode: "remote" })).toBe(false)
	})
})

describe("witnessAttestationApplies", () => {
	it("applies whenever an instrument witness may be asked to attest", () => {
		expect(witnessAttestationApplies("acknowledgment")).toBe(true)
		expect(witnessAttestationApplies("copy_certification")).toBe(true)
		expect(witnessAttestationApplies("signature_witnessing")).toBe(true)
		expect(witnessAttestationApplies("jurat")).toBe(true)
		expect(witnessAttestationApplies("oath_affirmation")).toBe(true)
	})
})

describe("notarialActAttestationHeading", () => {
	it("builds act-specific headings for checkbox UI", () => {
		expect(
			notarialActAttestationHeading({
				notarizationType: "acknowledgment",
				role: "principal",
			})
		).toBe("Acknowledgment (Principal)")

		expect(
			notarialActAttestationHeading({
				notarizationType: "jurat",
				role: "principal",
			})
		).toBe("Jurat (Principal)")

		expect(
			notarialActAttestationHeading({
				notarizationType: "oath_affirmation",
				role: "enp",
			})
		).toBe("Oath / affirmation (Electronic Notary Public (ENP))")
	})
})

describe("enbSignatureAckTextFor", () => {
	it("returns the book-entry confirmation independent of act attestation text", () => {
		expect(
			enbSignatureAckTextFor({
				notarizationType: "jurat",
				role: "principal",
			})
		).toBe(ENB_SIGNATURE_ACK_TEXT)

		expect(
			enbSignatureAckTextFor({
				notarizationType: "signature_witnessing",
				role: "witness",
			})
		).toContain("Electronic Notarial Book")
	})
})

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

	it("falls back to live ENP certification when no pre-signed ENP acknowledgment text exists", () => {
		expect(
			notarialAttestationTextFor({
				notarizationType: "acknowledgment",
				sessionMode: "in_person",
				role: "enp",
				signingMode: "pre_signed",
			})
		).toContain("personally appeared before me")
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

	it("keeps live attestation paths available and differs by act and channel", () => {
		const ienAckPrincipal = notarialAttestationTextFor({
			notarizationType: "acknowledgment",
			sessionMode: "in_person",
			role: "principal",
			signingMode: "live",
		})
		const renAckPrincipal = notarialAttestationTextFor({
			notarizationType: "acknowledgment",
			sessionMode: "remote",
			role: "principal",
			signingMode: "live",
		})

		expect(ienAckPrincipal).toContain("personally appeared before the Notary Public")
		expect(renAckPrincipal).toContain("By proceeding, I certify")
		expect(ienAckPrincipal).not.toEqual(renAckPrincipal)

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

		expect(
			notarialAttestationTextFor({
				notarizationType: "oath_affirmation",
				sessionMode: "in_person",
				role: "principal",
				signingMode: "live",
			})
		).toContain("under penalty of law")

		expect(
			notarialAttestationTextFor({
				notarizationType: "signature_witnessing",
				sessionMode: "in_person",
				role: "principal",
				signingMode: "live",
			})
		).toContain("full view of the Electronic Notary Public")

		expect(
			notarialAttestationTextFor({
				notarizationType: "acknowledgment",
				sessionMode: "hybrid",
				role: "principal",
				signingMode: "live",
				appearanceMode: "in_person",
			})
		).toContain("personally appeared before the Notary Public")

		expect(
			notarialAttestationTextFor({
				notarizationType: "copy_certification",
				sessionMode: "hybrid",
				role: "witness",
				signingMode: "live",
			})
		).toContain("witness")

		expect(
			notarialAttestationTextFor({
				notarizationType: "oath_affirmation",
				sessionMode: "in_person",
				role: "witness",
				signingMode: "live",
			})
		).toContain("voluntarily affixed my electronic signature thereto as a witness")

		expect(
			notarialAttestationTextFor({
				notarizationType: "jurat",
				sessionMode: "in_person",
				role: "witness",
				signingMode: "live",
			})
		).toContain("take an oath (or affirmation)")
	})
})

describe("resolveNotarialAttestationText", () => {
	const base = {
		notarizationType: "acknowledgment" as const,
		sessionMode: "remote" as const,
		signingMode: "live" as const,
	}

	it("uses custom text for ENP, principal, and witness", () => {
		const custom = "  Custom session statement.  "
		for (const role of ["enp", "principal", "witness"] as const) {
			expect(resolveNotarialAttestationText({ ...base, role }, custom)).toBe(
				"Custom session statement."
			)
		}
	})

	it("keeps role-specific defaults when custom text is blank or omitted", () => {
		const enpDefault = notarialAttestationTextFor({ ...base, role: "enp" })
		const principalDefault = notarialAttestationTextFor({ ...base, role: "principal" })
		const witnessDefault = notarialAttestationTextFor({ ...base, role: "witness" })

		expect(resolveNotarialAttestationText({ ...base, role: "enp" }, null)).toBe(enpDefault)
		expect(resolveNotarialAttestationText({ ...base, role: "principal" }, "   ")).toBe(
			principalDefault
		)
		expect(resolveNotarialAttestationText({ ...base, role: "witness" })).toBe(witnessDefault)
		expect(enpDefault).not.toEqual(principalDefault)
		expect(principalDefault).not.toEqual(witnessDefault)
	})
})

describe("normalizeNotarialAcknowledgmentText", () => {
	it("trims empty values to null and leaves omitted updates undefined", () => {
		expect(normalizeNotarialAcknowledgmentText(undefined)).toBeUndefined()
		expect(normalizeNotarialAcknowledgmentText(null)).toBeNull()
		expect(normalizeNotarialAcknowledgmentText("")).toBeNull()
		expect(normalizeNotarialAcknowledgmentText("   ")).toBeNull()
		expect(normalizeNotarialAcknowledgmentText("  Hello  ")).toBe("Hello")
	})
})
