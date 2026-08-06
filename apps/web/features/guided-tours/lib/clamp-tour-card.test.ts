import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { clampTourCardToViewport } from "./clamp-tour-card"

describe("clampTourCardToViewport", () => {
	const originalInnerWidth = window.innerWidth
	const originalInnerHeight = window.innerHeight

	beforeEach(() => {
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
		Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 })
	})

	afterEach(() => {
		Object.defineProperty(window, "innerWidth", { configurable: true, value: originalInnerWidth })
		Object.defineProperty(window, "innerHeight", {
			configurable: true,
			value: originalInnerHeight,
		})
	})

	it("shifts left when the card overflows the right edge", () => {
		const card = document.createElement("div")
		card.getBoundingClientRect = vi.fn(
			() =>
				({
					left: 250,
					right: 506,
					top: 400,
					bottom: 560,
					width: 256,
					height: 160,
					x: 250,
					y: 400,
					toJSON: () => ({}),
				}) as DOMRect
		)

		clampTourCardToViewport(card, 10)

		expect(card.style.getPropertyValue("--tour-clamp-x")).toBe("-126px")
		expect(card.style.getPropertyValue("--tour-clamp-y")).toBe("0px")
	})

	it("shifts down when the card overflows the top edge", () => {
		const card = document.createElement("div")
		card.getBoundingClientRect = vi.fn(
			() =>
				({
					left: 40,
					right: 280,
					top: -40,
					bottom: 120,
					width: 240,
					height: 160,
					x: 40,
					y: -40,
					toJSON: () => ({}),
				}) as DOMRect
		)

		clampTourCardToViewport(card, 10)

		expect(card.style.getPropertyValue("--tour-clamp-x")).toBe("0px")
		expect(card.style.getPropertyValue("--tour-clamp-y")).toBe("50px")
	})

	it("leaves an on-screen card unshifted", () => {
		const card = document.createElement("div")
		card.getBoundingClientRect = vi.fn(
			() =>
				({
					left: 60,
					right: 300,
					top: 200,
					bottom: 360,
					width: 240,
					height: 160,
					x: 60,
					y: 200,
					toJSON: () => ({}),
				}) as DOMRect
		)

		clampTourCardToViewport(card, 10)

		expect(card.style.getPropertyValue("--tour-clamp-x")).toBe("0px")
		expect(card.style.getPropertyValue("--tour-clamp-y")).toBe("0px")
	})
})
