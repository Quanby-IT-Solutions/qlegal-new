import { describe, expect, it } from "vitest"

import type { SigningField } from "@repo/contracts"

import { fieldsForCeremony, toCeremonyField, toCeremonyFields } from "./ceremony-fields"

function field(overrides: Partial<SigningField> & Pick<SigningField, "id" | "role">): SigningField {
	return {
		type: "signature",
		quicksignSignerId: null,
		signerUserId: null,
		label: overrides.id,
		page: 1,
		x: 1,
		y: 1,
		width: 10,
		height: 10,
		rotation: 0,
		signed: false,
		...overrides,
	}
}

describe("fieldsForCeremony", () => {
	const fields = [
		field({ id: "principal", role: "principal", signerUserId: "user-1" }),
		field({ id: "witness", role: "witness", signerUserId: "user-2" }),
		field({ id: "notary", role: "notary", signerUserId: "enp-1" }),
	]

	it("keeps the ENP on notary fields and a principal on their own", () => {
		expect(
			fieldsForCeremony(fields, { fieldOwnerId: "enp-1", role: "enp" }).map(item => item.id)
		).toEqual(["notary"])
		expect(
			fieldsForCeremony(fields, { fieldOwnerId: "user-1", role: "principal" }).map(item => item.id)
		).toEqual(["principal"])
	})

	it("keeps the locked certificate purpose on ceremony fields", () => {
		const ui = toCeremonyField(
			field({
				id: "cert",
				role: "notary",
				signerUserId: "enp-1",
				purpose: "notary_certificate_signature",
				label: "Notary signature — certificate",
			})
		)
		expect(ui.purpose).toBe("notary_certificate_signature")
	})
})

describe("ceremony field labels", () => {
	it("shows the signer's name and the field type", () => {
		const ui = toCeremonyField(
			field({ id: "p-1", role: "principal", signerUserId: "user-1", label: "Signature 1" }),
			"Jane Doe"
		)
		expect(ui.label).toBe("Jane Doe — Signature")
		expect(
			toCeremonyField(
				field({ id: "p-2", role: "principal", type: "initials", label: "Initial 2" }),
				"Jane Doe"
			).label
		).toBe("Jane Doe — Initials")
	})

	it("names the notary on the locked certificate slot", () => {
		const ui = toCeremonyField(
			field({
				id: "cert",
				role: "notary",
				signerUserId: "enp-1",
				purpose: "notary_certificate_signature",
				label: "Notary signature — certificate",
			}),
			"Jane Doe"
		)
		expect(ui.label).toBe("Notary Jane Doe — Certificate")
	})

	it("keeps the stored label when no name is known", () => {
		expect(
			toCeremonyField(field({ id: "p-1", role: "principal", label: "Signature 1" })).label
		).toBe("Signature 1")
		expect(toCeremonyField(field({ id: "p-1", role: "principal", label: null }), "  ").label).toBe(
			"Signature"
		)
		expect(
			toCeremonyField(
				field({
					id: "cert",
					role: "notary",
					purpose: "notary_certificate_signature",
					label: null,
				})
			).label
		).toBe("Notary signature — certificate")
	})

	it("numbers repeated labels so each field stays distinguishable", () => {
		const ui = toCeremonyFields(
			[
				field({ id: "a", role: "principal" }),
				field({ id: "b", role: "principal", type: "date" }),
				field({ id: "c", role: "principal" }),
			],
			"Jane Doe"
		)
		expect(ui.map(item => item.label)).toEqual([
			"Jane Doe — Signature 1",
			"Jane Doe — Date",
			"Jane Doe — Signature 2",
		])
	})
})
