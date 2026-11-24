import { ForbiddenException } from "@nestjs/common"
import { Test, type TestingModule } from "@nestjs/testing"

import { EventsWsMetricsService } from "./events-ws.metrics"
import { EventsService } from "./events.service"
import { loadDmSocketAccess } from "./lib/dm-membership"

jest.mock("./lib/dm-membership", () => ({ loadDmSocketAccess: jest.fn() }))

jest.mock("./events-ws.metrics", () => ({
	EventsWsMetricsService: class EventsWsMetricsService {
		onCrossUserReject = jest.fn()
	},
}))

describe("EventsService", () => {
	let service: EventsService
	let metrics: { onCrossUserReject: jest.Mock }
	const toMock = jest.fn().mockReturnThis()
	const exceptMock = jest.fn().mockReturnThis()
	const emitMock = jest.fn()
	const fetchSockets = jest.fn()
	const disconnectSockets = jest.fn()
	const inMock = jest.fn(() => ({ fetchSockets, disconnectSockets }))
	const mockServer = { to: toMock, except: exceptMock, emit: emitMock, in: inMock }

	beforeEach(async () => {
		toMock.mockClear()
		exceptMock.mockClear()
		emitMock.mockClear()
		inMock.mockClear()
		fetchSockets.mockReset()
		disconnectSockets.mockReset()
		toMock.mockReturnThis()
		exceptMock.mockReturnThis()

		const module: TestingModule = await Test.createTestingModule({
			providers: [EventsService, EventsWsMetricsService],
		}).compile()

		service = module.get(EventsService)
		metrics = module.get(EventsWsMetricsService)
		metrics.onCrossUserReject.mockClear()
		service.attachServer(mockServer as never)
	})

	it("emitToUser targets the user room and stamps eventId/emittedAtMs (SE-5)", () => {
		service.emitToUser("user-a", "test-event", { x: 1 })
		expect(toMock).toHaveBeenCalledWith("user:user-a")
		expect(emitMock).toHaveBeenCalledWith("test-event", {
			x: 1,
			eventId: expect.stringMatching(/[0-9a-f-]{36}/),
			emittedAtMs: expect.any(Number),
		})
	})

	it("emitToUser gives every emit call its own eventId", () => {
		service.emitToUser("user-a", "test-event", { x: 1 })
		service.emitToUser("user-b", "test-event", { x: 1 })
		const [first, second] = emitMock.mock.calls.map(call => call[1] as { eventId: string })
		expect(first!.eventId).not.toBe(second!.eventId)
	})

	it("emitToUser leaves non-object payloads and pre-stamped payloads alone", () => {
		service.emitToUser("user-a", "test-event", "plain")
		expect(emitMock).toHaveBeenLastCalledWith("test-event", "plain")

		service.emitToUser("user-a", "test-event", { eventId: "fixed", x: 2 })
		expect(emitMock).toHaveBeenLastCalledWith("test-event", { eventId: "fixed", x: 2 })
	})

	it("emitToUserScoped allows same user", () => {
		service.emitToUserScoped("user-a", "user-a", "ping", {})
		expect(toMock).toHaveBeenCalledWith("user:user-a")
		expect(metrics.onCrossUserReject).not.toHaveBeenCalled()
	})

	it("emitToUserScoped rejects cross-user", () => {
		expect(() => service.emitToUserScoped("user-a", "user-b", "ping", {})).toThrow(
			ForbiddenException
		)
		expect(metrics.onCrossUserReject).toHaveBeenCalledWith("user-a", "user-b", "ping")
		expect(toMock).not.toHaveBeenCalled()
	})

	describe("DM audience rooms (T-008 review M2)", () => {
		const access = loadDmSocketAccess as jest.MockedFunction<typeof loadDmSocketAccess>

		beforeEach(() => {
			access.mockReset()
		})

		it("sends a staff copy only to the staff room, never the customer room", () => {
			service.emitToDmAudience("c1", true, "cust-1", "dm:message", { id: "m1" })
			expect(toMock).toHaveBeenCalledWith("dm:c1:staff")
			expect(toMock).not.toHaveBeenCalledWith("dm:c1:customer")
			expect(exceptMock).toHaveBeenCalledWith("user:cust-1")
			expect(emitMock).toHaveBeenCalledWith("dm:message", { id: "m1" })
		})

		it("sends a customer copy only to the customer room", () => {
			service.emitToDmAudience("c1", false, "staff-1", "dm:read", { r: 1 })
			expect(toMock).toHaveBeenCalledWith("dm:c1:customer")
			expect(exceptMock).toHaveBeenCalledWith("user:staff-1")
		})

		it("sends audience-neutral frames to both rooms", () => {
			service.emitToDm("c1", "dm:message", { id: "sys" })
			expect(toMock).toHaveBeenCalledWith(["dm:c1:staff", "dm:c1:customer"])
		})

		it("on a role change moves sockets to the new audience room, or out when access is lost", async () => {
			const socket = {
				rooms: new Set(["sock-1", "user:u1", "dm:direct:staff", "dm:team:staff", "session:x"]),
				leave: jest.fn(),
				join: jest.fn(),
			}
			fetchSockets.mockResolvedValue([socket])
			access.mockImplementation(async (_userId, conversationId) =>
				conversationId === "direct"
					? { allowed: true, viewerIsStaff: false }
					: { allowed: false, viewerIsStaff: false }
			)

			await service.onUserRoleChanged("u1", { roleLabel: "User" })

			expect(inMock).toHaveBeenCalledWith("user:u1")
			expect(access).toHaveBeenCalledWith("u1", "direct")
			expect(access).toHaveBeenCalledWith("u1", "team")
			expect(socket.leave).toHaveBeenCalledWith("dm:direct:staff")
			expect(socket.leave).toHaveBeenCalledWith("dm:team:staff")
			expect(socket.join).toHaveBeenCalledTimes(1)
			expect(socket.join).toHaveBeenCalledWith("dm:direct:customer")
			expect(socket.leave).not.toHaveBeenCalledWith("session:x")
			expect(emitMock).toHaveBeenCalledWith(
				"role:changed",
				expect.objectContaining({ roleLabel: "User" })
			)
			expect(disconnectSockets).not.toHaveBeenCalled()
		})

		it("disconnects the user's sockets when the room re-check fails (fail closed)", async () => {
			const socket = {
				rooms: new Set(["sock-1", "user:u1", "dm:team:staff"]),
				leave: jest.fn(),
				join: jest.fn(),
			}
			fetchSockets.mockResolvedValue([socket])
			access.mockRejectedValue(new Error("db down"))

			await expect(service.onUserRoleChanged("u1", { roleLabel: "User" })).resolves.toBeUndefined()

			expect(inMock).toHaveBeenLastCalledWith("user:u1")
			expect(disconnectSockets).toHaveBeenCalledWith(true)
			expect(socket.join).not.toHaveBeenCalled()
		})
	})
})
