/// <reference types="jest" />
import { parseDoconchainWebhookPayload } from "./doconchain-webhook-payload"

declare function describe(name: string, fn: () => void): void
declare function it(name: string, fn: () => void): void
declare function expect(actual: unknown): {
	toBe(expected: unknown): void
	toMatchObject(expected: unknown): void
}

describe("parseDoconchainWebhookPayload", () => {
	it("parses the live DocOnChain project.completed envelope (data.project)", () => {
		const parsed = parseDoconchainWebhookPayload(
			{
				id: "evt_94e2530bd601445cb7dbb1f86079fe7a",
				type: "project.completed",
				api_version: "2026-09-01",
				created_at: "2026-09-14T06:39:39.747Z",
				data: {
					project: {
						uuid: "gLQAPkx3PZ78k0P",
						status: "completed",
						completed_at: "2026-09-14T06:39:20.000Z",
					},
				},
			},
			{
				"x-doconchain-event": "project.completed",
				"x-doconchain-signature": "abc",
			}
		)

		expect(parsed).toMatchObject({
			eventId: "evt_94e2530bd601445cb7dbb1f86079fe7a",
			eventType: "project.completed",
			projectUuid: "gLQAPkx3PZ78k0P",
			projectStatus: "completed",
			apiVersion: "2026-09-01",
		})
	})

	it("falls back to flatter data.uuid shapes", () => {
		const parsed = parseDoconchainWebhookPayload(
			{
				id: "evt_flat",
				type: "project.signed",
				data: { uuid: "flatUuid", status: "signed" },
			},
			{}
		)
		expect(parsed.projectUuid).toBe("flatUuid")
		expect(parsed.projectStatus).toBe("signed")
	})

	it("uses X-Doconchain-Event when type is missing", () => {
		const parsed = parseDoconchainWebhookPayload(
			{
				id: "evt_hdr",
				data: { project: { uuid: "u1", status: "validated" } },
			},
			{ "X-Doconchain-Event": "project.validated" }
		)
		expect(parsed.eventType).toBe("project.validated")
		expect(parsed.projectStatus).toBe("validated")
	})
})
