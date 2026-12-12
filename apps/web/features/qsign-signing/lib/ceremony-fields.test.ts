import { describe, expect, it } from "vitest"

import type { SigningField } from "@repo/contracts"

import {
	autoFillCount,
	canRotateCeremonyField,
	ceremonyRoleMayRotate,
	fieldsForCeremony,
	nextUnsignedFieldId,
	toCeremonyField,
	toCeremonyFields,
} from "./ceremony-fields"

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

	it("keeps Name and Text distinct when both persist as API text", () => {
		const name = toCeremonyField(
			field({ id: "n-1", role: "principal", type: "text", label: "Name 1" }),
			"Jane Doe"
		)
		const text = toCeremonyField(
			field({ id: "t-1", role: "principal", type: "text", label: "Text 1" }),
			"Jane Doe"
		)
		expect(name.type).toBe("NAME")
		expect(name.label).toBe("Jane Doe — Name")
		expect(text.type).toBe("TEXT")
		expect(text.label).toBe("Jane Doe — Text")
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

describe("autoFillCount", () => {
	const mine = (overrides: Partial<SigningField> & Pick<SigningField, "id">) =>
		toCeremonyField(field({ role: "principal", signerUserId: "user-1", ...overrides }))
	const enps = (overrides: Partial<SigningField> & Pick<SigningField, "id">) =>
		toCeremonyField(field({ role: "notary", signerUserId: "enp-1", ...overrides }))

	it("counts the other unsigned signatures on the first signature, apart from initials", () => {
		const fields = [
			mine({ id: "sig-1" }),
			mine({ id: "sig-2" }),
			mine({ id: "ini-1", type: "initials" }),
			mine({ id: "ini-2", type: "initials" }),
		]
		expect(autoFillCount(fields, "sig-1", "principal")).toBe(1)
		expect(autoFillCount(fields, "ini-2", "principal")).toBe(1)
	})

	it("is 0 for a redo once the signer has a mark of that type", () => {
		const fields = [
			mine({ id: "sig-1" }),
			mine({ id: "sig-2", signed: true }),
			mine({ id: "sig-3" }),
		]
		expect(autoFillCount(fields, "sig-1", "principal")).toBe(0)
	})

	it("ENP: counts their notary certificate field", () => {
		const fields = [
			enps({ id: "enp-sig" }),
			enps({ id: "cert", purpose: "notary_certificate_signature" }),
		]
		expect(autoFillCount(fields, "enp-sig", "enp")).toBe(1)
	})

	it("non-ENP: never counts a certificate field", () => {
		const fields = [
			mine({ id: "sig-1" }),
			mine({ id: "cert", purpose: "notary_certificate_signature" }),
		]
		expect(autoFillCount(fields, "sig-1", "principal")).toBe(0)
	})
})

describe("nextUnsignedFieldId", () => {
	const mine = (overrides: Partial<SigningField> & Pick<SigningField, "id">) =>
		toCeremonyField(field({ role: "principal", signerUserId: "user-1", ...overrides }))

	it("starts at the first unsigned field in document order", () => {
		const fields = [
			mine({ id: "p2-top", page: 2, y: 10 }),
			mine({ id: "p1-low", page: 1, y: 500 }),
			mine({ id: "p1-top", page: 1, y: 20 }),
		]
		expect(nextUnsignedFieldId(fields, null)).toBe("p1-top")
	})

	it("moves past the current field and wraps round", () => {
		const fields = [
			mine({ id: "a", page: 1, y: 10 }),
			mine({ id: "b", page: 1, y: 100 }),
			mine({ id: "c", page: 2, y: 10 }),
		]
		expect(nextUnsignedFieldId(fields, "a")).toBe("b")
		expect(nextUnsignedFieldId(fields, "c")).toBe("a")
	})

	it("skips fields that are signed, including ones auto-filled by the first mark", () => {
		const fields = [
			mine({ id: "sig-1", signed: true }),
			mine({ id: "sig-2", page: 2, signed: true }),
			mine({ id: "ini-1", page: 3, type: "initials" }),
		]
		expect(nextUnsignedFieldId(fields, "sig-1")).toBe("ini-1")
		expect(nextUnsignedFieldId(fields, null)).toBe("ini-1")
	})

	it("is null once every field is signed", () => {
		expect(nextUnsignedFieldId([mine({ id: "a", signed: true })], null)).toBeNull()
		expect(nextUnsignedFieldId([], null)).toBeNull()
	})
})

describe("ceremonyRoleMayRotate (BC-14)", () => {
	it("gives only the ENP a rotate control; clients cannot alter a plotted signature", () => {
		expect(ceremonyRoleMayRotate("enp")).toBe(true)
		expect(ceremonyRoleMayRotate("principal")).toBe(false)
		expect(ceremonyRoleMayRotate("witness")).toBe(false)
	})

	it("still never offers one on the notary certificate slot", () => {
		expect(
			canRotateCeremonyField({ type: "SIGNATURE", purpose: "notary_certificate_signature" })
		).toBe(false)
		expect(canRotateCeremonyField({ type: "SIGNATURE", purpose: undefined })).toBe(true)
	})
})
