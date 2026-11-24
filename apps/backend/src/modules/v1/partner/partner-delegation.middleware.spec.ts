import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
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

describe("partner delegation marker (upload location bypass source, AC-58/AC-59)", () => {
	beforeEach(() => {
		mockGetAuth.mockClear()
		mockSelectRows.length = 0
	})

	async function run(headers: Record<string, string>, path = "/api/v1/document-review-requests") {
		const req = { method: "POST", originalUrl: path, headers } as unknown as Request & {
			partnerDelegation?: unknown
		}
		const json = jest.fn()
		const status = jest.fn(() => ({ json }))
		const next = jest.fn()
		const middleware = createPartnerDelegationMiddleware({ check: jest.fn() } as never)
		await middleware(
			req,
			{ status, headersSent: false } as unknown as Response,
			next as NextFunction
		)
		return { req, status, next }
	}

	it.each([
		["a user token with no API key", { "x-qlegal-user-token": "t" }],
		["a user token with an unknown API key", { "x-qlegal-user-token": "t", "x-api-key": "nope" }],
	])("never sets the marker for %s", async (_label, headers) => {
		mockSelectRows.push([]) // no matching API key
		const { req, status, next } = await run(headers)
		expect(status).toHaveBeenCalledWith(401)
		expect(next).not.toHaveBeenCalled()
		expect(req.partnerDelegation).toBeUndefined()
	})

	it("ignores forged bypass-looking headers when there is no user token", async () => {
		const { req, next } = await run({
			"x-api-key": "k",
			"x-partner-delegation": "true",
			"x-skip-location-check": "true",
			"x-skip-upload-location-check": "true",
			"idempotency-key": "7b9d8f0e-1c2a-4d3b-8e4f-5a6b7c8d9e0f",
			"user-agent": "QLegal Mobile/1.0",
		})
		expect(next).toHaveBeenCalledTimes(1)
		expect(req.partnerDelegation).toBeUndefined()
	})

	it("is assigned in exactly one place: the delegation middleware", () => {
		const root = join(__dirname, "..", "..", "..")
		const hits: string[] = []
		const walk = (dir: string) => {
			for (const name of readdirSync(dir)) {
				const full = join(dir, name)
				if (statSync(full).isDirectory()) walk(full)
				else if (/\.ts$/.test(name) && !/\.spec\.ts$/.test(name)) {
					if (/\.partnerDelegation\s*=[^=]/.test(readFileSync(full, "utf8"))) {
						hits.push(full.slice(root.length).replace(/\\/g, "/"))
					}
				}
			}
		}
		walk(root)
		expect(hits).toEqual(["/modules/v1/partner/partner-delegation.middleware.ts"])
	})
})
