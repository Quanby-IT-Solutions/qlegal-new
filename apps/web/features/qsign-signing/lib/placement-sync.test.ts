import { describe, expect, it } from "vitest"

import type { SigningField } from "@repo/contracts"
import type { DocumentField, SigningUiField } from "@repo/signing-ui"

import { ceremonyPlacementKey, placementFrozen, samePlacement } from "./placement-sync"

const local: DocumentField = {
	id: "local-1",
	type: "SIGNATURE",
	label: "Signature",
	required: true,
	options: [],
	position: { x: 72, y: 140, pageNumber: 1 },
	size: { width: 160, height: 48 },
	recipientId: "signer-1",
}

function server(overrides: Partial<SigningUiField> = {}): SigningUiField {
	return {
		id: "db-1",
		type: "SIGNATURE",
		label: "Signature",
		pageNumber: 1,
		x: 72,
		y: 140,
		width: 160,
		height: 48,
		signed: false,
		recipientId: "signer-1",
		...overrides,
	}
}

describe("samePlacement", () => {
	it("ignores the fresh ids every save gives the rows", () => {
		expect(samePlacement([local], [server({ id: "db-99" })])).toBe(true)
	})

	it("tolerates sub-point rounding on the server", () => {
		expect(samePlacement([local], [server({ x: 72.4, y: 139.6 })])).toBe(true)
	})

	it("sees a field moved onto another page", () => {
		expect(samePlacement([local], [server({ pageNumber: 2 })])).toBe(false)
	})

	it("sees a field moved on the same page, added, or removed", () => {
		expect(samePlacement([local], [server({ x: 300 })])).toBe(false)
		expect(samePlacement([local], [server(), server({ id: "db-2", y: 400 })])).toBe(false)
		expect(samePlacement([local], [])).toBe(false)
	})
})

describe("ceremonyPlacementKey", () => {
	const row = {
		id: "db-1",
		page: 1,
		x: 72,
		y: 140,
		width: 160,
		height: 48,
		rotation: 0,
	} as unknown as SigningField

	it("changes when a field changes page", () => {
		expect(ceremonyPlacementKey([row])).not.toBe(ceremonyPlacementKey([{ ...row, page: 2 }]))
	})

	it("changes when the set is re-inserted with new ids", () => {
		expect(ceremonyPlacementKey([row])).not.toBe(ceremonyPlacementKey([{ ...row, id: "db-2" }]))
	})

	it("does not depend on row order", () => {
		const other = { ...row, id: "db-2", y: 400 } as SigningField
		expect(ceremonyPlacementKey([row, other])).toBe(ceremonyPlacementKey([other, row]))
	})
})

describe("placementFrozen", () => {
	it("is frozen once any field is signed", () => {
		expect(placementFrozen([{ signed: false }, { signed: true }])).toBe(true)
		expect(placementFrozen([{ signed: false }])).toBe(false)
	})
})
