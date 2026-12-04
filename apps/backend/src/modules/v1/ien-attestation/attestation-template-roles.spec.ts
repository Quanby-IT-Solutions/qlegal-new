import { notarialAttestationTextFor } from "@repo/contracts"

import { attestationTemplateRolesFor, isEnpAloneNotarialAct } from "./attestation-template-roles"

const ALL_ROLES = ["enp", "principal", "witness"] as const

describe("attestationTemplateRolesFor (RON-208)", () => {
	it("requires only the ENP template for a Certified True Copy", () => {
		expect(attestationTemplateRolesFor("copy_certification", ALL_ROLES)).toEqual(["enp"])
		expect(isEnpAloneNotarialAct("copy_certification")).toBe(true)
	})

	it.each(["acknowledgment", "jurat", "oath_affirmation", "signature_witnessing"])(
		"keeps principal and witness templates for %s",
		type => {
			expect(attestationTemplateRolesFor(type, ALL_ROLES)).toEqual([...ALL_ROLES])
		}
	)

	it("keeps every role when the act type is unknown", () => {
		expect(attestationTemplateRolesFor(null, ALL_ROLES)).toEqual([...ALL_ROLES])
	})

	it("every role it requires for a pre-signed CTC has system text, so readiness passes without custom templates", () => {
		for (const role of attestationTemplateRolesFor("copy_certification", ALL_ROLES)) {
			expect(
				notarialAttestationTextFor({
					notarizationType: "copy_certification",
					sessionMode: "in_person",
					signingMode: "pre_signed",
					role,
				})
			).toBeTruthy()
		}
	})

	it("documents why: the principal and witness have no system text on a pre-signed CTC", () => {
		for (const role of ["principal", "witness"] as const) {
			expect(
				notarialAttestationTextFor({
					notarizationType: "copy_certification",
					sessionMode: "in_person",
					signingMode: "pre_signed",
					role,
				})
			).toBeNull()
		}
	})
})
