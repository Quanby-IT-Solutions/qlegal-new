import {
	classifyQreditService,
	formatEnpName,
	includesUnfinishedSessions,
	mapQreditUsageItem,
	overallQreditUsage,
	pageAdminQreditUsageEnps,
	summarizeQreditUsage,
	summarizeSessionPayment,
	zeroEnpQreditUsageSummary,
	type QreditUsageItemRow,
} from "./qredit-usage"

const session = (
	sessionMode: "remote" | "in_person" | "hybrid",
	appointmentPurpose: "notarization" | "consultation" = "notarization"
) => ({ entryType: "session_fee", appointmentKind: "standard", appointmentPurpose, sessionMode })

describe("classifyQreditService", () => {
	it("tags notarization sessions by session mode", () => {
		expect(classifyQreditService(session("in_person"))).toBe("IEN")
		expect(classifyQreditService(session("remote"))).toBe("REN")
		expect(classifyQreditService(session("hybrid"))).toBe("HYBRID")
	})

	it("tags consultations regardless of session mode", () => {
		expect(classifyQreditService(session("remote", "consultation"))).toBe("CONSULTATION")
		expect(classifyQreditService(session("in_person", "consultation"))).toBe("CONSULTATION")
	})

	it("tags commission hearings by entry type or appointment kind", () => {
		expect(
			classifyQreditService({
				entryType: "hearing_apply",
				appointmentKind: null,
				appointmentPurpose: null,
				sessionMode: null,
			})
		).toBe("COMMISSION_HEARING")
		expect(
			classifyQreditService({ ...session("remote"), appointmentKind: "commission_hearing" })
		).toBe("COMMISSION_HEARING")
	})

	it("tags KYC charges as KYC and other non-session charges as OTHER", () => {
		const noAppointment = { appointmentKind: null, appointmentPurpose: null, sessionMode: null }
		expect(classifyQreditService({ ...noAppointment, entryType: "kyc" })).toBe("KYC")
		expect(classifyQreditService({ ...noAppointment, entryType: "storage_upgrade" })).toBe("OTHER")
	})

	it("keeps in-session KYC with its session", () => {
		expect(classifyQreditService({ ...session("remote"), entryType: "session_kyc" })).toBe("REN")
	})
})

describe("formatEnpName", () => {
	it("joins the non-empty name parts", () => {
		expect(
			formatEnpName({
				prefix: "Atty.",
				firstName: "Juan",
				middleName: "",
				lastName: "Cruz",
				suffix: null,
			})
		).toBe("Atty. Juan Cruz")
	})
})

describe("includesUnfinishedSessions", () => {
	it("keeps unfinished sessions out by default", () => {
		expect(includesUnfinishedSessions({ includeUnfinished: false })).toBe(false)
	})

	it("includes them when asked for directly", () => {
		expect(includesUnfinishedSessions({ includeUnfinished: true })).toBe(true)
	})

	it("includes them when filtering by a session status", () => {
		expect(
			includesUnfinishedSessions({ includeUnfinished: false, appointmentStatus: "cancelled" })
		).toBe(true)
	})
})

describe("summarizeSessionPayment", () => {
	const intent = {
		id: "pi-1",
		amount: 1500,
		status: "succeeded" as const,
		refundedAt: null,
		refundReason: null,
	}
	const attempt = {
		paymentIntentId: "pi-1",
		amountPhp: 500,
		reason: "Partial goodwill",
		createdAt: new Date("2026-10-06T00:00:00.000Z"),
	}

	it("returns null when the session has no client payment", () => {
		expect(summarizeSessionPayment([], [], [])).toBeNull()
	})

	it("reports a paid session with nothing refunded", () => {
		expect(summarizeSessionPayment([intent], [], [])).toEqual({
			status: "paid",
			amountPhp: 1500,
			refundedPhp: 0,
			refundedAt: null,
			refundReason: null,
			openRefundRequestStatus: null,
		})
	})

	it("reports a partial refund from its succeeded attempts", () => {
		expect(summarizeSessionPayment([intent], [attempt], [])).toEqual({
			status: "partially_refunded",
			amountPhp: 1500,
			refundedPhp: 500,
			refundedAt: "2026-10-06T00:00:00.000Z",
			refundReason: "Partial goodwill",
			openRefundRequestStatus: null,
		})
	})

	it("treats a refunded payment as fully refunded even without attempt rows", () => {
		const refunded = {
			...intent,
			status: "refunded" as const,
			refundedAt: new Date("2026-10-07T00:00:00.000Z"),
			refundReason: "Admin refund",
		}
		expect(summarizeSessionPayment([refunded], [], [])).toEqual({
			status: "refunded",
			amountPhp: 1500,
			refundedPhp: 1500,
			refundedAt: "2026-10-07T00:00:00.000Z",
			refundReason: "Admin refund",
			openRefundRequestStatus: null,
		})
	})

	it("adds up several payments and stays partial until all are refunded", () => {
		const extension = {
			...intent,
			id: "pi-2",
			amount: 500,
			status: "refunded" as const,
			refundedAt: new Date("2026-10-07T00:00:00.000Z"),
			refundReason: "Extension not used",
		}
		const summary = summarizeSessionPayment([intent, extension], [], [])
		expect(summary?.status).toBe("partially_refunded")
		expect(summary?.amountPhp).toBe(2000)
		expect(summary?.refundedPhp).toBe(500)
	})

	it("surfaces an open refund request", () => {
		const summary = summarizeSessionPayment(
			[intent],
			[],
			[{ paymentIntentId: "pi-1", status: "pending_approval" }]
		)
		expect(summary?.openRefundRequestStatus).toBe("pending_approval")
		expect(summary?.status).toBe("paid")
	})
})

describe("mapQreditUsageItem", () => {
	const row: QreditUsageItemRow = {
		id: "ledger-1",
		createdAt: new Date("2026-10-05T03:00:00.000Z"),
		entryType: "session_fee",
		amountTokens: -3,
		postpaidTokens: 1,
		enpId: "enp-1",
		enpEmail: "enp@example.com",
		enpPrefix: "Atty.",
		enpFirstName: "Juan",
		enpMiddleName: "Dela",
		enpLastName: "Cruz",
		enpSuffix: null,
		enpRollNo: "RN-1",
		workspaceId: "sub-1",
		workspaceName: "Acme Corp",
		workspaceKind: "firm",
		appointmentId: "appt-1",
		appointmentScheduledAt: new Date("2026-10-05T02:00:00.000Z"),
		appointmentKind: "standard",
		appointmentPurpose: "notarization",
		sessionMode: "remote",
		notarizationType: "jurat",
		appointmentTitle: "Affidavit of loss",
		appointmentStatus: "ended",
		appointmentCancelledBy: null,
		appointmentCancelReasonCode: null,
		appointmentDeclineReason: null,
		appointmentDurationMinutes: 30,
		appointmentCompletedAt: new Date("2026-10-05T02:25:00.000Z"),
		appointmentSignerCount: 3,
		clientId: "client-1",
		clientName: "Maria Santos",
		clientEmail: "maria@example.com",
	}

	it("reports debits as positive Qredits at ₱50 each", () => {
		expect(mapQreditUsageItem(row)).toEqual({
			id: "ledger-1",
			chargedAt: "2026-10-05T03:00:00.000Z",
			billableAt: "2026-10-05T02:00:00.000Z",
			enp: { id: "enp-1", name: "Atty. Juan Dela Cruz", email: "enp@example.com", rollNo: "RN-1" },
			workspace: { id: "sub-1", name: "Acme Corp", kind: "firm" },
			service: "REN",
			chargeType: "session_fee",
			chargeLabel: "Session fee",
			qredits: 3,
			amountPhp: 150,
			postpaidQredits: 1,
			appointment: {
				id: "appt-1",
				title: "Affidavit of loss",
				status: "ended",
				scheduledAt: "2026-10-05T02:00:00.000Z",
				durationMinutes: 30,
				completedAt: "2026-10-05T02:25:00.000Z",
				sessionMode: "remote",
				purpose: "notarization",
				notarizationType: "jurat",
				signerCount: 3,
				client: { id: "client-1", name: "Maria Santos", email: "maria@example.com" },
			},
			billing: { billable: true, excludedReason: null },
			cancellation: null,
			payment: null,
		})
	})

	it("marks a cancelled session as excluded and explains who cancelled it", () => {
		const item = mapQreditUsageItem({
			...row,
			appointmentStatus: "cancelled",
			appointmentCancelledBy: "client",
			appointmentCancelReasonCode: "schedule_conflict",
			appointmentDeclineReason: "Cannot attend",
		})
		expect(item.billing).toEqual({ billable: false, excludedReason: "cancelled" })
		expect(item.cancellation).toEqual({
			cancelledBy: "client",
			reasonCode: "schedule_conflict",
			reason: "Cannot attend",
		})
	})

	it("reports the decline reason on a declined session", () => {
		const item = mapQreditUsageItem({
			...row,
			appointmentStatus: "declined",
			appointmentDeclineReason: "Outside my commission area",
		})
		expect(item.billing).toEqual({ billable: false, excludedReason: "declined" })
		expect(item.cancellation).toEqual({
			cancelledBy: null,
			reasonCode: null,
			reason: "Outside my commission area",
		})
	})

	it("excludes a session stuck in session without calling it cancelled", () => {
		const item = mapQreditUsageItem({ ...row, appointmentStatus: "in_session" })
		expect(item.billing).toEqual({ billable: false, excludedReason: "in_session" })
		expect(item.cancellation).toBeNull()
	})

	it("passes through the session payment it is given", () => {
		const payment = {
			status: "refunded" as const,
			amountPhp: 1500,
			refundedPhp: 1500,
			refundedAt: "2026-10-06T00:00:00.000Z",
			refundReason: "Client request",
			openRefundRequestStatus: null,
		}
		expect(mapQreditUsageItem(row, payment).payment).toEqual(payment)
	})

	it("bills a charge with no session and reports no cancellation", () => {
		const item = mapQreditUsageItem({ ...row, appointmentId: null, appointmentStatus: null })
		expect(item.billing).toEqual({ billable: true, excludedReason: null })
		expect(item.cancellation).toBeNull()
		expect(item.payment).toBeNull()
	})

	it("returns null appointment and workspace when not joined", () => {
		const item = mapQreditUsageItem({
			...row,
			entryType: "kyc",
			workspaceId: null,
			workspaceName: null,
			workspaceKind: null,
			appointmentId: null,
			appointmentScheduledAt: null,
			appointmentKind: null,
			appointmentPurpose: null,
			sessionMode: null,
			notarizationType: null,
			appointmentTitle: null,
			appointmentStatus: null,
			appointmentDurationMinutes: null,
			appointmentCompletedAt: null,
			appointmentSignerCount: null,
			clientId: null,
			clientName: null,
			clientEmail: null,
		})
		expect(item.service).toBe("KYC")
		expect(item.billableAt).toBe(item.chargedAt)
		expect(item.appointment).toBeNull()
		expect(item.workspace).toBeNull()
	})
})

describe("summarizeQreditUsage", () => {
	const enp = (id: string) => ({ id, name: id, email: `${id}@example.com`, rollNo: null })
	const charge = (
		enpId: string,
		entryType: string,
		amountTokens: number,
		mode: "remote" | "in_person" | null,
		purpose: "notarization" | "consultation" | null = mode ? "notarization" : null,
		postpaidTokens = 0
	) => ({
		enpId,
		entryType,
		appointmentKind: mode ? "standard" : null,
		appointmentPurpose: purpose,
		sessionMode: mode,
		count: 1,
		amountTokens,
		postpaidTokens,
	})

	it("totals each ENP by service and charge type", () => {
		const [summary] = summarizeQreditUsage(
			[enp("enp-1")],
			[
				charge("enp-1", "session_fee", -4, "remote", "notarization", 2),
				charge("enp-1", "session_livekit", -1, "remote"),
				charge("enp-1", "session_fee", -2, "in_person"),
				charge("enp-1", "session_fee", -2, "remote", "consultation"),
				charge("enp-1", "kyc", -1, null),
			],
			[
				{
					enpId: "enp-1",
					appointmentKind: "standard",
					appointmentPurpose: "notarization",
					sessionMode: "remote",
					sessions: 2,
				},
				{
					enpId: "enp-1",
					appointmentKind: "standard",
					appointmentPurpose: "notarization",
					sessionMode: "in_person",
					sessions: 1,
				},
			]
		)

		expect(summary!.totals).toEqual({
			qredits: 10,
			amountPhp: 500,
			prepaidQredits: 8,
			prepaidAmountPhp: 400,
			postpaidQredits: 2,
			postpaidAmountPhp: 100,
		})
		expect(summary!.byService.map(s => [s.service, s.sessions, s.qredits, s.amountPhp])).toEqual([
			["IEN", 1, 2, 100],
			["REN", 2, 5, 250],
			["CONSULTATION", 0, 2, 100],
			["KYC", 0, 1, 50],
		])
		expect(summary!.byService[1]!.charges.map(c => [c.chargeType, c.qredits])).toEqual([
			["session_fee", 4],
			["session_livekit", 1],
		])
	})

	it("omits ENPs with no charges and orders the rest by amount", () => {
		const result = summarizeQreditUsage(
			[enp("small"), enp("idle"), enp("big")],
			[charge("small", "kyc", -1, null), charge("big", "session_fee", -5, "remote")],
			[]
		)
		expect(result.map(r => r.enp.id)).toEqual(["big", "small"])
	})

	it("folds per-ENP summaries into an overall total", () => {
		const items = summarizeQreditUsage(
			[enp("a"), enp("b")],
			[charge("a", "session_fee", -3, "remote"), charge("b", "kyc", -2, null)],
			[]
		)
		expect(overallQreditUsage(items)).toMatchObject({
			enpCount: 2,
			qredits: 5,
			amountPhp: 250,
			prepaidQredits: 5,
			postpaidQredits: 0,
		})
		expect(overallQreditUsage(items).byService.map(s => [s.service, s.qredits])).toEqual([
			["REN", 3],
			["KYC", 2],
		])
	})
})

describe("pageAdminQreditUsageEnps", () => {
	const enp = (id: string, name = id) => ({
		id,
		name,
		email: `${id}@example.com`,
		rollNo: null,
	})

	it("fills missing ENPs with zero billing stubs", () => {
		const stub = zeroEnpQreditUsageSummary(enp("idle"))
		expect(stub.totals).toEqual({
			qredits: 0,
			amountPhp: 0,
			prepaidQredits: 0,
			prepaidAmountPhp: 0,
			postpaidQredits: 0,
			postpaidAmountPhp: 0,
		})
		expect(stub.byService).toEqual([])

		const usage = summarizeQreditUsage(
			[enp("active")],
			[
				{
					enpId: "active",
					entryType: "kyc",
					appointmentKind: null,
					appointmentPurpose: null,
					sessionMode: null,
					count: 1,
					amountTokens: -2,
					postpaidTokens: 0,
				},
			],
			[]
		)
		const usageByEnpId = new Map(usage.map(item => [item.enp.id, item]))
		const paged = pageAdminQreditUsageEnps(
			[enp("idle", "Idle ENP"), enp("active", "Active ENP")],
			usageByEnpId,
			0,
			25
		)
		expect(paged.itemsTotal).toBe(2)
		expect(
			paged.items.map(item => [item.enp.id, item.totals.qredits, item.totals.amountPhp])
		).toEqual([
			["active", 2, 100],
			["idle", 0, 0],
		])
	})

	it("paginates after sorting by amount, and overall stays independent of the page", () => {
		const usage = summarizeQreditUsage(
			[enp("a"), enp("b"), enp("c")],
			[
				{
					enpId: "a",
					entryType: "kyc",
					appointmentKind: null,
					appointmentPurpose: null,
					sessionMode: null,
					count: 1,
					amountTokens: -1,
					postpaidTokens: 0,
				},
				{
					enpId: "b",
					entryType: "kyc",
					appointmentKind: null,
					appointmentPurpose: null,
					sessionMode: null,
					count: 1,
					amountTokens: -5,
					postpaidTokens: 0,
				},
				{
					enpId: "c",
					entryType: "kyc",
					appointmentKind: null,
					appointmentPurpose: null,
					sessionMode: null,
					count: 1,
					amountTokens: -3,
					postpaidTokens: 0,
				},
			],
			[]
		)
		const usageByEnpId = new Map(usage.map(item => [item.enp.id, item]))
		const allEnps = [enp("a"), enp("b"), enp("c"), enp("z", "Zero")]
		const page0 = pageAdminQreditUsageEnps(allEnps, usageByEnpId, 0, 2)
		const page1 = pageAdminQreditUsageEnps(allEnps, usageByEnpId, 1, 2)

		expect(page0.itemsTotal).toBe(4)
		expect(page0.items.map(item => item.enp.id)).toEqual(["b", "c"])
		expect(page1.items.map(item => item.enp.id)).toEqual(["a", "z"])
		expect(overallQreditUsage(usage)).toMatchObject({
			enpCount: 3,
			qredits: 9,
			amountPhp: 450,
		})
		expect(overallQreditUsage(page0.items).qredits).not.toBe(9)
	})
})
