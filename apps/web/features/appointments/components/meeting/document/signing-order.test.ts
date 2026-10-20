import { describe, expect, it } from "vitest"

import { buildSigningOrder, moveSigningOrder, pinnedFirstSignerId } from "./signing-order"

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
			expect(
				buildSigningOrder(["witness", "client", "enp"], { ...hybrid, sessionMode })
			).toEqual(["witness", "client", "enp"])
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
})
