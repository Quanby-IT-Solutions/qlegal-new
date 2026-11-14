import { MetricsService } from "./metrics.service"

jest.mock("@/common/database/database.client", () => ({
	dbPool: {
		totalCount: 5,
		idleCount: 3,
		waitingCount: 0,
	},
}))

describe("MetricsService", () => {
	let service: MetricsService

	beforeEach(() => {
		service = new MetricsService()
	})

	afterEach(() => {
		service?.onModuleDestroy()
	})

	it("records HTTP request metrics and renders Prometheus text", async () => {
		service.observeHttpRequest({
			method: "GET",
			route: "/api/v1/health/ready",
			statusCode: 200,
			durationSeconds: 0.012,
		})
		service.observeHttpRequest({
			method: "GET",
			route: "/api/v1/health/ready",
			statusCode: 503,
			durationSeconds: 0.02,
		})

		const body = await service.renderPrometheus()
		expect(body).toContain("qlegal_http_requests_total")
		expect(body).toContain("qlegal_http_request_duration_seconds")
		expect(body).toContain("qlegal_http_errors_total")
		expect(body).toContain("qlegal_db_pool_total")
		expect(body).toContain("qlegal_nodejs_eventloop_lag")
	})

	it("tracks websocket and provider metrics", async () => {
		service.onWebsocketConnect()
		service.onWebsocketDisconnect()
		service.onWebsocketAuthRejected()
		service.observeProviderCall({
			provider: "hitpay",
			operation: "GET /payments",
			success: true,
			durationSeconds: 0.1,
		})

		const body = await service.renderPrometheus()
		expect(body).toContain("qlegal_websocket_connections")
		expect(body).toContain("qlegal_provider_calls_total")
		expect(body).toContain("qlegal_provider_call_duration_seconds")
	})

	it("counts upload location events by event and reason, separate from the lobby verdict counter", async () => {
		service.observeUploadLocationEvent({ event: "verify_allowed", reason: "in_philippines" })
		service.observeUploadLocationEvent({ event: "verify_allowed", reason: "in_philippines" })
		service.observeUploadLocationEvent({ event: "verify_blocked", reason: "vpn_detected" })
		service.observeUploadLocationEvent({ event: "enforcement_rejected", reason: "create" })

		const body = await service.renderPrometheus()
		expect(body).toContain("# TYPE qlegal_upload_location_events_total counter")
		expect(body).toContain(
			'qlegal_upload_location_events_total{event="verify_allowed",reason="in_philippines"} 2'
		)
		expect(body).toContain(
			'qlegal_upload_location_events_total{event="verify_blocked",reason="vpn_detected"} 1'
		)
		expect(body).toContain(
			'qlegal_upload_location_events_total{event="enforcement_rejected",reason="create"} 1'
		)
		// Upload events must not leak into the lobby verdict counter.
		expect(body).not.toMatch(/qlegal_session_location_verdicts_total\{[^}]*in_philippines/)
	})
})
