import type { CallHandler, ExecutionContext } from "@nestjs/common"
import type { Request } from "express"
import { lastValueFrom, of } from "rxjs"

import { db } from "../../common/database/database.client"
import { persistAuditEvent } from "../audit/audit-event-persistence"
import type { AuditEventConfig } from "../decorators/audit-event.decorator"
import { AuditInterceptor } from "./audit.interceptor"

jest.mock("../../common/database/database.client", () => ({
	db: {
		insert: jest.fn(),
	},
}))

function createRequest(overrides: Partial<Request> = {}): Request {
	return {
		params: {},
		body: {},
		query: {},
		originalUrl: "/api/v1/test",
		url: "/api/v1/test",
		qlegalSessionContext: {
			userId: "actor-1",
			sessionId: "session-1",
			role: "admin",
			subOrgIds: ["sub-1"],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		},
		...overrides,
	} as unknown as Request
}

describe("AuditInterceptor target id extraction", () => {
	const values = jest.fn().mockResolvedValue(undefined)
	let interceptor: AuditInterceptor

	beforeEach(() => {
		jest.clearAllMocks()
		;(db.insert as jest.Mock).mockReturnValue({ values })
		interceptor = new AuditInterceptor({ get: jest.fn() } as never)
	})

	async function persist(
		req: Request,
		meta: AuditEventConfig,
		response: unknown = undefined
	): Promise<Record<string, unknown>> {
		await persistAuditEvent(req, meta, response)
		return values.mock.calls[0]![0] as Record<string, unknown>
	}

	it("captures targetId from route params", async () => {
		const row = await persist(
			createRequest({ params: { id: "file-1" } as never }),
			{ eventType: "files.soft_deleted", targetTable: "file_objects" },
			undefined
		)

		expect(row).toEqual(expect.objectContaining({ targetId: "file-1" }))
	})

	it("captures targetId from response entity ids", async () => {
		const row = await persist(
			createRequest(),
			{ eventType: "payment.intent_created", targetTable: "payment_intents" },
			{ id: "pay-1" }
		)

		expect(row).toEqual(expect.objectContaining({ targetId: "pay-1" }))
	})

	it("captures targetId from resolved oRPC handler output", async () => {
		const meta = { eventType: "payment.intent_created", targetTable: "payment_intents" }
		const reflector = { get: jest.fn().mockReturnValue(meta) }
		const req = createRequest()
		const context = {
			getHandler: jest.fn(),
			switchToHttp: () => ({ getRequest: () => req }),
		} as unknown as ExecutionContext
		const procedure = {
			"~orpc": {
				handler: jest.fn().mockResolvedValue({ id: "pay-orpc-1" }),
			},
		}
		const next = { handle: () => of(procedure) } as unknown as CallHandler
		interceptor = new AuditInterceptor(reflector as never)

		await expect(lastValueFrom(interceptor.intercept(context, next))).resolves.toBe(procedure)
		await expect(procedure["~orpc"].handler({ input: {} })).resolves.toEqual({ id: "pay-orpc-1" })
		await new Promise(resolve => setImmediate(resolve))

		expect(values).toHaveBeenCalledWith(expect.objectContaining({ targetId: "pay-orpc-1" }))
	})

	it("honors explicit target id source metadata before defaults", async () => {
		const row = await persist(
			createRequest({
				body: { requestId: "enb-request-1" },
				params: { id: "route-id" } as never,
			} as never),
			{
				eventType: "enb.granted_entry_viewed",
				targetTable: "enb_access_requests",
				targetIdSource: "body.requestId",
			},
			{ id: "response-id" }
		)

		expect(row).toEqual(expect.objectContaining({ targetId: "enb-request-1" }))
	})

	it("builds labeled composite target ids from metadata parts", async () => {
		const row = await persist(
			createRequest({ body: { appointmentId: "appt-1", userId: "user-1" } } as never),
			{
				eventType: "session.participant_changed",
				targetTable: "appointment_participants",
				targetIdParts: [
					{ label: "appointment", source: "body.appointmentId" },
					{ label: "user", source: "body.userId" },
				],
			}
		)

		expect(row).toEqual(expect.objectContaining({ targetId: "appointment:appt-1:user:user-1" }))
	})

	it("keeps null targetId only when no target can be resolved", async () => {
		const row = await persist(createRequest(), { eventType: "aggregate.list" }, undefined)

		expect(row).toEqual(expect.objectContaining({ targetId: null }))
	})
})
