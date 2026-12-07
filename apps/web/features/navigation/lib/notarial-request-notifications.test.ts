import type { NotarialRequestSummary } from "@repo/contracts"

import { buildNotarialRequestNotifications } from "./notarial-request-notifications"

function summary(over: Partial<NotarialRequestSummary> = {}): NotarialRequestSummary {
	return {
		id: "req-1",
		type: "ctc",
		referenceNo: "CTC-20261207-WAK6Y6",
		status: "submitted",
		enpUserId: "enp-1",
		enpName: "Christian ENP",
		requesterName: "chanosfdsa montesor",
		entryNumber: "319-319-12-2026",
		enpDecision: null,
		paidAt: null,
		createdAt: "2026-12-06T18:10:54.029Z",
		updatedAt: "2026-12-06T18:10:54.029Z",
		...over,
	}
}

describe("buildNotarialRequestNotifications", () => {
	it("shows a submitted request in the ENP's bell, linking to the review page", () => {
		const items = buildNotarialRequestNotifications([summary()], "enp")
		expect(items).toEqual([
			expect.objectContaining({
				id: "notarial-enp-req-1",
				kind: "request",
				title: "New Certified True Copy request",
				body: "chanosfdsa montesor · CTC-20261207-WAK6Y6",
				href: "/notarial-request/req-1",
				urgency: "critical",
			}),
		])
	})

	it("does not notify the ENP after they have decided", () => {
		expect(
			buildNotarialRequestNotifications(
				[summary({ status: "enp_agreed_awaiting_payment", enpDecision: "agreed" })],
				"enp"
			)
		).toEqual([])
	})

	it("asks the client to pay after the ENP agrees", () => {
		const items = buildNotarialRequestNotifications(
			[summary({ status: "enp_agreed_awaiting_payment", enpDecision: "agreed" })],
			"client"
		)
		expect(items).toEqual([
			expect.objectContaining({
				id: "notarial-client-req-1",
				kind: "request",
				title: "Settle your Certified True Copy fee",
				href: "/notarial-request/req-1",
			}),
		])
	})

	it("does not put a submitted request in the client's bell (they already filed it)", () => {
		expect(buildNotarialRequestNotifications([summary()], "client")).toEqual([])
	})
})
