import { act, render, renderHook, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { EntryMatchIndicator, useEntryMatch } from "./entry-match-indicator"

vi.mock("../api/notarial-requests.hooks", () => ({
	checkNotarialRequestEntry: vi.fn(),
}))

describe("EntryMatchIndicator", () => {
	it("says matched or not matched, nothing about the entry itself", () => {
		const { rerender } = render(<EntryMatchIndicator state="matched" />)
		expect(screen.getByTestId("entry-match-indicator").textContent).toMatch(/^Matched/)
		rerender(<EntryMatchIndicator state="not_matched" />)
		expect(screen.getByTestId("entry-match-indicator").textContent).toMatch(/^Not matched/)
	})
})

describe("useEntryMatch", () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it("stays idle until both the ENP and the entry number are given", () => {
		const check = vi.fn()
		const { result } = renderHook(() => useEntryMatch("", "2026-0042", check))
		expect(result.current.state).toBe("idle")
		expect(check).not.toHaveBeenCalled()
	})

	it("checks once after typing stops and reports the answer", async () => {
		const check = vi.fn(async () => ({ matched: true }))
		const { result, rerender } = renderHook(({ entry }) => useEntryMatch("enp-1", entry, check), {
			initialProps: { entry: "2026" },
		})
		expect(result.current.state).toBe("checking")
		rerender({ entry: "2026-0042" })
		await act(async () => {
			await vi.advanceTimersByTimeAsync(800)
		})
		expect(check).toHaveBeenCalledTimes(1)
		expect(check).toHaveBeenCalledWith({ enpUserId: "enp-1", entryNumber: "2026-0042" })
		expect(result.current.state).toBe("matched")
	})

	it("reports not matched", async () => {
		const check = vi.fn(async () => ({ matched: false }))
		const { result } = renderHook(() => useEntryMatch("enp-1", "9", check))
		await act(async () => {
			await vi.advanceTimersByTimeAsync(800)
		})
		expect(result.current.state).toBe("not_matched")
	})
})
