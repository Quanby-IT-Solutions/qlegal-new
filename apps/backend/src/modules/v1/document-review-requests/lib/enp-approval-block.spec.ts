import { DOCUMENT_REVIEW_ENP_DENIAL_COOLDOWN_MS } from "@repo/contracts"

import {
	classifyEnpApproval,
	denialCooldownMessage,
	enpExcludedFromDeck,
} from "./enp-approval-block"

const now = new Date("2026-10-24T12:00:00.000Z")

describe("classifyEnpApproval", () => {
	it("treats a missing row as free to approve", () => {
		expect(classifyEnpApproval(null, now)).toEqual({ kind: "none" })
	})

	it("keeps a null client denial as a permanent block", () => {
		expect(classifyEnpApproval({ clientDeniedAt: null }, now)).toEqual({ kind: "permanent" })
	})

	it("blocks a denial that is still inside 30 minutes", () => {
		const deniedAt = new Date(now.getTime() - 10 * 60 * 1000)
		const block = classifyEnpApproval({ clientDeniedAt: deniedAt }, now)
		expect(block.kind).toBe("cooldown")
		if (block.kind !== "cooldown") return
		expect(block.reclaimAvailableAt.toISOString()).toBe(
			new Date(deniedAt.getTime() + DOCUMENT_REVIEW_ENP_DENIAL_COOLDOWN_MS).toISOString()
		)
		expect(denialCooldownMessage(block.reclaimAvailableAt, now)).toBe(
			"You can approve this upload again in 20 minutes"
		)
	})

	it("allows reclaim once 30 minutes have passed", () => {
		const deniedAt = new Date(now.getTime() - DOCUMENT_REVIEW_ENP_DENIAL_COOLDOWN_MS)
		expect(classifyEnpApproval({ clientDeniedAt: deniedAt }, now)).toEqual({ kind: "reclaimable" })
	})
})

describe("enpExcludedFromDeck", () => {
	it("keeps a cooling denial out of the rotation", () => {
		expect(
			enpExcludedFromDeck({
				hasDeckTurn: true,
				hasApproval: true,
				clientDeniedAt: new Date(now.getTime() - 5 * 60 * 1000),
				now,
			})
		).toBe(true)
	})

	it("lets an expired denial back into the rotation despite the old deck turn", () => {
		expect(
			enpExcludedFromDeck({
				hasDeckTurn: true,
				hasApproval: true,
				clientDeniedAt: new Date(now.getTime() - DOCUMENT_REVIEW_ENP_DENIAL_COOLDOWN_MS - 1),
				now,
			})
		).toBe(false)
	})

	it("still excludes a permanent approval and a turn that was never denied", () => {
		expect(
			enpExcludedFromDeck({
				hasDeckTurn: true,
				hasApproval: true,
				clientDeniedAt: null,
				now,
			})
		).toBe(true)
		expect(
			enpExcludedFromDeck({
				hasDeckTurn: true,
				hasApproval: false,
				clientDeniedAt: null,
				now,
			})
		).toBe(true)
	})
})
