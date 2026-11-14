import { describe, expect, it } from "vitest"

import { currentSigners, describeSigners, waitingForSignersText } from "./signing-turn"

const row = (
	userId: string,
	displayName: string | null,
	sequence: number,
	status: "signed" | "current" | "waiting" = "waiting"
) => ({ userId, displayName, sequence, status })

describe("describeSigners", () => {
	it("joins one, two and three names", () => {
		expect(describeSigners(["Maria Santos"])).toBe("Maria Santos")
		expect(describeSigners(["A", "B"])).toBe("A and B")
		expect(describeSigners(["A", "B", "C"])).toBe("A, B and C")
	})

	it("falls back when a name is missing", () => {
		expect(describeSigners([null])).toBe("another signer")
		expect(describeSigners(["  "])).toBe("another signer")
		expect(describeSigners(["Signer"])).toBe("another signer")
		expect(describeSigners([null, undefined])).toBe("2 signers")
		expect(describeSigners(["A", null])).toBe("A and 1 other signer")
		expect(describeSigners(["A", "B", "", "User"])).toBe("A, B and 2 other signers")
		expect(describeSigners([])).toBeNull()
	})
})

describe("currentSigners", () => {
	it("is the lowest unsigned sequence, shared sequences together", () => {
		const rows = [row("a", "A", 1), row("b", "B", 1), row("c", "C", 2)]
		expect(currentSigners(rows).map(r => r.userId)).toEqual(["a", "b"])
		expect(
			currentSigners([row("a", "A", 1, "signed"), row("b", "B", 1), row("c", "C", 2)]).map(
				r => r.userId
			)
		).toEqual(["b"])
		expect(currentSigners([row("a", "A", 1, "signed")])).toEqual([])
	})
})

describe("waitingForSignersText", () => {
	const rows = [row("maria", "Maria Santos", 1, "current"), row("notary", "Atty. Reyes", 2)]

	it("names the current signer", () => {
		expect(waitingForSignersText(rows)).toBe("Waiting for Maria Santos to sign.")
	})

	it("names several current signers", () => {
		expect(
			waitingForSignersText([
				row("a", "A", 1),
				row("b", "B", 1),
				row("c", "C", 1),
				row("n", "N", 2),
			])
		).toBe("Waiting for A, B and C to sign.")
	})

	it("leaves the viewer out and is null when nobody else is current", () => {
		expect(waitingForSignersText(rows, "maria")).toBeNull()
		expect(waitingForSignersText([row("a", "A", 1, "signed")])).toBeNull()
	})
})
