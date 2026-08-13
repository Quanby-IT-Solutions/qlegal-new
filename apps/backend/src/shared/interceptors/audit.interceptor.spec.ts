import type { CallHandler, ExecutionContext } from "@nestjs/common"
import type { Reflector } from "@nestjs/core"
import type { Request } from "express"
import { lastValueFrom, of } from "rxjs"

import { db } from "../../common/database/database.client"
import { AuditInterceptor, resolveAuditTarget } from "./audit.interceptor"

jest.mock("@repo/db/schema", () => ({
	auditEvents: {},
}))

jest.mock("../../common/database/database.client", () => ({
	db: {
		insert: jest.fn(),
	},
}))

const mockDb = db as unknown as { insert: jest.Mock }

function req(overrides: Partial<Request> & { body?: unknown } = {}): Request {
	return {
		originalUrl: "/api/v1/test",
		url: "/api/v1/test",
		params: {},
		query: {},
		qlegalSessionContext: {
			userId: "actor-1",
			sessionId: "session-1",
			role: "enp",
			subOrgIds: ["sub-org-1"],
			complianceAuditAccess: false,
		},
		...overrides,
	} as Request
}

describe("resolveAuditTarget", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("captures targetId from route params for REST-style audited mutations", () => {
		const resolved = resolveAuditTarget(
			req({ params: { id: "file-1" } }),
			{ eventType: "files.soft_deleted", targetTable: "file_objects" },
			undefined
		)

		expect(resolved.targetId).toBe("file-1")
		expect(resolved.payload.auditTarget).toEqual({
			kind: "single",
			source: "route-param",
		})
	})

	it("captures targetId from a response entity id", () => {
		const resolved = resolveAuditTarget(
			req(),
			{ eventType: "registry.act_created", targetTable: "registry_acts" },
			{ id: "act-1", title: "Deed of Sale" }
		)

		expect(resolved.targetId).toBe("act-1")
		expect(resolved.payload.auditTarget).toEqual({
			kind: "single",
			source: "response",
		})
	})

	it("captures targetId from a response runId", () => {
		const resolved = resolveAuditTarget(
			req(),
			{ eventType: "contract_copilot.create", targetTable: "contract_copilot_runs" },
			{ runId: "run-1", draft: "Contract draft" }
		)

		expect(resolved.targetId).toBe("run-1")
		expect(resolved.payload.auditTarget).toEqual({
			kind: "single",
			source: "response",
		})
	})

	it("uses explicit response paths for nonstandard response ids", () => {
		const resolved = resolveAuditTarget(
			req(),
			{
				eventType: "contract_ai.analyze",
				targetTable: "file_objects",
				targetIdResponsePath: "fileObjectId",
			},
			{ id: "analysis-1", fileObjectId: "file-1" }
		)

		expect(resolved.targetId).toBe("file-1")
		expect(resolved.payload.auditTarget).toEqual({
			kind: "single",
			source: "response",
		})
	})

	it("applies the composite target convention for multi-record mutations", () => {
		const resolved = resolveAuditTarget(
			req(),
			{
				eventType: "registry.sc_bulk_sync",
				targetTable: "registry_acts",
				compositeTarget: {
					prefix: "multi:registry_acts",
					responsePaths: ["results.actId"],
				},
			},
			{
				results: [
					{ actId: "act-2", success: true },
					{ actId: "act-1", success: false },
				],
			}
		)

		expect(resolved.targetId).toMatch(/^multi:registry_acts:[a-f0-9]{16}$/)
		expect(resolved.payload.auditTarget).toEqual({
			kind: "composite",
			source: "multi:registry_acts",
			components: {
				"response.results.actId": ["act-1", "act-2"],
			},
			targetIds: ["act-1", "act-2"],
		})
	})

	it("applies composite targets with actor-scoped request components", () => {
		const resolved = resolveAuditTarget(
			req({ body: { bookYearKey: "2026-08", destination: "scp" } }),
			{
				eventType: "registry.monthly_book_submit_requested",
				targetTable: "registry_acts",
				compositeTarget: {
					prefix: "monthly-book:registry_acts",
					requestPaths: ["bookYearKey", "destination"],
					includeActor: true,
				},
			},
			{ status: "placeholder" }
		)

		expect(resolved.targetId).toMatch(/^monthly-book:registry_acts:[a-f0-9]{16}$/)
		expect(resolved.payload.auditTarget).toEqual({
			kind: "composite",
			source: "monthly-book:registry_acts",
			components: {
				"request.bookYearKey": "2026-08",
				"request.destination": "scp",
				"actorUserId": "actor-1",
			},
			targetIds: ["2026-08", "actor-1", "scp"],
		})
	})
})

describe("AuditInterceptor", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("writes the resolved targetId into the audit row", async () => {
		const values = jest.fn().mockResolvedValue(undefined)
		mockDb.insert.mockReturnValue({ values })

		const reflector = {
			get: jest.fn().mockReturnValue({
				eventType: "files.soft_deleted",
				targetTable: "file_objects",
			}),
		} as unknown as Reflector
		const request = req({ params: { id: "file-1" } })
		const context = {
			getHandler: jest.fn(),
			switchToHttp: jest.fn().mockReturnValue({
				getRequest: jest.fn().mockReturnValue(request),
			}),
		} as unknown as ExecutionContext
		const next = {
			handle: jest.fn().mockReturnValue(of({ ok: true })),
		} as unknown as CallHandler

		const interceptor = new AuditInterceptor(reflector)
		await lastValueFrom(interceptor.intercept(context, next))

		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: "actor-1",
				eventType: "files.soft_deleted",
				targetTable: "file_objects",
				targetId: "file-1",
				payload: {
					path: "/api/v1/test",
					auditTarget: {
						kind: "single",
						source: "route-param",
					},
				},
			})
		)
	})
})
