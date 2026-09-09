import { render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SecretaryRealtimeNotifier } from "./secretary-realtime-notifier"

const mocks = vi.hoisted(() => ({
	invalidateQueries: vi.fn(),
	handlers: new Map<string, () => void>(),
}))

vi.mock("@tanstack/react-query", () => ({
	useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: { secretary: { key: () => ["orpc", "secretary"] } },
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn((event: string, handler: () => void) => {
		mocks.handlers.set(event, handler)
		return () => mocks.handlers.delete(event)
	}),
}))

describe("SecretaryRealtimeNotifier", () => {
	afterEach(() => {
		mocks.handlers.clear()
		mocks.invalidateQueries.mockReset()
	})

	it("refreshes secretary queues when a new appointment arrives", () => {
		render(<SecretaryRealtimeNotifier />)

		mocks.handlers.get("appointments:pending")?.()

		expect(mocks.invalidateQueries).toHaveBeenCalledWith({
			queryKey: ["orpc", "secretary"],
		})
	})
})
