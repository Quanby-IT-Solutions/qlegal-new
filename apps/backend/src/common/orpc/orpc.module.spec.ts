import type { Request } from "express"

import {
	attachAuditEventToRequest,
	isAuditHandledByOrpc,
} from "../../shared/audit/audit-event-persistence"
import { db } from "../database/database.client"
import { persistAuditedOrpcResponse } from "./orpc-audit.interceptor"

jest.mock("../database/database.client", () => ({
	db: {
		insert: jest.fn(),
	},
}))

function createRequest(): Request {
	return {
		params: {},
		body: {},
		query: {},
		originalUrl: "/api/v1/payments",
		url: "/api/v1/payments",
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
	} as unknown as Request
}

describe("ORPC audit response interceptor", () => {
	const values = jest.fn().mockResolvedValue(undefined)

	beforeEach(() => {
		jest.clearAllMocks()
		;(db.insert as jest.Mock).mockReturnValue({ values })
	})

	it("persists audited oRPC response target ids and marks the request handled", async () => {
		const req = createRequest()
		const next = jest.fn().mockResolvedValue(undefined)
		attachAuditEventToRequest(req, {
			eventType: "payment.intent_created",
			targetTable: "payment_intents",
		})

		await persistAuditedOrpcResponse({
			request: req,
			response: {},
			standardResponse: { status: 200, headers: {}, body: { id: "pay-orpc-1" } },
			next,
		})

		expect(isAuditHandledByOrpc(req)).toBe(true)
		expect(next).toHaveBeenCalledTimes(1)
		expect(values).toHaveBeenCalledWith(expect.objectContaining({ targetId: "pay-orpc-1" }))
	})
})
