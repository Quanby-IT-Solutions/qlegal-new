import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common"
import { collectDefaultMetrics, Counter, Gauge, Histogram, Registry } from "prom-client"

import { dbPool } from "@/common/database/database.client"

import { bindLocationMetrics } from "./observe-location-verdict"
import { bindProviderMetrics } from "./observe-provider-call"

@Injectable()
export class MetricsService implements OnModuleInit, OnModuleDestroy {
	readonly registry = new Registry()

	readonly httpRequestsTotal: Counter<"method" | "route" | "status_class">
	readonly httpRequestDurationSeconds: Histogram<"method" | "route" | "status_class">
	readonly httpErrorsTotal: Counter<"method" | "route" | "status_class">
	readonly websocketConnections: Gauge
	readonly websocketConnectTotal: Counter
	readonly websocketDisconnectTotal: Counter
	readonly websocketAuthRejectedTotal: Counter
	readonly providerCallsTotal: Counter<"provider" | "operation" | "result">
	readonly providerCallDurationSeconds: Histogram<"provider" | "operation">
	readonly dbPoolTotal: Gauge
	readonly dbPoolIdle: Gauge
	readonly dbPoolWaiting: Gauge
	readonly sessionLocationVerdictsTotal: Counter<"reason" | "error_code" | "allowed">
	readonly sessionLocationAdvisorySignalsTotal: Counter<"signal">
	readonly uploadLocationEventsTotal: Counter<"event" | "reason">

	private poolStatsTimer: ReturnType<typeof setInterval> | undefined
	private activeWebsocketConnections = 0

	constructor() {
		collectDefaultMetrics({
			register: this.registry,
			prefix: "qlegal_",
		})

		this.httpRequestsTotal = new Counter({
			name: "qlegal_http_requests_total",
			help: "Total HTTP requests",
			labelNames: ["method", "route", "status_class"],
			registers: [this.registry],
		})

		this.httpRequestDurationSeconds = new Histogram({
			name: "qlegal_http_request_duration_seconds",
			help: "HTTP request duration in seconds",
			labelNames: ["method", "route", "status_class"],
			buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
			registers: [this.registry],
		})

		this.httpErrorsTotal = new Counter({
			name: "qlegal_http_errors_total",
			help: "HTTP responses with 4xx or 5xx status",
			labelNames: ["method", "route", "status_class"],
			registers: [this.registry],
		})

		this.websocketConnections = new Gauge({
			name: "qlegal_websocket_connections",
			help: "Active WebSocket connections",
			registers: [this.registry],
		})

		this.websocketConnectTotal = new Counter({
			name: "qlegal_websocket_connect_total",
			help: "Total WebSocket connections accepted",
			registers: [this.registry],
		})

		this.websocketDisconnectTotal = new Counter({
			name: "qlegal_websocket_disconnect_total",
			help: "Total WebSocket disconnects",
			registers: [this.registry],
		})

		this.websocketAuthRejectedTotal = new Counter({
			name: "qlegal_websocket_auth_rejected_total",
			help: "Total WebSocket auth rejections",
			registers: [this.registry],
		})

		this.providerCallsTotal = new Counter({
			name: "qlegal_provider_calls_total",
			help: "Outbound provider calls",
			labelNames: ["provider", "operation", "result"],
			registers: [this.registry],
		})

		this.providerCallDurationSeconds = new Histogram({
			name: "qlegal_provider_call_duration_seconds",
			help: "Outbound provider call duration in seconds",
			labelNames: ["provider", "operation"],
			buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30],
			registers: [this.registry],
		})

		this.dbPoolTotal = new Gauge({
			name: "qlegal_db_pool_total",
			help: "PostgreSQL pool clients currently checked out or idle",
			registers: [this.registry],
		})

		this.dbPoolIdle = new Gauge({
			name: "qlegal_db_pool_idle",
			help: "Idle PostgreSQL pool clients",
			registers: [this.registry],
		})

		this.dbPoolWaiting = new Gauge({
			name: "qlegal_db_pool_waiting",
			help: "Queued waiters for PostgreSQL pool clients",
			registers: [this.registry],
		})

		this.sessionLocationVerdictsTotal = new Counter({
			name: "qlegal_session_location_verdicts_total",
			help: "Lobby location verification outcomes, by reason",
			labelNames: ["reason", "error_code", "allowed"],
			registers: [this.registry],
		})

		this.sessionLocationAdvisorySignalsTotal = new Counter({
			name: "qlegal_session_location_advisory_signals_total",
			help:
				"Weak IP-reputation signals seen but deliberately not blocked. A sustained " +
				"rise means a provider reclassified address space and the tolerance is now " +
				"load-bearing — check it before the next gate change.",
			labelNames: ["signal"],
			registers: [this.registry],
		})

		this.uploadLocationEventsTotal = new Counter({
			name: "qlegal_upload_location_events_total",
			help:
				"Client upload location gate: verify outcomes (verify_allowed / verify_blocked, by " +
				"location reason) and server enforcement rejections (enforcement_rejected, by caller).",
			labelNames: ["event", "reason"],
			registers: [this.registry],
		})

		this.refreshPoolStats()
		this.poolStatsTimer = setInterval(() => this.refreshPoolStats(), 5_000)
		this.poolStatsTimer.unref?.()
	}

	onModuleInit(): void {
		bindProviderMetrics(this)
		bindLocationMetrics(this)
	}

	onModuleDestroy(): void {
		if (this.poolStatsTimer) clearInterval(this.poolStatsTimer)
		this.registry.clear()
	}

	/** Record one lobby location outcome. Labels stay low-cardinality by design. */
	observeLocationVerdict(args: {
		reason: string
		allowed: boolean
		errorCode?: string | null
	}): void {
		this.sessionLocationVerdictsTotal.inc({
			reason: args.reason,
			error_code: args.errorCode ?? "none",
			allowed: String(args.allowed),
		})
	}

	/** Record one upload-gate event. Labels stay low-cardinality by design. */
	observeUploadLocationEvent(args: { event: string; reason: string }): void {
		this.uploadLocationEventsTotal.inc({ event: args.event, reason: args.reason })
	}

	/** Record a weak reputation signal that was observed but not acted on. */
	observeLocationAdvisorySignal(signal: string): void {
		this.sessionLocationAdvisorySignalsTotal.inc({ signal })
	}

	observeHttpRequest(args: {
		method: string
		route: string
		statusCode: number
		durationSeconds: number
	}): void {
		const statusClass = `${Math.floor(args.statusCode / 100)}xx`
		const labels = {
			method: args.method.toUpperCase(),
			route: args.route,
			status_class: statusClass,
		}
		this.httpRequestsTotal.inc(labels)
		this.httpRequestDurationSeconds.observe(labels, args.durationSeconds)
		if (args.statusCode >= 400) {
			this.httpErrorsTotal.inc(labels)
		}
	}

	onWebsocketConnect(): void {
		this.activeWebsocketConnections++
		this.websocketConnections.set(this.activeWebsocketConnections)
		this.websocketConnectTotal.inc()
	}

	onWebsocketDisconnect(): void {
		this.activeWebsocketConnections = Math.max(0, this.activeWebsocketConnections - 1)
		this.websocketConnections.set(this.activeWebsocketConnections)
		this.websocketDisconnectTotal.inc()
	}

	onWebsocketAuthRejected(): void {
		this.websocketAuthRejectedTotal.inc()
	}

	observeProviderCall(args: {
		provider: string
		operation: string
		success: boolean
		durationSeconds: number
	}): void {
		this.providerCallsTotal.inc({
			provider: args.provider,
			operation: args.operation,
			result: args.success ? "success" : "error",
		})
		this.providerCallDurationSeconds.observe(
			{ provider: args.provider, operation: args.operation },
			args.durationSeconds
		)
	}

	async renderPrometheus(): Promise<string> {
		this.refreshPoolStats()
		return this.registry.metrics()
	}

	contentType(): string {
		return this.registry.contentType
	}

	private refreshPoolStats(): void {
		try {
			this.dbPoolTotal.set(dbPool.totalCount)
			this.dbPoolIdle.set(dbPool.idleCount)
			this.dbPoolWaiting.set(dbPool.waitingCount)
		} catch {
			// Pool may be unavailable in focused unit tests.
		}
	}
}
