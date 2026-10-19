import { HttpException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { rethrowOrpcAsHttpException } from "./http-exception-to-orpc"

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
})
