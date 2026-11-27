import { describe, expect, it } from "vitest"

import type { NotarizedRevisionPage, RevisionAffiant, RevisionOverrides } from "@repo/contracts"

import {
	affiantValue,
	clampOverlay,
	clampSealCard,
	newOverlay,
	nudge,
	removeOverlay,
	sameOverrides,
	sealCardPosition,
	setAffiantField,
	setSealCard,
	upsertOverlay,
} from "./overrides"

const EMPTY: RevisionOverrides = { affiants: [], sealCards: {}, textOverlays: [] }

const PAGE: NotarizedRevisionPage = {
	page: 2,
	visualWidth: 612,
	visualHeight: 792,
	rotation: 0,
	isCertificate: false,
	sealCardDefault: { x: 400, y: 700, width: 180, height: 60 },
	sealCardMovable: true,
}

const BASE: RevisionAffiant = {
	index: 0,
	fullName: "Pedro Alvarez",
	idType: "Passport",
	idNumber: "P1234567",
	issuedOn: "2024-01-02",
	issuedPlace: "Manila",
}

describe("seal card overrides", () => {
	it("clamps the card fully onto its page", () => {
		expect(clampSealCard({ x: -20, y: 900 }, PAGE)).toEqual({ x: 0, y: 732 })
		expect(clampSealCard({ x: 1000, y: -5 }, PAGE)).toEqual({ x: 432, y: 0 })
	})

	it("stores only a moved card, keyed by page, and drops it when moved back", () => {
		const moved = setSealCard(EMPTY, PAGE, { x: 36.54, y: 700 })
		expect(moved.sealCards).toEqual({ "2": { x: 36.5, y: 700 } })
		expect(sealCardPosition(moved, PAGE)).toEqual({ x: 36.5, y: 700 })
		const back = setSealCard(moved, PAGE, { x: 400, y: 700 })
		expect(back.sealCards).toEqual({})
		expect(sealCardPosition(back, PAGE)).toEqual({ x: 400, y: 700 })
	})

	it("nudges 1 pt, or 10 pt with Shift, and ignores other keys", () => {
		expect(nudge({ x: 10, y: 10 }, "ArrowLeft", false)).toEqual({ x: 9, y: 10 })
		expect(nudge({ x: 10, y: 10 }, "ArrowDown", true)).toEqual({ x: 10, y: 20 })
		expect(nudge({ x: 10, y: 10 }, "Enter", false)).toBeNull()
	})
})

describe("text overlays", () => {
	it("keeps a box inside the page with a 12 pt minimum", () => {
		const clamped = clampOverlay(
			{ id: "a", page: 2, x: 600, y: -4, width: 2, height: 2, text: "x", fontSize: 10 },
			PAGE
		)
		expect(clamped).toMatchObject({ x: 600, y: 0, width: 12, height: 12 })
	})

	it("adds, updates and removes overlays by id", () => {
		const overlay = newOverlay("a", PAGE, { x: 590, y: 10 })
		expect(overlay.x + overlay.width).toBeLessThanOrEqual(PAGE.visualWidth)
		const added = upsertOverlay(EMPTY, overlay)
		expect(added.textOverlays).toHaveLength(1)
		const changed = upsertOverlay(added, { ...overlay, text: "Corrected" })
		expect(changed.textOverlays).toHaveLength(1)
		expect(changed.textOverlays[0]?.text).toBe("Corrected")
		expect(removeOverlay(changed, "a").textOverlays).toHaveLength(0)
	})
})

describe("signer field overrides (existing rows only)", () => {
	it("records a change and removes it when the original is typed back", () => {
		const edited = setAffiantField(EMPTY, BASE, "idNumber", "P7654321")
		expect(edited.affiants).toEqual([{ index: 0, idNumber: "P7654321" }])
		expect(affiantValue(edited, BASE, "idNumber")).toBe("P7654321")
		expect(affiantValue(edited, BASE, "fullName")).toBe("Pedro Alvarez")
		const reverted = setAffiantField(edited, BASE, "idNumber", "P1234567")
		expect(reverted.affiants).toEqual([])
		expect(sameOverrides(reverted, EMPTY)).toBe(true)
	})

	it("compares overrides regardless of row order", () => {
		const other = { ...BASE, index: 1 }
		const a = setAffiantField(setAffiantField(EMPTY, BASE, "fullName", "A"), other, "fullName", "B")
		const b: RevisionOverrides = {
			...EMPTY,
			affiants: [
				{ index: 1, fullName: "B" },
				{ index: 0, fullName: "A" },
			],
		}
		expect(sameOverrides(a, b)).toBe(true)
	})
})
