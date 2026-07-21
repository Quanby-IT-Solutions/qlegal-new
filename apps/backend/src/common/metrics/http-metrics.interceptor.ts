import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common"
import type { Request, Response } from "express"
import { Observable, tap } from "rxjs"

import { MetricsService } from "./metrics.service"

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
	constructor(private readonly metrics: MetricsService) {}

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		if (context.getType() !== "http") return next.handle()

		const http = context.switchToHttp()
		const request = http.getRequest<Request>()
		const response = http.getResponse<Response>()
		const started = process.hrtime.bigint()
		const route = this.resolveRoute(request)

		if (route === "/api/v1/metrics" || route.endsWith("/metrics")) {
			return next.handle()
		}

		return next.handle().pipe(
			tap({
				next: () => this.record(request, response, route, started),
				error: () => this.record(request, response, route, started),
			})
		)
	}

	private record(request: Request, response: Response, route: string, started: bigint): void {
		const durationSeconds = Number(process.hrtime.bigint() - started) / 1e9
		const statusCode = response.statusCode || 500
		this.metrics.observeHttpRequest({
			method: request.method,
			route,
			statusCode,
			durationSeconds,
		})
	}

	private resolveRoute(request: Request): string {
		const routePath = request.route?.path
		if (typeof routePath === "string" && routePath.length > 0) {
			const base = request.baseUrl || ""
			return `${base}${routePath}`
		}
		const raw = request.originalUrl?.split("?")[0] || request.url || "unknown"
		return raw.replace(/\/[0-9a-f-]{8,}(?=\/|$)/gi, "/:id")
	}
}
