import { NotarizationLogsService } from "./notarization-logs.service"

const results: unknown[][] = []

/** Each awaited query builder resolves to the next queued result. */
jest.mock("@/common/database/database.client", () => {
	const chain = (): unknown => {
		const builder: Record<string, unknown> = {}
		for (const method of [
			"from",
			"innerJoin",
			"leftJoin",
			"where",
			"groupBy",
			"orderBy",
			"limit",
			"offset",
		]) {
			builder[method] = () => builder
		}
		builder.then = (resolve: (value: unknown) => unknown) => resolve(results.shift() ?? [])
		return builder
	}
	return { db: { select: () => chain() } }
})

describe("NotarizationLogsService.listUploads", () => {
	beforeEach(() => {
		results.length = 0
	})

	it("returns per-stage counts, the total, and ISO timestamps", async () => {
		results.push(
			[
				{ stage: "quote_sent", count: 2 },
				{ stage: "in_session", count: 1 },
				{ stage: "notarized", count: 4 },
			],
			[
				{
					id: "rev-1",
					title: "Affidavit of Loss",
					stage: "in_session",
					appointmentPurpose: "notarization",
					sessionMode: "remote",
					clientName: "  ",
					clientEmail: "client@yopmail.com",
					enpName: "Atty. Reyes",
					scheduledAt: "2026-10-20 06:00:00",
					createdAt: new Date("2026-10-19T02:00:00.000Z"),
					quoteSentAt: new Date("2026-10-19T04:00:00.000Z"),
					respondedAt: new Date("2026-10-19T05:00:00.000Z"),
					confirmedAt: new Date("2026-10-19T05:30:00.000Z"),
					sessionStartedAt: new Date("2026-10-20T05:12:00.000Z"),
					completedAt: null,
				},
			]
		)

		const result = await new NotarizationLogsService().listUploads({
			q: undefined,
			from: "2026-10-20",
			to: "2026-10-20",
			limit: 25,
			offset: 0,
		})

		// Period is filtered in SQL by latestEventAt (same milestone as the Latest event column).
		expect(result.from).toBe("2026-10-20")
		expect(result.to).toBe("2026-10-20")
		expect(result.stageCounts).toEqual({
			awaiting_notary: 0,
			under_review: 0,
			quote_sent: 2,
			approved: 0,
			in_session: 1,
			notarized: 4,
			cancelled: 0,
		})
		expect(result.total).toBe(7)
		expect(result.rows[0]).toMatchObject({
			id: "rev-1",
			stage: "in_session",
			clientName: "client@yopmail.com",
			enpName: "Atty. Reyes",
			scheduledAt: "2026-10-20T06:00:00.000Z",
			createdAt: "2026-10-19T02:00:00.000Z",
			latestEventLabel: "Being notarized",
			latestEventAt: "2026-10-20T05:12:00.000Z",
		})
		expect(result.rows[0]).not.toHaveProperty("lastActivityAt")
	})

	it("uses the selected stage's count as the total", async () => {
		results.push(
			[
				{ stage: "approved", count: 3 },
				{ stage: "cancelled", count: 5 },
			],
			[]
		)
		const result = await new NotarizationLogsService().listUploads({
			q: undefined,
			from: "2026-10-01",
			to: "2026-10-20",
			stage: "cancelled",
			limit: 25,
			offset: 0,
		})
		expect(result.total).toBe(5)
		expect(result.rows).toEqual([])
	})

	it("rejects a reversed date range", async () => {
		await expect(
			new NotarizationLogsService().listUploads({
				q: undefined,
				from: "2026-10-20",
				to: "2026-10-01",
				limit: 25,
				offset: 0,
			})
		).rejects.toThrow("The start date must be on or before the end date.")
	})

	it("accepts an enpUserId filter and returns matching rows", async () => {
		results.push(
			[{ stage: "under_review", count: 1 }],
			[
				{
					id: "rev-enp",
					title: "SPA",
					stage: "under_review",
					appointmentPurpose: "notarization",
					sessionMode: "remote",
					clientName: "Client",
					clientEmail: "client@yopmail.com",
					enpName: "Atty. Filtered",
					scheduledAt: null,
					createdAt: new Date("2026-10-20T02:00:00.000Z"),
					quoteSentAt: null,
					respondedAt: null,
					confirmedAt: null,
					sessionStartedAt: null,
					completedAt: null,
				},
			]
		)

		const result = await new NotarizationLogsService().listUploads({
			q: undefined,
			from: "2026-10-20",
			to: "2026-10-20",
			enpUserId: "enp-user-1",
			limit: 25,
			offset: 0,
		})

		expect(result.total).toBe(1)
		expect(result.rows).toHaveLength(1)
		expect(result.rows[0]).toMatchObject({
			id: "rev-enp",
			enpName: "Atty. Filtered",
			stage: "under_review",
			// under_review latest event is createdAt — must fall in the Period for SQL inclusion.
			latestEventAt: "2026-10-20T02:00:00.000Z",
		})
	})

	it("maps approved latestEventAt from respondedAt (Period filter uses the same milestone)", async () => {
		results.push(
			[{ stage: "approved", count: 1 }],
			[
				{
					id: "rev-approved",
					title: "Deed",
					stage: "approved",
					appointmentPurpose: "notarization",
					sessionMode: "remote",
					clientName: "Client",
					clientEmail: "client@yopmail.com",
					enpName: "Atty. Reyes",
					scheduledAt: "2026-11-09 08:25:00",
					createdAt: new Date("2026-11-01T02:00:00.000Z"),
					quoteSentAt: new Date("2026-11-08T04:00:00.000Z"),
					respondedAt: new Date("2026-11-09T08:19:00.000Z"),
					confirmedAt: new Date("2026-11-09T08:20:00.000Z"),
					sessionStartedAt: null,
					completedAt: null,
				},
			]
		)

		const result = await new NotarizationLogsService().listUploads({
			q: undefined,
			from: "2026-11-09",
			to: "2026-11-09",
			limit: 25,
			offset: 0,
		})

		expect(result.from).toBe("2026-11-09")
		expect(result.to).toBe("2026-11-09")
		expect(result.stageCounts.approved).toBe(1)
		expect(result.rows[0]).toMatchObject({
			id: "rev-approved",
			stage: "approved",
			latestEventLabel: "Approved",
			latestEventAt: "2026-11-09T08:19:00.000Z",
		})
	})
})
