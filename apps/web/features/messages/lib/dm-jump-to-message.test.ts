import { afterEach, describe, expect, it, vi } from "vitest"

import {
	DM_JUMP_HIGHLIGHT_MS,
	dmMessageRowId,
	findDmMessageRow,
	jumpToDmMessageRow,
} from "./dm-jump-to-message"

function mountRow(id: string) {
	const row = document.createElement("div")
	row.id = dmMessageRowId(id)
	row.dataset.messageId = id
	row.tabIndex = -1
	const bubble = document.createElement("div")
	bubble.dataset.slot = "chat-bubble-message"
	row.appendChild(bubble)
	document.body.appendChild(row)
	return { row, bubble }
}

afterEach(() => {
	document.body.innerHTML = ""
	vi.useRealTimers()
})

describe("jump to a replied message (T-013 §5.3)", () => {
	it("finds the row by data-message-id", () => {
		const { row } = mountRow("m-1")
		expect(findDmMessageRow("m-1")).toBe(row)
		expect(findDmMessageRow("missing")).toBeNull()
		expect(row.id).toBe("dm-msg-m-1")
	})

	it("scrolls, focuses the row and rings the bubble for 1.2s", () => {
		vi.useFakeTimers()
		const { row, bubble } = mountRow("m-2")
		const scrollIntoView = vi.fn()
		row.scrollIntoView = scrollIntoView
		jumpToDmMessageRow(row)
		expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }))
		expect(document.activeElement).toBe(row)
		expect(bubble.style.boxShadow).toContain("var(--ring)")
		vi.advanceTimersByTime(DM_JUMP_HIGHLIGHT_MS)
		expect(bubble.style.boxShadow).toBe("")
	})

	it("scrolls instantly when reduced motion is on", () => {
		const matchMedia = vi.fn().mockReturnValue({ matches: true })
		vi.stubGlobal("matchMedia", matchMedia)
		try {
			const { row } = mountRow("m-3")
			const scrollIntoView = vi.fn()
			row.scrollIntoView = scrollIntoView
			jumpToDmMessageRow(row)
			expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "instant" })
		} finally {
			vi.unstubAllGlobals()
		}
	})
})
