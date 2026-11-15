import { diffPlacedFields, type PlacedFieldShape } from "./qsign-signing.field-changes"

function field(overrides: Partial<PlacedFieldShape> = {}): PlacedFieldShape {
	return {
		id: "f-1",
		role: "principal",
		type: "signature",
		quicksignSignerId: null,
		signerUserId: "principal-1",
		label: null,
		page: 1,
		x: 72,
		y: 140,
		width: 160,
		height: 40,
		rotation: 0,
		...overrides,
	}
}

describe("diffPlacedFields", () => {
	it("logs nothing when an autosave re-sends the same fields with new ids", () => {
		const before = [field({ id: "a" }), field({ id: "b", type: "date", y: 300 })]
		const after = [field({ id: "c" }), field({ id: "d", type: "date", y: 300.00001 })]
		expect(diffPlacedFields(before, after)).toEqual([])
	})

	it("reports a new field as added", () => {
		const before = [field({ id: "a" })]
		const after = [field({ id: "b" }), field({ id: "c", type: "initials", y: 500 })]
		expect(diffPlacedFields(before, after)).toEqual([
			{ kind: "added", field: after[1] },
		])
	})

	it("reports a dragged, resized or rotated field as moved, with where it was", () => {
		const before = [field({ id: "a" })]
		const after = [field({ id: "b", x: 200, width: 180 })]
		expect(diffPlacedFields(before, after)).toEqual([
			{ kind: "moved", field: after[0], previous: before[0] },
		])
		expect(diffPlacedFields(before, [field({ id: "c", rotation: 90 })])).toEqual([
			{ kind: "moved", field: expect.objectContaining({ id: "c" }), previous: before[0] },
		])
	})

	it("reports a deleted field as removed", () => {
		const before = [field({ id: "a" }), field({ id: "b", signerUserId: "principal-2" })]
		const after = [field({ id: "c" })]
		expect(diffPlacedFields(before, after)).toEqual([{ kind: "removed", field: before[1] }])
	})

	it("treats a field reassigned to another signer as removed plus added", () => {
		const before = [field({ id: "a" })]
		const after = [field({ id: "b", signerUserId: "principal-2" })]
		expect(diffPlacedFields(before, after)).toEqual([
			{ kind: "added", field: after[0] },
			{ kind: "removed", field: before[0] },
		])
	})

	it("reports every field as added on the first save", () => {
		const after = [field({ id: "a" }), field({ id: "b", page: 2 })]
		expect(diffPlacedFields([], after).map(change => change.kind)).toEqual(["added", "added"])
	})
})
