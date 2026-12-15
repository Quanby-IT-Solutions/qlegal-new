import type { Request } from "express"

import { db } from "../../common/database/database.client"
import type { AuditEventConfig } from "../decorators/audit-event.decorator"
import { attachAuditActingEnp } from "./audit-acting-enp"
import { persistAuditEvent } from "./audit-event-persistence"

jest.mock("../../common/database/database.client", () => ({
	db: { insert: jest.fn() },
}))

function createRequest(overrides: Partial<Request> = {}): Request {
	return {
		params: {},
		body: {},
		query: {},
		originalUrl: "/api/v1/registry/sc-sync",
		url: "/api/v1/registry/sc-sync",
		qlegalSessionContext: {
			userId: "secretary-1",
			sessionId: "session-1",
			role: "secretary",
			subOrgIds: ["sub-1"],
		},
		...overrides,
	} as unknown as Request
}

describe("persistAuditEvent: acting ENP and payload", () => {
	const values = jest.fn().mockResolvedValue(undefined)

	beforeEach(() => {
		jest.clearAllMocks()
		;(db.insert as jest.Mock).mockReturnValue({ values })
	})

	async function persist(req: Request, meta: AuditEventConfig, response?: unknown) {
		await persistAuditEvent(req, meta, response)
		return values.mock.calls[0]![0] as {
			actorUserId: string | null
			targetId: string | null
			payload: Record<string, unknown>
		}
	}

	it("saves the actor's role and the server-resolved ENP, under the secretary's own user id", async () => {
		const req = createRequest()
		attachAuditActingEnp(req, "enp-1")
		const row = await persist(req, { eventType: "registry.act_voided" })
		expect(row.actorUserId).toBe("secretary-1")
		expect(row.payload).toEqual({
			path: "/api/v1/registry/sc-sync",
			actorRole: "secretary",
			actingEnpUserId: "enp-1",
		})
	})

	it("never trusts actingEnpUserId from the request body", async () => {
		const req = createRequest({ body: { actingEnpUserId: "enp-forged" } as never })
		const row = await persist(req, { eventType: "registry.act_created" })
		expect(row.payload).not.toHaveProperty("actingEnpUserId")
		expect(JSON.stringify(row.payload)).not.toContain("enp-forged")
		attachAuditActingEnp(req, "enp-1")
		values.mockClear()
		const resolved = await persist(req, { eventType: "registry.act_created" })
		expect(resolved.payload.actingEnpUserId).toBe("enp-1")
	})

	it("records an ENP acting on their own book as the same id", async () => {
		const req = createRequest({
			qlegalSessionContext: { userId: "enp-1", role: "enp", subOrgIds: [] } as never,
		})
		attachAuditActingEnp(req, "enp-1")
		const row = await persist(req, { eventType: "registry.act_created" })
		expect(row.actorUserId).toBe("enp-1")
		expect(row.payload).toMatchObject({ actorRole: "enp", actingEnpUserId: "enp-1" })
	})

	it("SC bulk sync: targets the ENP and lists the act ids and count", async () => {
		const req = createRequest({ body: { actIds: ["a1", "a2", "a3"] } as never })
		attachAuditActingEnp(req, "enp-1")
		const row = await persist(req, {
			eventType: "registry.sc_bulk_sync",
			targetTable: "registry_acts",
			targetIdParts: [{ label: "enp", source: "audit.actingEnpUserId" }],
			payloadFields: [
				{ key: "actIds", source: "body.actIds", as: "ids" },
				{ key: "actCount", source: "body.actIds", as: "count" },
			],
		})
		expect(row.targetId).toBe("enp:enp-1")
		expect(row.payload).toMatchObject({ actIds: ["a1", "a2", "a3"], actCount: 3 })
	})

	it("caps the stored act ids and ignores non-string entries", async () => {
		const ids = Array.from({ length: 500 }, (_, i) => `act-${i}`)
		const req = createRequest({ body: { actIds: [...ids, 42, null] } as never })
		const row = await persist(req, {
			eventType: "registry.sc_bulk_sync",
			payloadFields: [
				{ key: "actIds", source: "body.actIds", as: "ids" },
				{ key: "actCount", source: "body.actIds", as: "count" },
			],
		})
		expect((row.payload.actIds as string[]).length).toBe(200)
		expect(row.payload.actCount).toBe(502)
	})

	it("monthly book: targets the ENP and the book month", async () => {
		const req = createRequest({
			body: { bookYearKey: "2026-12", subject: "private", body: "text" } as never,
		})
		attachAuditActingEnp(req, "enp-1")
		const row = await persist(req, {
			eventType: "registry.monthly_book_emailed",
			targetTable: "registry_acts",
			targetIdParts: [
				{ label: "enp", source: "audit.actingEnpUserId" },
				{ label: "book", source: "body.bookYearKey" },
			],
			payloadFields: [{ key: "bookYearKey", source: "body.bookYearKey" }],
		})
		expect(row.targetId).toBe("enp:enp-1:book:2026-12")
		expect(row.payload.bookYearKey).toBe("2026-12")
		// no mail subject/body or other free text leaks into the audit row
		expect(JSON.stringify(row.payload)).not.toContain("private")
	})

	it("ledger signature: records only whether one is on file, never the image", async () => {
		const meta: AuditEventConfig = {
			eventType: "registry.ledger_signature_changed",
			targetTable: "enp_profiles",
			targetIdSource: "audit.actingEnpUserId",
			payloadFields: [{ key: "signatureOnFile", source: "response.imageData", as: "present" }],
		}
		const image = "data:image/png;base64,AAAA-signature-bytes"

		const saveReq = createRequest()
		attachAuditActingEnp(saveReq, "enp-1")
		const saved = await persist(saveReq, meta, {
			imageData: image,
			updatedAt: "2026-12-15T00:00:00Z",
		})
		expect(saved.targetId).toBe("enp-1")
		expect(saved.payload.signatureOnFile).toBe(true)
		expect(JSON.stringify(saved.payload)).not.toContain("signature-bytes")

		values.mockClear()
		const clearReq = createRequest()
		attachAuditActingEnp(clearReq, "enp-1")
		const cleared = await persist(clearReq, meta, { imageData: null, updatedAt: null })
		expect(cleared.targetId).toBe("enp-1")
		expect(cleared.payload.signatureOnFile).toBe(false)
	})

	it("does not let a payload field overwrite the reserved keys", async () => {
		const req = createRequest({ body: { x: "forged" } as never })
		attachAuditActingEnp(req, "enp-1")
		const row = await persist(req, {
			eventType: "registry.act_created",
			payloadFields: [
				{ key: "actingEnpUserId", source: "body.x" },
				{ key: "actorRole", source: "body.x" },
				{ key: "path", source: "body.x" },
			],
		})
		expect(row.payload).toMatchObject({
			actingEnpUserId: "enp-1",
			actorRole: "secretary",
			path: "/api/v1/registry/sc-sync",
		})
	})
})
