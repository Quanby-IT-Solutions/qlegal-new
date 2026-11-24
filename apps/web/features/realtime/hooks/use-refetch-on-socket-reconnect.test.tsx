import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { useRefetchOnSocketReconnect } from "./use-refetch-on-socket-reconnect"

const listeners = new Set<(connected: boolean) => void>()
let initialConnected = true

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalSocketConnected: (listener: (connected: boolean) => void) => {
		listeners.add(listener)
		listener(initialConnected)
		return () => listeners.delete(listener)
	},
}))

function emitConnected(connected: boolean) {
	for (const listener of listeners) listener(connected)
}

function Probe({ refetch }: { refetch: () => void }) {
	useRefetchOnSocketReconnect(refetch)
	return null
}

describe("useRefetchOnSocketReconnect", () => {
	it("does not refetch on mount, only after an observed disconnect ends", () => {
		listeners.clear()
		initialConnected = true
		const refetch = vi.fn()
		render(<Probe refetch={refetch} />)

		expect(refetch).not.toHaveBeenCalled()

		emitConnected(false)
		expect(refetch).not.toHaveBeenCalled()

		emitConnected(true)
		expect(refetch).toHaveBeenCalledTimes(1)
	})

	it("refetches once per reconnect edge", () => {
		listeners.clear()
		initialConnected = false
		const refetch = vi.fn()
		render(<Probe refetch={refetch} />)

		emitConnected(true)
		emitConnected(true)
		expect(refetch).toHaveBeenCalledTimes(1)

		emitConnected(false)
		emitConnected(true)
		expect(refetch).toHaveBeenCalledTimes(2)
	})
})
