import { describe, expect, it } from "vitest"

import {
	ENB_SIGNATURE_ACK_TEXT,
	enbSignatureAckTextFor,
	normalizeNotarialAttestationText,
	notarialActAttestationHeading,
	notarialAttestationChannel,
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	witnessAttestationApplies,
} from "./notarial-attestation-texts.js"

describe("normalizeNotarialAttestationText", () => {
	it("repairs split legal compounds and per-word whitespace", () => {
		expect(
			normalizeNotarialAttestationText(
				"IN WITNESS WHEREOF,  I have here unto set my hand .\u00a0\n\n\nThe statement is there in the record."
			)
		).toBe(
			"IN WITNESS WHEREOF, I have hereunto set my hand.\n\nThe statement is therein the record."
		)
	})
})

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

	it("requires attestation for hybrid quicksign only when appearance is in person", () => {
		expect(
			requiresNotarialAttestation({
				kind: "quicksign",
				sessionMode: "hybrid",
				appearanceMode: "in_person",
			})
		).toBe(true)
		expect(
			requiresNotarialAttestation({
				kind: "quicksign",
				sessionMode: "hybrid",
				appearanceMode: "remote",
			})
		).toBe(false)
		expect(requiresNotarialAttestation({ kind: "quicksign", sessionMode: "hybrid" })).toBe(false)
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
	it("returns the book-entry confirmation independent of act attestation template", () => {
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

	it("returns the default ENP acknowledgment certificate for each signing mode", () => {
		expect(
			notarialAttestationTextFor({
				notarizationType: "acknowledgment",
				sessionMode: "in_person",
				role: "enp",
				signingMode: "pre_signed",
			})
		).toContain("{{NOTARIZATION_DATE}}")
		expect(
			notarialAttestationTextFor({
				notarizationType: "acknowledgment",
				sessionMode: "in_person",
				role: "enp",
				signingMode: "live",
			})
		).toContain("electronically signed the foregoing electronic instrument/document")
	})

	it("supports multiple principals and IEN representative capacity", () => {
		const multiple = notarialAttestationTextFor({
			notarizationType: "acknowledgment",
			sessionMode: "in_person",
			role: "enp",
			signingMode: "live",
			signerCount: "multiple",
			principalCapacity: "representative",
		})
		const individualRepresentative = notarialAttestationTextFor({
			notarizationType: "acknowledgment",
			sessionMode: "in_person",
			role: "enp",
			signingMode: "pre_signed",
			principalCapacity: "representative",
		})
		const renRepresentative = notarialAttestationTextFor({
			notarizationType: "acknowledgment",
			sessionMode: "remote",
			role: "enp",
			signingMode: "live",
			principalCapacity: "representative",
		})

		expect(multiple).toContain("Each Principal")
		expect(multiple).toContain("for and on behalf of the person or entity identified above")
		expect(individualRepresentative).toContain("{{CAPACITY}}")
		expect(individualRepresentative).toContain("{{PERSON_OR_ENTITY_REPRESENTED}}")
		expect(renRepresentative).not.toContain("{{CAPACITY}}")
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
		).toContain("electronically signed the foregoing electronic instrument/document")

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
