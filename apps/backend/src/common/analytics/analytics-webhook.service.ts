import {
	Inject,
	Injectable,
	Logger,
	type CallHandler,
	type ExecutionContext,
	type NestInterceptor,
	type OnApplicationBootstrap,
	type OnApplicationShutdown,
} from "@nestjs/common"
import { tap, type Observable } from "rxjs"

import { AnalyticsWebhookSender, statusFromUnknownError } from "./analytics-webhook"

export type AnalyticsErrorSink = {
	readonly enabled: boolean
	captureServerError(request: unknown, status: number): void
}

@Injectable()
export class AnalyticsWebhookService
	implements AnalyticsErrorSink, OnApplicationBootstrap, OnApplicationShutdown
{
	private readonly logger = new Logger(AnalyticsWebhookService.name)
	private readonly sender = new AnalyticsWebhookSender({
		env: process.env,
		onDeliveryFailure: detail => {
			this.logger.warn(`Analytics webhook delivery failed (${detail})`)
		},
	})

	get enabled(): boolean {
		return this.sender.enabled
	}

	onApplicationBootstrap(): void {
		try {
			this.sender.noteProcessStart()
		} catch {
			// A telemetry failure must not block bootstrap.
		}
	}

	async onApplicationShutdown(): Promise<void> {
		try {
			await this.sender.noteProcessStopAndFlush()
		} catch {
			// A telemetry failure must not block shutdown.
		}
	}

	captureServerError(request: unknown, status: number): void {
		try {
			this.sender.captureServerError(request, status)
		} catch {
			// Never throw into the request path.
		}
	}
}

/**
 * Observes HTTP 5xx responses, including unhandled exceptions, and rethrows.
 * Does not write the response or change existing logging.
 */
@Injectable()
export class AnalyticsErrorInterceptor implements NestInterceptor {
	constructor(@Inject(AnalyticsWebhookService) private readonly analytics: AnalyticsErrorSink) {}

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		if (!this.analytics.enabled || context.getType() !== "http") return next.handle()

		let request: unknown
		let response: { statusCode?: number }
		try {
			const http = context.switchToHttp()
			request = http.getRequest()
			response = http.getResponse<{ statusCode?: number }>()
		} catch {
			return next.handle()
		}

		return next.handle().pipe(
			tap({
				next: () => {
					this.observe(request, response.statusCode)
				},
				error: (error: unknown) => {
					this.observe(request, statusFromUnknownError(error))
				},
			})
		)
	}

	private observe(request: unknown, status: unknown): void {
		try {
			if (typeof status !== "number" || status < 500) return
			this.analytics.captureServerError(request, status)
		} catch {
			// Never replace the original exception.
		}
	}
}
