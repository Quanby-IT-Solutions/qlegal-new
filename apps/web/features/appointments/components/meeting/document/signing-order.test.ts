import { describe, expect, it } from "vitest"

import {
	buildSigningOrder,
	moveSigningOrder,
	pendingSignerUserIdsFromOrder,
	pinnedFirstSignerId,
} from "./signing-order"

const hybrid = { enpUserId: "enp", uploaderUserId: "client", sessionMode: "hybrid" as const }

describe("buildSigningOrder", () => {
	it("puts the hybrid uploader first and the notary last", () => {
		expect(buildSigningOrder(["witness", "enp", "client", "guest"], hybrid)).toEqual([
			"client",
			"witness",
			"guest",
			"enp",
		])
	})

	it("keeps the selection order for remote and in-person sessions", () => {
		for (const sessionMode of ["remote", "in_person"] as const) {
			expect(buildSigningOrder(["witness", "client", "enp"], { ...hybrid, sessionMode })).toEqual([
				"witness",
				"client",
				"enp",
			])
		}
	})

	it("locks nothing when the uploader is not a selected signer", () => {
		expect(buildSigningOrder(["witness", "guest", "enp"], hybrid)).toEqual([
			"witness",
			"guest",
			"enp",
		])
		expect(pinnedFirstSignerId(["witness", "guest", "enp"], hybrid)).toBeUndefined()
	})

	it("adds the notary last when the ENP is known", () => {
		expect(buildSigningOrder(["client", "witness"], hybrid)).toEqual(["client", "witness", "enp"])
	})
})

describe("moveSigningOrder", () => {
	const order = ["client", "witness", "guest", "enp"]

	it("does not let anyone move above the hybrid uploader", () => {
		expect(moveSigningOrder(order, 1, -1, hybrid)).toEqual(order)
	})

	it("does not let the hybrid uploader move down", () => {
		expect(moveSigningOrder(order, 0, 1, hybrid)).toEqual(order)
	})

	it("still reorders the signers after the uploader", () => {
		expect(moveSigningOrder(order, 2, -1, hybrid)).toEqual(["client", "guest", "witness", "enp"])
	})

	it("never moves anyone into the notary's last slot", () => {
		expect(moveSigningOrder(order, 2, 1, hybrid)).toEqual(order)
		expect(moveSigningOrder(order, 3, -1, hybrid)).toEqual(order)
	})

	it("orders a queued session by schedule instead of pinning the hybrid uploader first", () => {
		const early = "2026-10-27T02:00:00.000Z"
		const late = "2026-10-27T04:00:00.000Z"
		const opts = {
			...hybrid,
			signerAdmissionMode: "queued_1to1" as const,
			roleByUserId: { client: "principal" as const, witness: "witness" as const },
			sessionSignerSlots: [
				{ role: "enp" as const, scheduledAt: late },
				{ role: "principal" as const, scheduledAt: late },
				{ role: "witness" as const, scheduledAt: early },
			],
		}
		expect(buildSigningOrder(["client", "witness", "enp"], opts)).toEqual([
			"witness",
			"client",
			"enp",
		])
		expect(moveSigningOrder(["witness", "client", "enp"], 0, 1, opts)).toEqual([
			"witness",
			"client",
			"enp",
		])
	})

	it("keeps shared-room remote order when schedules differ", () => {
		expect(
			buildSigningOrder(["witness", "client", "enp"], {
				...hybrid,
				sessionMode: "remote",
				signerAdmissionMode: "shared_room",
				sessionSignerSlots: [
					{ role: "enp", scheduledAt: "2026-10-27T04:00:00.000Z" },
					{ role: "principal", scheduledAt: "2026-10-27T04:00:00.000Z" },
					{ role: "witness", scheduledAt: "2026-10-27T02:00:00.000Z" },
				],
			})
		).toEqual(["witness", "client", "enp"])
	})

	it("lets remote and in-person sessions move a witness above the client", () => {
		for (const sessionMode of ["remote", "in_person"] as const) {
			expect(moveSigningOrder(order, 1, -1, { ...hybrid, sessionMode })).toEqual([
				"witness",
				"client",
				"guest",
				"enp",
			])
		}
	})

	it("does not move already-signed signers when lockedUserIds is set", () => {
		const mid = ["signed-a", "pending-b", "pending-c", "enp"]
		expect(
			moveSigningOrder(mid, 1, -1, {
				enpUserId: "enp",
				sessionMode: "remote",
				lockedUserIds: ["signed-a"],
			})
		).toEqual(mid)
		expect(
			moveSigningOrder(mid, 2, -1, {
				enpUserId: "enp",
				sessionMode: "remote",
				lockedUserIds: ["signed-a"],
			})
		).toEqual(["signed-a", "pending-c", "pending-b", "enp"])
	})
})

describe("pendingSignerUserIdsFromOrder", () => {
	it("drops signed and notary ids", () => {
		expect(
			pendingSignerUserIdsFromOrder(["a", "b", "c", "enp"], {
				signedUserIds: ["a"],
				enpUserId: "enp",
			})
		).toEqual(["b", "c"])
	})
})
