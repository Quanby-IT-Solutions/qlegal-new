import { enqueueHyperbotForward } from "./hyperbot-forward-outbox"
import {
	hvAuthoritativeStatus,
	planHyperbotCandidate,
	runHyperbotForwardSweep,
	type HyperbotCandidateRow,
} from "./hyperbot-forward-sweep"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERBOT_FORWARD_URL: "https://hyperbot.example/hook",
		HYPERBOT_WEBHOOK_SECRET: "super-secret-value",
	},
}))
jest.mock("@/common/database/database.client", () => ({
	db: { execute: jest.fn(), select: jest.fn() },
}))
jest.mock("./hyperbot-forward-outbox", () => ({
	enqueueHyperbotForward: jest.fn(async () => ({ action: "enqueued", id: "ob-1" })),
}))

const enqueue = enqueueHyperbotForward as jest.Mock

function row(overrides: Partial<HyperbotCandidateRow> = {}): HyperbotCandidateRow {
	return {
		id: "kyc-1",
		hvTransactionId: "hv-1",
		dbStatus: "fail",
		rawResponseJson: { workflowKind: "onboarding" },
		hvResultsJson: null,
		createdAt: new Date("2026-12-16T00:00:00Z"),
		decidedAt: new Date("2026-12-16T00:05:00Z"),
		queuedDecisions: [],
		sentDecisions: [],
		...overrides,
	}
}

const results = (status: string) => ({
	default: {
		logs: { status: "success", result: { applicationStatus: status } },
		at: "2026-12-16T00:05:00Z",
		source: "output",
	},
})

function logger() {
	return { info: jest.fn(), warn: jest.fn(), error: jest.fn() }
}

describe("hvAuthoritativeStatus", () => {
	it("prefers the decision a webhook or refresh applied", () => {
		expect(
			hvAuthoritativeStatus({
				rawResponseJson: { applicationStatus: "manually_declined" },
				hvResultsJson: results("needs_review"),
			})
		).toEqual({ status: "manually_declined", via: "decision" })
	})

	it("falls back to HyperVerge's stored Results", () => {
		expect(
			hvAuthoritativeStatus({
				rawResponseJson: { sdkCallback: { status: "auto_approved" } },
				hvResultsJson: results("auto_declined"),
			})
		).toEqual({ status: "auto_declined", via: "results" })
	})

	it("trusts the browser-reported SDK status only for a cancel", () => {
		expect(
			hvAuthoritativeStatus({
				rawResponseJson: { sdkCallback: { status: "auto_approved" } },
				hvResultsJson: null,
			})
		).toBeNull()
		expect(
			hvAuthoritativeStatus({
				rawResponseJson: { sdkCallback: { status: "user_cancelled" } },
				hvResultsJson: null,
			})
		).toEqual({
			status: "user_cancelled",
			via: "sdk_cancel",
		})
	})
})

describe("planHyperbotCandidate", () => {
	it("queues a decided row with no outbox row", () => {
		expect(
			planHyperbotCandidate(row({ hvResultsJson: results("auto_declined") }), { mode: "sweep" })
		).toMatchObject({
			action: "enqueue",
			applicationStatus: "auto_declined",
			decision: "fail",
		})
	})

	it("skips a decision already queued or sent", () => {
		const r = row({ hvResultsJson: results("auto_declined"), queuedDecisions: ["fail"] })
		expect(planHyperbotCandidate(r, { mode: "sweep" })).toMatchObject({
			action: "skip",
			reason: "already_queued_or_sent",
		})
	})

	it("sweeps a newer decision even when an older one was sent", () => {
		const r = row({
			rawResponseJson: { applicationStatus: "manually_approved" },
			sentDecisions: ["needs_review"],
		})
		expect(planHyperbotCandidate(r, { mode: "sweep" })).toMatchObject({
			action: "enqueue",
			decision: "success",
		})
	})

	it("backfill skips any transaction already forwarded", () => {
		const r = row({
			rawResponseJson: { applicationStatus: "manually_approved" },
			sentDecisions: ["needs_review"],
		})
		expect(planHyperbotCandidate(r, { mode: "backfill" })).toMatchObject({
			action: "skip",
			reason: "already_forwarded",
		})
	})

	it("skips liveness workflows and rows with no HyperVerge status", () => {
		expect(
			planHyperbotCandidate(
				row({ rawResponseJson: { workflowKind: "liveness", applicationStatus: "auto_approved" } }),
				{ mode: "sweep" }
			)
		).toMatchObject({ reason: "liveness_workflow" })
		expect(planHyperbotCandidate(row(), { mode: "sweep" })).toMatchObject({
			reason: "no_hv_status",
		})
	})
})

describe("runHyperbotForwardSweep", () => {
	beforeEach(() => jest.clearAllMocks())

	it("queues only decisions with no outbox row, as live sweep sends", async () => {
		const loadCandidates = jest.fn(async () => [
			row({ hvTransactionId: "hv-1", hvResultsJson: results("auto_declined") }),
			row({
				hvTransactionId: "hv-2",
				rawResponseJson: { sdkCallback: { status: "user_cancelled" } },
			}),
			row({
				hvTransactionId: "hv-3",
				rawResponseJson: { applicationStatus: "auto_approved" },
				queuedDecisions: ["success"],
			}),
		])
		const log = logger()
		const now = Date.parse("2026-12-17T00:00:00Z")
		await expect(
			runHyperbotForwardSweep({ loadCandidates, log, now: () => now, lookbackHours: 6 })
		).resolves.toEqual({
			scanned: 3,
			enqueued: 2,
			skipped: 1,
		})
		expect(loadCandidates).toHaveBeenCalledWith(
			expect.objectContaining({ column: "decided", from: new Date(now - 6 * 3_600_000) })
		)
		expect(enqueue).toHaveBeenCalledTimes(2)
		expect(
			enqueue.mock.calls.map(call => [
				call[0].webhook.transactionId,
				call[0].applicationStatus,
				call[0].origin,
				call[0].source,
			])
		).toEqual([
			["hv-1", "auto_declined", "sweep", undefined],
			["hv-2", "user_cancelled", "sweep", undefined],
		])
		expect(log.info).toHaveBeenCalledWith(
			expect.stringContaining("HYPERBOT_SWEEP scanned=3 enqueued=2 skipped=1")
		)
	})

	it("does nothing while forwarding is off and never throws", async () => {
		const loadCandidates = jest.fn(async () => {
			throw new Error("db down")
		})
		await expect(
			runHyperbotForwardSweep({ loadCandidates, settings: { url: "" }, log: logger() })
		).resolves.toBeNull()
		expect(loadCandidates).not.toHaveBeenCalled()
		const log = logger()
		await expect(runHyperbotForwardSweep({ loadCandidates, log })).resolves.toBeNull()
		expect(log.error).toHaveBeenCalledWith(expect.stringContaining("HYPERBOT_SWEEP_FAILED"))
	})
})
