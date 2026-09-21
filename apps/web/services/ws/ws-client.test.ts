import { afterEach, describe, expect, it, vi } from "vitest"

import { destroyQlegalSocket, getQlegalSocket, subscribeQlegalEvent } from "./ws-client"

const { ioMock } = vi.hoisted(() => ({
	ioMock: vi.fn(),
}))

vi.mock("socket.io-client", () => ({
	io: ioMock,
}))

describe("getQlegalSocket", () => {
	afterEach(() => {
		destroyQlegalSocket()
		ioMock.mockReset()
	})

	it("uses the proxy-canonical Socket.IO trailing slash path", () => {
		ioMock.mockReturnValue({
			connected: false,
			disconnect: vi.fn(),
			io: { on: vi.fn() },
			off: vi.fn(),
			on: vi.fn(),
			once: vi.fn(),
			removeAllListeners: vi.fn(),
		})

		getQlegalSocket()

		expect(ioMock).toHaveBeenCalledWith(
			expect.stringContaining("/events"),
			expect.objectContaining({
				addTrailingSlash: false,
				path: "/socket.io",
				transports: ["websocket", "polling"],
			})
		)
	})

	it("forwards reassignment requests to subscribed clients", () => {
		const handlers = new Map<string, (payload: unknown) => void>()
		const socket = {
			connected: false,
			disconnect: vi.fn(),
			io: { on: vi.fn() },
			off: vi.fn(),
			on: vi.fn((event: string, handler: (payload: unknown) => void) => {
				handlers.set(event, handler)
			}),
			once: vi.fn(),
			removeAllListeners: vi.fn(),
		}
		ioMock.mockReturnValue(socket)

		const listener = vi.fn()
		const unsubscribe = subscribeQlegalEvent("appointment-reassignment:requested", listener)
		const payload = {
			appointmentId: "apt_123",
			proposalId: "proposal_123",
			originalEnpUserId: "enp_123",
			proposedEnpUserId: "enp_456",
		}

		handlers.get("appointment-reassignment:requested")?.(payload)

		expect(listener).toHaveBeenCalledWith(payload)
		unsubscribe()
	})
})
