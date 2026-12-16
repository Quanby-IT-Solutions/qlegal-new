import { afterEach, describe, expect, it, vi } from "vitest"

import {
	drawFaviconBadge,
	faviconBadgeLabel,
	formatUnreadTitle,
	totalUnreadCount,
} from "./tab-unread-badge"

describe("totalUnreadCount", () => {
	it("adds unread counts and ignores missing or negative values", () => {
		expect(totalUnreadCount([{ unreadCount: 2 }, { unreadCount: 0 }, { unreadCount: 3 }])).toBe(5)
		expect(totalUnreadCount([{ unreadCount: -1 }, { unreadCount: null }, {}])).toBe(0)
		expect(totalUnreadCount(undefined)).toBe(0)
	})
})

describe("formatUnreadTitle", () => {
	it("prefixes the count and restores the title at zero", () => {
		expect(formatUnreadTitle("QChat | Notario", 3)).toBe("(3) QChat | Notario")
		expect(formatUnreadTitle("(3) QChat | Notario", 0)).toBe("QChat | Notario")
	})

	it("never doubles the prefix and caps at 99+", () => {
		expect(formatUnreadTitle("(3) QChat", 5)).toBe("(5) QChat")
		expect(formatUnreadTitle("QChat", 150)).toBe("(99+) QChat")
		expect(formatUnreadTitle("(99+) QChat", 2)).toBe("(2) QChat")
	})

	it("leaves titles that merely start with brackets alone", () => {
		expect(formatUnreadTitle("(Draft) Notes", 0)).toBe("(Draft) Notes")
	})
})

describe("faviconBadgeLabel", () => {
	it("shows up to 9, then 9+", () => {
		expect(faviconBadgeLabel(0)).toBe("")
		expect(faviconBadgeLabel(4)).toBe("4")
		expect(faviconBadgeLabel(12)).toBe("9+")
	})
})

describe("drawFaviconBadge", () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("returns null when canvas has no 2d context", () => {
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)
		expect(drawFaviconBadge(null, 3)).toBeNull()
	})

	it("draws a red badge with the count and returns a PNG data URL", () => {
		const ctx = {
			drawImage: vi.fn(),
			beginPath: vi.fn(),
			arc: vi.fn(),
			fill: vi.fn(),
			stroke: vi.fn(),
			fillText: vi.fn(),
			fillStyle: "",
			strokeStyle: "",
			lineWidth: 0,
			font: "",
			textAlign: "",
			textBaseline: "",
		}
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
			ctx as unknown as CanvasRenderingContext2D
		)
		vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AAA")
		const image = document.createElement("img")
		expect(drawFaviconBadge(image, 12)).toBe("data:image/png;base64,AAA")
		expect(ctx.drawImage).toHaveBeenCalledWith(image, 0, 0, 32, 32)
		expect(ctx.fillText).toHaveBeenCalledWith("9+", expect.any(Number), expect.any(Number))
	})
})
