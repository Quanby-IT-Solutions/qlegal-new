import { describe, expect, it } from "@jest/globals"

import {
	canReceiveLiveKitToken,
	orderSignersForQueue,
	pickFollowingForNext,
	pickNextWaitingOrNext,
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

	it("blocks waiting signers in queued mode", () => {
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
			})
		).toBe(false)
	})

	it("allows connecting and in_notarization signers", () => {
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
			})
		).toBe(true)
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
