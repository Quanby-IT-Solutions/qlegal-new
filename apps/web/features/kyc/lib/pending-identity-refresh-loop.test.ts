import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	PENDING_IDENTITY_REFETCH_ATTEMPTS,
	PENDING_IDENTITY_REFETCH_DELAY_MS,
	PENDING_IDENTITY_REFRESH_INTERVAL_MS,
	PENDING_IDENTITY_REFRESH_MAX_MS,
	resetPendingIdentityRefreshLoopForTests,
	startPendingIdentityRefreshLoop,
	type PendingIdentityRefreshResult,
} from "./pending-identity-refresh-loop"

describe("startPendingIdentityRefreshLoop", () => {
	let visible: boolean
	const stops: Array<() => void> = []

	function start(result: PendingIdentityRefreshResult = "unchanged") {
		const refresh = vi.fn(async () => ({ result }))
		const refetch = vi.fn()
		const stop = startPendingIdentityRefreshLoop({
			refresh,
			refetch,
			isVisible: () => visible,
		})
		if (stop) stops.push(stop)
		return { refresh, refetch, stop }
	}

	beforeEach(() => {
		vi.useFakeTimers()
		visible = true
		resetPendingIdentityRefreshLoopForTests()
	})

	afterEach(() => {
		for (const stop of stops.splice(0)) stop()
		vi.useRealTimers()
	})

	it("refreshes on start and every interval while visible", async () => {
		const { refresh } = start()
		await vi.advanceTimersByTimeAsync(0)
		expect(refresh).toHaveBeenCalledTimes(1)
		await vi.advanceTimersByTimeAsync(PENDING_IDENTITY_REFRESH_INTERVAL_MS * 2)
		expect(refresh).toHaveBeenCalledTimes(3)
	})

	it("does not refresh while the tab is hidden, and refreshes when it becomes visible", async () => {
		visible = false
		const { refresh } = start()
		await vi.advanceTimersByTimeAsync(PENDING_IDENTITY_REFRESH_INTERVAL_MS * 3)
		expect(refresh).not.toHaveBeenCalled()

		visible = true
		document.dispatchEvent(new Event("visibilitychange"))
		await vi.advanceTimersByTimeAsync(0)
		expect(refresh).toHaveBeenCalledTimes(1)
	})

	it("stops after 15 minutes and re-arms when the tab becomes visible again", async () => {
		const { refresh } = start()
		await vi.advanceTimersByTimeAsync(PENDING_IDENTITY_REFRESH_MAX_MS)
		const callsAtCap = refresh.mock.calls.length
		await vi.advanceTimersByTimeAsync(PENDING_IDENTITY_REFRESH_INTERVAL_MS * 4)
		expect(refresh).toHaveBeenCalledTimes(callsAtCap)

		document.dispatchEvent(new Event("visibilitychange"))
		await vi.advanceTimersByTimeAsync(0)
		expect(refresh).toHaveBeenCalledTimes(callsAtCap + 1)
	})

	it("keeps the normal interval after a throttled result", async () => {
		const { refresh } = start("throttled")
		await vi.advanceTimersByTimeAsync(PENDING_IDENTITY_REFRESH_INTERVAL_MS - 1)
		expect(refresh).toHaveBeenCalledTimes(1)
	})

	it("keeps re-reading the profile while the server finishes an update in the background", async () => {
		const refresh = vi
			.fn<() => Promise<{ result: PendingIdentityRefreshResult }>>()
			.mockResolvedValueOnce({ result: "updated" })
			.mockResolvedValue({ result: "throttled" })
		const refetch = vi.fn()
		const stop = startPendingIdentityRefreshLoop({ refresh, refetch, isVisible: () => visible })
		if (stop) stops.push(stop)

		const window = PENDING_IDENTITY_REFETCH_ATTEMPTS * PENDING_IDENTITY_REFETCH_DELAY_MS
		await vi.advanceTimersByTimeAsync(window + 1_000)
		const ticksAfterFirst = Math.floor((window + 1_000) / PENDING_IDENTITY_REFRESH_INTERVAL_MS)
		expect(refetch).toHaveBeenCalledTimes(1 + PENDING_IDENTITY_REFETCH_ATTEMPTS + ticksAfterFirst)
	})

	it("re-reads the profile after a throttled or unchanged result", async () => {
		const { refetch } = start("throttled")
		await vi.advanceTimersByTimeAsync(0)
		expect(refetch).toHaveBeenCalledTimes(1)
		await vi.advanceTimersByTimeAsync(PENDING_IDENTITY_REFRESH_INTERVAL_MS)
		expect(refetch).toHaveBeenCalledTimes(2)
	})

	it("stops re-reading once the loop is stopped", async () => {
		const { refetch, stop } = start("updated")
		await vi.advanceTimersByTimeAsync(0)
		stop?.()
		await vi.advanceTimersByTimeAsync(60_000)
		expect(refetch).toHaveBeenCalledTimes(1)
	})

	it("lets only one loop poll per page", async () => {
		const first = start()
		const second = start()
		expect(first.stop).not.toBeNull()
		expect(second.stop).toBeNull()
		await vi.advanceTimersByTimeAsync(0)
		expect(second.refresh).not.toHaveBeenCalled()

		first.stop?.()
		const third = start()
		expect(third.stop).not.toBeNull()
	})
})
