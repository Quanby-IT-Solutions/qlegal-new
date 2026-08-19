import { afterEach, describe, expect, it, vi } from "vitest"

import { destroyQlegalSocket, getQlegalSocket } from "./ws-client"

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
})
