import { HttpException, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { rethrowOrpcAsHttpException, runOrpcHandler } from "./http-exception-to-orpc"

jest.mock("@sentry/nestjs", () => ({
	captureException: jest.fn(),
}))

describe("rethrowOrpcAsHttpException", () => {
	it("turns a forbidden oRPC error into an HTTP exception with the same message", () => {
		expect.assertions(2)
		try {
			rethrowOrpcAsHttpException(
				new ORPCError("FORBIDDEN", {
					message: "Notarization for this law firm is limited to the firm's notaries.",
				})
			)
		} catch (error) {
			expect(error).toBeInstanceOf(HttpException)
			expect((error as HttpException).getStatus()).toBe(403)
		}
	})

	it("rethrows errors that are not oRPC errors", () => {
		const error = new Error("database down")
		expect(() => rethrowOrpcAsHttpException(error)).toThrow(error)
	})

	it("logs an unexpected handler error instead of only reporting it", async () => {
		const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		const boom = new Error("Notary signature is missing")
		await expect(runOrpcHandler(async () => Promise.reject(boom))).rejects.toBe(boom)
		expect(errorSpy).toHaveBeenCalledWith("Error: Notary signature is missing")
		errorSpy.mockRestore()
	})
})
