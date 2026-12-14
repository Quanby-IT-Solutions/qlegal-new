import {
	Catch,
	HttpException,
	Inject,
	Logger,
	Optional,
	type ArgumentsHost,
	type ExceptionFilter,
} from "@nestjs/common"
import * as Sentry from "@sentry/nestjs"
import { ZodSerializationException } from "nestjs-zod"
import { ZodError } from "zod"

import { AnalyticsWebhookService } from "@/common/analytics/analytics-webhook.service"
import { env } from "@/config/env.config"

const PRODUCTION_DETAIL_KEYS = new Set(["code", "issues", "validationIssues"])

function filterProductionDetails(
	details: Record<string, unknown>
): Record<string, unknown> | undefined {
	const safeDetails = Object.fromEntries(
		Object.entries(details).filter(([key]) => PRODUCTION_DETAIL_KEYS.has(key))
	)
	return Object.keys(safeDetails).length > 0 ? safeDetails : undefined
}

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
	private readonly logger = new Logger(HttpExceptionFilter.name)

	constructor(
		@Optional()
		@Inject(AnalyticsWebhookService)
		private readonly analytics?: AnalyticsWebhookService
	) {}

	catch(exception: HttpException, host: ArgumentsHost) {
		const ctx = host.switchToHttp()
		const response = ctx.getResponse()
		const status = exception.getStatus()
		const exceptionResponse = exception.getResponse()

		// 5xx only: 4xx are expected client errors and would drown real faults in noise.
		if (status >= 500) {
			Sentry.captureException(exception)
		}

		// Log Zod serialization errors
		if (exception instanceof ZodSerializationException) {
			const zodError = exception.getZodError()
			if (zodError instanceof ZodError) {
				this.logger.error(`ZodSerializationException: ${zodError.message}`)
			}
		}

		// Extract error details
		let message: string | string[]
		let details: Record<string, unknown> | undefined

		if (typeof exceptionResponse === "string") {
			message = exceptionResponse
		} else if (typeof exceptionResponse === "object" && exceptionResponse !== null) {
			const responseObj = exceptionResponse as Record<string, unknown>
			const nestedError = responseObj.error
			const nestedMessage =
				nestedError &&
				typeof nestedError === "object" &&
				nestedError !== null &&
				typeof (nestedError as Record<string, unknown>).message === "string"
					? ((nestedError as Record<string, unknown>).message as string)
					: undefined
			message = (responseObj.message as string | string[]) || nestedMessage || exception.message

			// Only include details if there's meaningful extra info beyond message/statusCode/error
			const extraDetails = Object.fromEntries(
				Object.entries(responseObj).filter(
					([key]) => !["message", "statusCode", "error", "success"].includes(key)
				)
			)
			if (Object.keys(extraDetails).length > 0) {
				details = extraDetails
			}
			if (nestedError && typeof nestedError === "object" && nestedError !== null) {
				const nested = nestedError as Record<string, unknown>
				if (typeof nested.code === "string" && nested.code.trim()) {
					details = { ...details, code: nested.code.trim() }
				}
			}
		} else {
			message = exception.message
		}

		// Consistent error response format
		const errorObject: Record<string, unknown> = {
			code: exception.constructor.name,
			message,
		}

		if (details) {
			const responseDetails =
				env.NODE_ENV === "production" ? filterProductionDetails(details) : details
			if (responseDetails) {
				errorObject.details = responseDetails
			}
		}

		const errorResponse = {
			success: false,
			error: errorObject,
			timestamp: new Date().toISOString(),
		}

		response.status(status).json(errorResponse)
		this.reportServerError(host, status)
	}

	/** Side channel only. Runs after the response is written and must not change it. */
	private reportServerError(host: ArgumentsHost, status: number): void {
		if (!this.analytics || status < 500) return
		try {
			const http = host.switchToHttp() as { getRequest?: () => unknown }
			if (typeof http.getRequest !== "function") return
			this.analytics.captureServerError(http.getRequest(), status)
		} catch {
			// Analytics must not change the error response or the logs above.
		}
	}
}
