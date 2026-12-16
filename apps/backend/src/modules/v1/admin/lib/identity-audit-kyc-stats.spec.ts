import {
	countIdentityAuditKycStats,
	startOfManilaDay,
	type IdentityAuditKycStatsRow,
} from "./identity-audit-kyc-stats"

function row(overrides: Partial<IdentityAuditKycStatsRow> = {}): IdentityAuditKycStatsRow {
	return {
		dbStatus: "started",
		rawResponseJson: { workflowKind: "onboarding" },
		createdAt: new Date("2026-12-12T16:30:00.000Z"),
		userVerified: false,
		...overrides,
	}
}

describe("startOfManilaDay", () => {
	it("uses the Asia/Manila calendar date", () => {
		expect(startOfManilaDay(new Date("2026-12-12T15:30:00.000Z")).toISOString()).toBe(
			"2026-12-11T16:00:00.000Z"
		)
		expect(startOfManilaDay(new Date("2026-12-12T16:00:00.000Z")).toISOString()).toBe(
			"2026-12-12T16:00:00.000Z"
		)
	})
})

describe("countIdentityAuditKycStats", () => {
	const now = new Date("2026-12-13T02:00:00.000Z")

	it("counts unfinished starts, the last 7 Manila days, and decided totals", () => {
		const stats = countIdentityAuditKycStats(
			[
				row(),
				row({ createdAt: new Date("2026-12-12T15:59:00.000Z") }),
				row({ createdAt: new Date("2026-12-06T16:00:00.000Z") }),
				row({ createdAt: new Date("2026-12-06T15:59:59.999Z") }),
				row({ userVerified: true }),
				row({ rawResponseJson: { workflowKind: "liveness" } }),
				row({ rawResponseJson: { workflowKind: "faceauth" } }),
				row({ dbStatus: "success" }),
				row({ dbStatus: "fail" }),
				row({
					dbStatus: "success",
					rawResponseJson: { applicationStatus: "manually_approved", workflowKind: "onboarding" },
				}),
				row({
					dbStatus: "fail",
					rawResponseJson: {
						sdkCallback: { status: "manually_declined" },
						workflowKind: "onboarding",
					},
				}),
				row({ dbStatus: "needs_review" }),
			],
			now
		)

		expect(stats).toEqual({
			inProgress: 4,
			startedLast7Days: 3,
			startedOlder: 1,
			approved: 1,
			autoDeclined: 1,
			manuallyApproved: 1,
			manuallyDeclined: 1,
		})
	})
})
