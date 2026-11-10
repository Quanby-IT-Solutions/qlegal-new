import { describe, expect, it } from "vitest"

import { asRotation, nextRotation, rotatedContentStyle } from "./field-rotation.js"

describe("field rotation helpers (AD4)", () => {
	it("steps clockwise and wraps", () => {
		expect([undefined, 0, 90, 180, 270].map(r => nextRotation(r as never))).toEqual([
			90, 90, 180, 270, 0,
		])
	})

	it("narrows untrusted values to a supported rotation, defaulting to upright", () => {
		expect([90, 180, 270, 0, 45, "90", null, undefined].map(asRotation)).toEqual([
			90, 180, 270, 0, 0, 0, 0, 0,
		])
	})

	it("leaves an upright field's content untouched (no transform)", () => {
		expect(rotatedContentStyle(0, { width: 200, height: 50 })).toEqual({
			position: "absolute",
			inset: 0,
		})
		expect(rotatedContentStyle(undefined, { width: 200, height: 50 }).transform).toBeUndefined()
	})

	it("lays sideways content out across the box, then turns it", () => {
		expect(rotatedContentStyle(90, { width: 200, height: 50 })).toMatchObject({
			width: 50,
			height: 200,
			transform: "translate(-50%, -50%) rotate(90deg)",
		})
		expect(rotatedContentStyle(270, { width: 200, height: 50 })).toMatchObject({
			width: 50,
			height: 200,
		})
		expect(rotatedContentStyle(180, { width: 200, height: 50 })).toMatchObject({
			width: 200,
			height: 50,
			transform: "translate(-50%, -50%) rotate(180deg)",
		})
	})
})
