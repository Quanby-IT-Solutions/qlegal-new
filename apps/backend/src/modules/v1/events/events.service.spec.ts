import { ForbiddenException } from "@nestjs/common"
import { Test, type TestingModule } from "@nestjs/testing"

import { EventsWsMetricsService } from "./events-ws.metrics"
import { EventsService } from "./events.service"

jest.mock("./events-ws.metrics", () => ({
	EventsWsMetricsService: class EventsWsMetricsService {
		onCrossUserReject = jest.fn()
	},
}))

describe("EventsService", () => {
	let service: EventsService
	let metrics: { onCrossUserReject: jest.Mock }
	const toMock = jest.fn().mockReturnThis()
	const emitMock = jest.fn()
	const mockServer = { to: toMock, emit: emitMock }

	beforeEach(async () => {
		toMock.mockClear()
		emitMock.mockClear()
		toMock.mockReturnThis()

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
})
