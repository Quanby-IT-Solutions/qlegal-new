import type { NextFunction, Request, Response } from "express"

import { SessionContextMiddleware } from "./session-context.middleware"

jest.mock("./session-context.service", () => ({
	SessionContextService: class SessionContextService {},
}))

describe("SessionContextMiddleware", () => {
	const resolveForRequest = jest.fn()
	const middleware = new SessionContextMiddleware({ resolveForRequest } as never)

	beforeEach(() => {
		jest.clearAllMocks()
		resolveForRequest.mockResolvedValue(null)
	})

	async function run(originalUrl: string): Promise<jest.Mock> {
		const next = jest.fn()
		middleware.use({ originalUrl } as Request, {} as Response, next as NextFunction)
		await Promise.resolve()
		return next
	}

	it("resolves session context for a protected route containing an auth query substring", async () => {
		const next = await run("/api/v1/profile/dashboard?_=/auth/")

		expect(resolveForRequest).toHaveBeenCalledTimes(1)
		expect(next).toHaveBeenCalledWith()
	})

	it("continues to skip genuine versioned auth paths", async () => {
		const next = await run("/api/v1/auth/sign-in?callbackURL=%2Fdashboard")

		expect(resolveForRequest).not.toHaveBeenCalled()
		expect(next).toHaveBeenCalledWith()
	})

	it("does not skip paths that merely start with a similar auth segment", async () => {
		await run("/api/v1/authentic/profile")

		expect(resolveForRequest).toHaveBeenCalledTimes(1)
	})

	it("resolves the bootstrap route so deactivated accounts can receive account status", async () => {
		const next = await run("/api/v1/profile/bootstrap")

		expect(resolveForRequest).toHaveBeenCalledTimes(1)
		expect(next).toHaveBeenCalledWith()
	})
})
