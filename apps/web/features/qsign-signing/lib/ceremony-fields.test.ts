import { describe, expect, it } from "vitest"

import type { SigningField } from "@repo/contracts"

import { fieldsForCeremony, toCeremonyField } from "./ceremony-fields"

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
