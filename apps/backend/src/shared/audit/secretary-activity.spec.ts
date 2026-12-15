import type { Request } from "express"

import { v1Contract } from "@repo/contracts"

import { attachAuditActingEnp } from "./audit-acting-enp"
import {
	buildRouteTable,
	buildSecretaryActivity,
	categoryForProcedure,
	isDuplicateRead,
	labelForProcedure,
	matchContractRoute,
	READ_DEDUPE_WINDOW_MS,
	resetSecretaryReadDedupe,
	summaryToPlainWords,
} from "./secretary-activity"

jest.mock("../../common/database/database.client", () => ({ db: {} }))

const routes = buildRouteTable(v1Contract)

function req(partial: Partial<Request> & { role?: string; userId?: string }): Request {
	const { role = "secretary", userId = "sec-1", ...rest } = partial
	return {
		method: "POST",
		originalUrl: "/api/v1/document-review-requests/req-1/send-quote",
		params: {},
		query: {},
		body: {},
		qlegalSessionContext: { userId, role, subOrgIds: ["firm-1"] },
		...rest,
	} as unknown as Request
}

describe("secretary activity log", () => {
	beforeEach(() => resetSecretaryReadDedupe())

	it("matches contract routes, preferring static paths over {id}", () => {
		expect(matchContractRoute("GET", "/api/v1/registry/stats", routes)?.procedure).toBe(
			"registry.stats"
		)
		expect(matchContractRoute("GET", "/api/v1/registry/act-9?x=1", routes)?.procedure).toBe(
			"registry.get"
		)
		expect(
			matchContractRoute("POST", "/api/v1/document-review-requests/r1/send-quote", routes)
				?.procedure
		).toBe("documentReviewRequest.sendQuote")
	})

	it("logs a quote a secretary sends, with the ENP the request named", () => {
		const activity = buildSecretaryActivity(
			req({ body: { enpUserId: "enp-1", note: "free text must not be stored" } }),
			200,
			{ id: "req-1" },
			{ routes }
		)
		expect(activity).toMatchObject({
			eventType: "secretary_activity.quotes",
			procedure: "documentReviewRequest.sendQuote",
			targetId: "req-1",
			payload: expect.objectContaining({
				actorRole: "secretary",
				method: "POST",
				requestedEnpUserId: "enp-1",
				route: "/v1/document-review-requests/{id}/send-quote",
			}),
		})
		expect(JSON.stringify(activity)).not.toContain("free text")
		expect(labelForProcedure("documentReviewRequest.sendQuote")).toBe("Sent a quote to the client")
	})

	it("logs an upload for a client through the secretary console", () => {
		const activity = buildSecretaryActivity(
			req({
				originalUrl: "/api/v1/secretary/document-reviews",
				body: { clientUserId: "client-7", enpUserId: "enp-1" },
			}),
			200,
			{ id: "review-1" },
			{ routes }
		)
		expect(activity?.eventType).toBe("secretary_activity.documents")
		expect(activity?.payload.ids).toEqual(
			expect.objectContaining({ clientUserId: "client-7", responseId: "review-1" })
		)
		expect(labelForProcedure("secretary.createDocumentReview")).toBe(
			"Uploaded documents for a client"
		)
	})

	it("logs opening the ENP's notarial book once, using the server-resolved ENP", async () => {
		const request = req({
			method: "GET",
			originalUrl: "/api/v1/registry?actingEnpUserId=enp-claimed",
			query: { actingEnpUserId: "enp-claimed" },
		})
		attachAuditActingEnp(request, "enp-1")
		const activity = buildSecretaryActivity(request, 200, [], { routes })
		expect(activity).toMatchObject({
			eventType: "secretary_activity.notarial_book",
			payload: expect.objectContaining({ actingEnpUserId: "enp-1", read: true }),
		})
		expect(activity?.payload.requestedEnpUserId).toBeUndefined()

		const lookup = jest.fn().mockResolvedValue(false)
		const now = 1_000_000
		expect(await isDuplicateRead("sec-1", activity!, now, lookup)).toBe(false)
		expect(await isDuplicateRead("sec-1", activity!, now + 30_000, lookup)).toBe(true)
		expect(await isDuplicateRead("sec-1", activity!, now + READ_DEDUPE_WINDOW_MS + 1, lookup)).toBe(
			false
		)
		expect(lookup).toHaveBeenCalledTimes(2)
	})

	it("ignores other reads, lookups, failures and non-secretaries", () => {
		expect(
			buildSecretaryActivity(
				req({ method: "GET", originalUrl: "/api/v1/registry/stats" }),
				200,
				{},
				{ routes }
			)
		).toBeNull()
		expect(
			buildSecretaryActivity(
				req({ originalUrl: "/api/v1/messages/peers/search" }),
				200,
				{},
				{ routes }
			)
		).toBeNull()
		expect(
			buildSecretaryActivity(
				req({ originalUrl: "/api/v1/notification-read-state/me/read-all" }),
				200,
				{},
				{ routes }
			)
		).toBeNull()
		expect(buildSecretaryActivity(req({}), 403, {}, { routes })).toBeNull()
		expect(buildSecretaryActivity(req({ role: "enp" }), 200, {}, { routes })).toBeNull()
	})

	it("logs plain Nest uploads by their route", () => {
		const activity = buildSecretaryActivity(
			req({ originalUrl: "/api/v1/files/for-notary-on-behalf", body: { enpUserId: "enp-1" } }),
			200,
			{ id: "file-1" },
			{ restRoutePath: "/api/v1/files/for-notary-on-behalf" }
		)
		expect(activity?.procedure).toBe("rest:POST /v1/files/for-notary-on-behalf")
		expect(activity?.eventType).toBe("secretary_activity.documents")
		expect(labelForProcedure(activity!.procedure)).toBe("Uploaded a document for a client")
	})

	it("turns contract summaries into plain words", () => {
		expect(
			summaryToPlainWords("Reproduction: confirm the fee payment (originating ENP) (RON-146)")
		).toBe("Confirm the fee payment")
		expect(categoryForProcedure("notarialRecordRequests.acceptReproduction")).toBe(
			"record_requests"
		)
		expect(categoryForProcedure("appointment.sendBookingQuote")).toBe("quotes")
	})
})
