import {
	BadRequestException,
	HttpException,
	HttpStatus,
	InternalServerErrorException,
	type ArgumentsHost,
} from "@nestjs/common"
import * as Sentry from "@sentry/nestjs"

import { env } from "@/config/env.config"

import { HttpExceptionFilter } from "./http-exception.filter"

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "production" },
}))

jest.mock("@sentry/nestjs", () => ({
	captureException: jest.fn(),
}))

const mockEnv = env as unknown as { NODE_ENV: "development" | "production" | "test" }

function runFilter(exception: HttpException) {
	const json = jest.fn()
	const status = jest.fn(() => ({ json }))
	const host = {
		switchToHttp: () => ({
			getResponse: () => ({ status }),
		}),
	} as unknown as ArgumentsHost

	new HttpExceptionFilter().catch(exception, host)

	return {
		status,
		json,
		body: json.mock.calls[0]?.[0] as {
			success: false
			error: { code: string; message: string | string[]; details?: Record<string, unknown> }
			timestamp: string
		},
	}
}

describe("HttpExceptionFilter", () => {
	beforeEach(() => {
		mockEnv.NODE_ENV = "production"
		jest.clearAllMocks()
	})

	it("whitelists production error details and strips arbitrary exception keys", () => {
		const exception = new HttpException(
			{
				message: "Invalid request",
				statusCode: 400,
				debugSql: "select secret from users",
				stackContext: { file: "internal.ts" },
				issues: [{ path: ["email"], message: "Invalid email" }],
				error: { message: "Nested message", code: "BAD_REQUEST" },
			},
			HttpStatus.BAD_REQUEST
		)

		const { body } = runFilter(exception)

		expect(body.error).toEqual({
			code: "HttpException",
			message: "Invalid request",
			details: {
				code: "BAD_REQUEST",
				issues: [{ path: ["email"], message: "Invalid email" }],
			},
		})
	})

	it("preserves full non-standard details outside production", () => {
		mockEnv.NODE_ENV = "development"
		const exception = new HttpException(
			{
				message: "Invalid request",
				statusCode: 400,
				debugSql: "select secret from users",
				stackContext: { file: "internal.ts" },
			},
			HttpStatus.BAD_REQUEST
		)

		const { body } = runFilter(exception)

		expect(body.error.details).toEqual({
			debugSql: "select secret from users",
			stackContext: { file: "internal.ts" },
		})
	})

	it("does not invent details for standard bad request responses", () => {
		const { body } = runFilter(new BadRequestException("Bad input"))

		expect(body.error).toEqual({
			code: "BadRequestException",
			message: "Bad input",
		})
	})

	it("reports 5xx exceptions to Sentry", () => {
		const exception = new InternalServerErrorException("boom")

		runFilter(exception)

		expect(Sentry.captureException).toHaveBeenCalledWith(exception)
	})

	it("does not report 4xx exceptions to Sentry", () => {
		runFilter(new BadRequestException("Bad input"))

		expect(Sentry.captureException).not.toHaveBeenCalled()
	})
})
