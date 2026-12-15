import { ForbiddenException } from "@nestjs/common"
import { PgDialect } from "drizzle-orm/pg-core"

import {
	buildSecretaryLogWhere,
	categoryForEvent,
	labelForEvent,
	listSecretaryLogsForSubOrg,
	resolveSecretaryLogScope,
	type SecretaryLogStore,
} from "./secretary-logs"

jest.mock("@/common/database/database.client", () => ({ db: {} }))

const dialect = new PgDialect()

function store(overrides: Partial<SecretaryLogStore> = {}): SecretaryLogStore & {
	loadEvents: jest.Mock
	countEvents: jest.Mock
} {
	return {
		loadSecretaries: jest.fn().mockResolvedValue([
			{ id: "sec-a", name: "Ana Secretary", email: "ana@firm.ph" },
			{ id: "sec-b", name: "Ben Secretary", email: "ben@firm.ph" },
		]),
		loadMembershipCounts: jest.fn().mockResolvedValue(
			new Map([
				["sec-a", 1],
				["sec-b", 2],
			])
		),
		loadFirmEnps: jest
			.fn()
			.mockResolvedValue([{ id: "enp-1", name: "Atty. One", email: "one@firm.ph" }]),
		countEvents: jest.fn().mockResolvedValue(1),
		loadEvents: jest.fn().mockResolvedValue([
			{
				id: "log-1",
				actorUserId: "sec-a",
				subOrgId: "firm-1",
				eventType: "secretary_activity.quotes",
				targetTable: null,
				targetId: "req-12345678901",
				occurredAt: new Date("2026-12-15T02:30:00.000Z"),
				payload: {
					method: "POST",
					path: "/v1/document-review-requests/req-12345678901/send-quote",
					procedure: "documentReviewRequest.sendQuote",
					route: "/v1/document-review-requests/{id}/send-quote",
					requestedEnpUserId: "enp-1",
					ids: { id: "req-12345678901", clientUserId: "client-1" },
				},
			},
		]),
		loadUsers: jest
			.fn()
			.mockResolvedValue([{ id: "client-1", name: "Carla Client", email: "c@x.ph" }]),
		...overrides,
	} as never
}

describe("secretary logs reader", () => {
	it("splits secretaries into exclusive and shared members of the sub-org", async () => {
		const { scope } = await resolveSecretaryLogScope("firm-1", store())
		expect(scope).toEqual({
			subOrgId: "firm-1",
			exclusiveSecretaryIds: ["sec-a"],
			sharedSecretaryIds: ["sec-b"],
			firmEnpIds: ["enp-1"],
		})
	})

	it("scopes rows to this sub-org's secretaries and, for shared ones, to this sub-org or its ENPs", () => {
		const where = buildSecretaryLogWhere(
			{
				subOrgId: "firm-1",
				exclusiveSecretaryIds: ["sec-a"],
				sharedSecretaryIds: ["sec-b"],
				firmEnpIds: ["enp-1"],
			},
			{ category: "quotes", enpUserId: "enp-1", from: "2026-12-01", to: "2026-12-15" }
		)
		const query = dialect.sqlToQuery(where)
		expect(query.sql).toContain('"audit_events"."actor_user_id" in')
		expect(query.sql).toContain('"audit_events"."sub_org_id" =')
		expect(query.params).toEqual(
			expect.arrayContaining([
				"sec-a",
				"sec-b",
				"firm-1",
				"enp-1",
				"secretary_activity.quotes",
				"registry.ctc_quote_sent",
			])
		)
		// Manila day bounds: 1 Dec 00:00 +08:00 is 30 Nov 16:00 UTC.
		const dates = query.params.filter((p): p is string => typeof p === "string" && p.includes("T"))
		expect(dates).toEqual(
			expect.arrayContaining(["2026-11-30T16:00:00.000Z", "2026-12-15T15:59:59.999Z"])
		)
	})

	it("matches nothing when the sub-org has no secretaries", () => {
		const query = dialect.sqlToQuery(
			buildSecretaryLogWhere(
				{ subOrgId: "firm-1", exclusiveSecretaryIds: [], sharedSecretaryIds: [], firmEnpIds: [] },
				{}
			)
		)
		expect(query.sql).toContain("false")
	})

	it("returns 403 when filtering by a secretary from another sub-org", async () => {
		const s = store()
		await expect(
			listSecretaryLogsForSubOrg(
				"firm-1",
				{ page: 1, limit: 25, secretaryUserId: "sec-foreign" },
				s
			)
		).rejects.toBeInstanceOf(ForbiddenException)
		expect(s.loadEvents).not.toHaveBeenCalled()
	})

	it("returns readable, paginated rows newest first", async () => {
		const s = store()
		const result = await listSecretaryLogsForSubOrg("firm-1", { page: 2, limit: 10 }, s)
		expect(s.loadEvents).toHaveBeenCalledWith(expect.anything(), 10, 10)
		expect(result.total).toBe(1)
		expect(result.items[0]).toMatchObject({
			id: "log-1",
			occurredAt: "2026-12-15T02:30:00.000Z",
			secretary: { id: "sec-a", name: "Ana Secretary" },
			action: "Sent a quote to the client",
			category: "quotes",
			enp: { id: "enp-1", name: "Atty. One" },
			target: "Client Carla Client · Request req-1234…",
		})
		expect(result.items[0]?.details).toEqual(
			expect.arrayContaining([{ label: "Operation", value: "documentReviewRequest.sendQuote" }])
		)
		expect(result.secretaries).toHaveLength(2)
	})

	it("labels and buckets the decorated registry events", () => {
		expect(labelForEvent("registry.monthly_book_submit_requested", {})).toBe(
			"Submitted the monthly notarial book"
		)
		expect(categoryForEvent("registry.act_created", {})).toBe("notarial_book")
		expect(categoryForEvent("registry.enb_access_request_decided", {})).toBe("record_requests")
		expect(categoryForEvent("something_new", {})).toBe("other")
		expect(labelForEvent("something_new", {})).toBe("Something new")
	})
})
