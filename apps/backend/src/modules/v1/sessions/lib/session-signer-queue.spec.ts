import {
	canReceiveLiveKitToken,
	orderSignersForQueue,
	pickFollowingForNext,
	pickNextWaitingOrNext,
	renumberWaitingQueueBySigningOrder,
} from "./session-signer-queue"

describe("canReceiveLiveKitToken", () => {
	it("always allows ENP", () => {
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: true,
				queueStatus: "waiting",
			})
		).toBe(true)
	})

	it("allows waiting signers in shared_room mode", () => {
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "shared_room",
				isEnp: false,
				queueStatus: "waiting",
			})
		).toBe(true)
	})

	it("blocks waiting signers in queued mode when their schedule window is closed", () => {
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: false,
				queueStatus: "waiting",
			})
		).toBe(false)
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: false,
				queueStatus: "next",
				scheduleWindowOpen: false,
			})
		).toBe(false)
	})

	it("allows waiting/next when the schedule window is open", () => {
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: false,
				queueStatus: "waiting",
				scheduleWindowOpen: true,
			})
		).toBe(true)
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: false,
				queueStatus: "next",
				scheduleWindowOpen: true,
			})
		).toBe(true)
	})

	it("allows connecting and in_notarization signers even if another signer is active", () => {
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: false,
				queueStatus: "connecting",
			})
		).toBe(true)
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: false,
				queueStatus: "in_notarization",
				scheduleWindowOpen: false,
			})
		).toBe(true)
	})

	it("blocks completed / skipped / no_show even when the schedule window is open", () => {
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: false,
				queueStatus: "completed",
				scheduleWindowOpen: true,
			})
		).toBe(false)
		expect(
			canReceiveLiveKitToken({
				signerAdmissionMode: "queued_1to1",
				isEnp: false,
				queueStatus: "no_show",
				scheduleWindowOpen: true,
			})
		).toBe(false)
	})
})

describe("orderSignersForQueue", () => {
	it("orders by min signing order then user id", () => {
		expect(
			orderSignersForQueue({
				signerUserIds: ["c", "a", "b"],
				minSigningOrderByUserId: new Map([
					["b", 1],
					["a", 2],
					["c", 2],
				]),
			})
		).toEqual(["b", "a", "c"])
	})
})

describe("pickNextWaitingOrNext", () => {
	it("prefers NEXT then lowest queue number", () => {
		const picked = pickNextWaitingOrNext([
			{ id: "1", status: "waiting", queueNumber: 1 },
			{ id: "2", status: "next", queueNumber: 2 },
			{ id: "3", status: "waiting", queueNumber: 3 },
		])
		expect(picked?.id).toBe("2")
	})
})

describe("renumberWaitingQueueBySigningOrder", () => {
	it("reorders waiting rows by signing order and leaves an in-session row in place", () => {
		const rows = [
			{ id: "a", signerUserId: "later", status: "waiting" as const, queueNumber: 1 },
			{ id: "b", signerUserId: "active", status: "connecting" as const, queueNumber: 2 },
			{ id: "c", signerUserId: "earliest", status: "next" as const, queueNumber: 3 },
		]
		const next = renumberWaitingQueueBySigningOrder(
			rows,
			new Map([
				["earliest", 1],
				["later", 2],
				["active", 5],
			])
		)
		const active = next.find(row => row.id === "b")
		expect(active).toEqual(rows[1])
		expect(
			next.filter(row => row.id !== "b").map(row => [row.signerUserId, row.queueNumber, row.status])
		).toEqual([
			["earliest", 1, "next"],
			["later", 3, "waiting"],
		])
	})
})

describe("pickFollowingForNext", () => {
	it("picks lowest waiting after exclude", () => {
		const picked = pickFollowingForNext(
			[
				{ id: "1", status: "connecting", queueNumber: 1 },
				{ id: "2", status: "waiting", queueNumber: 2 },
				{ id: "3", status: "waiting", queueNumber: 3 },
			],
			"1"
		)
		expect(picked?.id).toBe("2")
	})
})
