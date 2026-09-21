import { ArgumentsHost, BadRequestException, HttpException, HttpStatus } from "@nestjs/common"

import { env } from "@/config/env.config"

import { HttpExceptionFilter } from "./http-exception.filter"

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "production" },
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

	it("carries the notarized-PDF diagnosis to the client in production", () => {
		// The shape `streamQuicksignNotarizedPdf` throws. `reason` and `vendor` sit at the top
		// level deliberately: this filter reads its response from the exception body's own keys
		// and lifts only `error.code` out of a nested error, so the same fields under
		// `error.details` are dropped before the wire. They were, and the diagnosis existed on
		// the server for days without once reaching a browser.
		mockEnv.NODE_ENV = "production"

		const { body } = runFilter(
			new HttpException(
				{
					message: "DocOnChain has not published the sealed notarized PDF yet.",
					reason: "the vault returned a PDF that failed our seal check",
					vendor: "DocOnChain",
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message: "DocOnChain has not published the sealed notarized PDF yet.",
					},
				},
				425
			)
		)

		expect(body.error.details?.reason).toBe("the vault returned a PDF that failed our seal check")
		expect(body.error.details?.vendor).toBe("DocOnChain")
		// The stable code still travels beside them — `FailureMapper` on mobile branches on it.
		expect(body.error.details?.code).toBe("NOTARIZED_PDF_NOT_READY")
	})

	it("still strips details it was never meant to publish", () => {
		mockEnv.NODE_ENV = "production"

		const { body } = runFilter(
			new HttpException(
				{ message: "nope", reason: "safe", signerEmail: "someone@example.com", token: "secret" },
				425
			)
		)

		expect(body.error.details?.reason).toBe("safe")
		expect(body.error.details?.signerEmail).toBeUndefined()
		expect(body.error.details?.token).toBeUndefined()
	})
})
