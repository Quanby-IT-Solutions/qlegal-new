import { describe, expect, it } from "vitest"

import { principalsHaveCompletedSigning } from "./ien-witness-principal-gate"

function signer(
	overrides: Partial<{
		role: "principal" | "witness" | "notary" | "enp"
		status: "signed" | "current" | "waiting"
	}> = {}
) {
	return {
		userId: "u1",
		email: "a@example.com",
		displayName: "A",
		sequence: 1,
		role: "principal" as const,
		signedAt: null,
		status: "waiting" as const,
		appearanceMode: null,
		...overrides,
	}
}

describe("principalsHaveCompletedSigning", () => {
	it("is false when signers are missing", () => {
		expect(principalsHaveCompletedSigning(undefined)).toBe(false)
		expect(principalsHaveCompletedSigning([])).toBe(false)
	})

	it("is false when there is no principal row yet", () => {
		expect(principalsHaveCompletedSigning([signer({ role: "witness", status: "current" })])).toBe(
			false
		)
	})

	it("is false when any principal is still waiting", () => {
		expect(
			principalsHaveCompletedSigning([
				signer({ role: "principal", status: "signed", userId: "p1" }),
				signer({ role: "principal", status: "waiting", userId: "p2", sequence: 2 }),
			])
		).toBe(false)
	})

	it("is true when every principal has signed", () => {
		expect(
			principalsHaveCompletedSigning([
				signer({ role: "principal", status: "signed" }),
				signer({ role: "witness", status: "current" }),
			])
		).toBe(true)
	})
})
