import type { NextFunction, Request, Response } from "express"

import { createPartnerDelegationMiddleware } from "./partner-delegation.middleware"

const mockGetAuth = jest.fn()
const mockSelectRows: unknown[][] = []
jest.mock("@repo/auth", () => ({ getAuth: () => mockGetAuth() }))
jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => {
			const chain = {
				from: () => chain,
				innerJoin: () => chain,
				where: () => chain,
				limit: async () => mockSelectRows.shift() ?? [],
			}
			return chain
		},
	},
}))

describe("connection-only credential isolation", () => {
	beforeEach(() => {
		mockGetAuth.mockClear()
		mockSelectRows.length = 0
	})
	it.each([
		["POST", "/api/v1/files/for-open-upload"],
		["POST", "/api/v1/document-review-requests"],
		["GET", "/api/v1/wallet/client"],
		["POST", "/api/v1/quicksign/project/send"],
	])(
		"rejects a phase-one token for %s %s before creating an auth session",
		async (method, path) => {
			mockSelectRows.push(
				[{ id: "partner-1", name: "DMS", scopes: ["notarization"] }],
				[{ id: "link-1", userId: "nph-1", userDeletedAt: null, accessMode: "connection_only" }]
			)
			const req = {
				method,
				originalUrl: path,
				headers: { "x-api-key": "test-key", "x-qlegal-user-token": "test-user-token" },
			} as unknown as Request
			const json = jest.fn()
			const status = jest.fn(() => ({ json }))
			const next = jest.fn()
			const rateLimit = { check: jest.fn() }
			const middleware = createPartnerDelegationMiddleware(rateLimit as never)
			await middleware(
				req,
				{ status, headersSent: false } as unknown as Response,
				next as NextFunction
			)
			expect(status).toHaveBeenCalledWith(403)
			expect(next).not.toHaveBeenCalled()
			expect(mockGetAuth).not.toHaveBeenCalled()
			expect(rateLimit.check).not.toHaveBeenCalled()
		}
	)
})
