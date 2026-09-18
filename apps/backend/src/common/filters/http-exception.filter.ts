import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common"
import { ZodSerializationException } from "nestjs-zod"
import { ZodError } from "zod"

import { env } from "@/config/env.config"

/**
 * Detail keys that survive to the client in production.
 *
 * `reason` and `vendor` are here for the notarized-PDF 425, whose single sentence reads the
 * same for opposite causes — a document nobody sealed, and a sealed document our own check
 * refused. Both are strings this codebase authors from a fixed set; neither carries a token,
 * a link, or a signer. Stripping them in production is what made the failure only
 * diagnosable from server logs, which is precisely where nobody debugging the browser looks.
 */
const PRODUCTION_DETAIL_KEYS = new Set([
	"code",
	"issues",
	"validationIssues",
	"reason",
	"vendor",
])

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

	catch(exception: HttpException, host: ArgumentsHost) {
		const ctx = host.switchToHttp()
		const response = ctx.getResponse()
		const status = exception.getStatus()
		const exceptionResponse = exception.getResponse()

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
	}
}
